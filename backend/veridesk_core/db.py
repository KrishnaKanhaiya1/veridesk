"""SQLite WAL Persistence, Tamper-Evident SHA-256 Audit Ledger, EgressGuard & ModelAndAPIRegistry."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterable, Iterator, List, Optional, Tuple
from urllib.parse import urlparse

from .schema import (
    AuditAction,
    AuditEvent,
    CalculatedMetricRecord,
    ComplianceTestRecord,
    Confidentiality,
    ConflictRecord,
    DocumentRegistryRecord,
    ExtractedFieldRecord,
    ICNoteSection,
    ModelRegistryRecord,
    ReviewerOverride,
    utc_now_iso,
)


class SecurityEgressViolation(PermissionError):
    """Raised by Firewall 2 (EgressGuard) when non-PUBLIC docs touch an external endpoint."""


def compute_sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_audit_event_hash(event: AuditEvent) -> str:
    payload = {
        "event_id": event.event_id,
        "seq_no": event.seq_no,
        "actor": event.actor,
        "action": event.action.value if hasattr(event.action, "value") else str(event.action),
        "timestamp": event.timestamp,
        "target_id": event.target_id,
        "source_file": event.source_file,
        "page_or_section": event.page_or_section,
        "before_value": event.before_value,
        "after_value": event.after_value,
        "reason": event.reason,
        "version": event.version,
        "prev_hash": event.prev_hash,
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class EgressGuard:
    """Firewall 2: Blocks any external network/LLM egress for INTERNAL/CONFIDENTIAL/RESTRICTED docs."""

    LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "local-onbox", "onbox"}

    @classmethod
    def is_local_endpoint(cls, endpoint: str) -> bool:
        ep = endpoint.strip().lower()
        if ep in {"local", "local-onbox", "onbox", "offline"} or ep.startswith("local://"):
            return True
        parsed = urlparse(ep if "://" in ep else f"https://{ep}")
        host = (parsed.hostname or "").lower()
        return host in cls.LOCAL_HOSTS

    @classmethod
    def assert_egress_allowed(
        cls,
        docs: Iterable[DocumentRegistryRecord],
        endpoint: str,
        db: Optional["VeriDeskDB"] = None,
        actor: str = "EgressGuard",
    ) -> None:
        doc_list = list(docs)
        if cls.is_local_endpoint(endpoint):
            return
        blocked = [d for d in doc_list if d.confidentiality.requires_local_only]
        if blocked:
            names = ", ".join(f"{d.file_name} [{d.confidentiality.value}]" for d in blocked)
            msg = (
                f"SecurityEgressViolation: External endpoint '{endpoint}' forbidden for "
                f"non-PUBLIC document(s): {names}"
            )
            if db is not None:
                db.append_audit_event(
                    actor=actor,
                    action=AuditAction.SECURITY_CHECK,
                    target_id="EGRESS_GUARD",
                    source_file=blocked[0].file_name,
                    page_or_section="Firewall 2",
                    before_value=endpoint,
                    after_value="BLOCKED",
                    reason=msg,
                )
            raise SecurityEgressViolation(msg)


class VeriDeskDB:
    """SQLite WAL System of Record with Trigger-Locked SHA-256 Audit Chain."""

    def __init__(self, db_path: str | Path = ":memory:") -> None:
        self.db_path = str(db_path)
        self._batch_depth = 0
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._init_schema()

    @contextmanager
    def batch_write(self) -> Iterator[None]:
        self._batch_depth += 1
        try:
            yield
        finally:
            self._batch_depth -= 1
            if self._batch_depth == 0:
                self.conn.commit()

    def _maybe_commit(self) -> None:
        if self._batch_depth == 0:
            self.conn.commit()

    def _init_schema(self) -> None:
        cur = self.conn.cursor()
        if self.db_path != ":memory:":
            cur.execute("PRAGMA journal_mode=WAL;")
            cur.execute("PRAGMA synchronous=NORMAL;")
        cur.execute("PRAGMA foreign_keys=ON;")
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS document_registry (
                doc_id TEXT PRIMARY KEY,
                file_name TEXT NOT NULL,
                doc_type TEXT NOT NULL,
                source_tier TEXT NOT NULL,
                version_or_date TEXT NOT NULL,
                source_owner TEXT NOT NULL,
                confidentiality TEXT NOT NULL,
                sha256_checksum TEXT NOT NULL,
                ingestion_ts TEXT NOT NULL,
                page_count INTEGER NOT NULL,
                toc_page_offset INTEGER NOT NULL,
                is_scanned INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS extracted_field_record (
                slot_id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS calculated_metric_record (
                metric_id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS compliance_test_record (
                rule_id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS conflict_record (
                conflict_id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reviewer_override (
                override_id TEXT PRIMARY KEY,
                slot_id TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ic_note_section (
                section_index INTEGER PRIMARY KEY,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS model_api_registry (
                component_id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_event (
                seq_no INTEGER PRIMARY KEY,
                event_id TEXT NOT NULL UNIQUE,
                actor TEXT NOT NULL,
                action TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                target_id TEXT NOT NULL,
                source_file TEXT NOT NULL,
                page_or_section TEXT NOT NULL,
                before_value TEXT,
                after_value TEXT,
                reason TEXT NOT NULL,
                version INTEGER NOT NULL,
                prev_hash TEXT NOT NULL,
                event_hash TEXT NOT NULL
            );

            CREATE TRIGGER IF NOT EXISTS block_audit_update
            BEFORE UPDATE ON audit_event
            BEGIN
                SELECT RAISE(ABORT, 'AuditEvent ledger is append-only; UPDATE forbidden');
            END;

            CREATE TRIGGER IF NOT EXISTS block_audit_delete
            BEFORE DELETE ON audit_event
            BEGIN
                SELECT RAISE(ABORT, 'AuditEvent ledger is append-only; DELETE forbidden');
            END;
            """
        )
        self.conn.commit()

    def close(self) -> None:
        self.conn.close()

    def upsert_document(self, doc: DocumentRegistryRecord) -> None:
        self.conn.execute(
            """
            INSERT INTO document_registry (
                doc_id, file_name, doc_type, source_tier, version_or_date,
                source_owner, confidentiality, sha256_checksum, ingestion_ts,
                page_count, toc_page_offset, is_scanned
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(doc_id) DO UPDATE SET
                sha256_checksum=excluded.sha256_checksum,
                ingestion_ts=excluded.ingestion_ts,
                page_count=excluded.page_count,
                toc_page_offset=excluded.toc_page_offset
            """,
            (
                doc.doc_id,
                doc.file_name,
                doc.doc_type,
                doc.source_tier.value,
                doc.version_or_date,
                doc.source_owner,
                doc.confidentiality.value,
                doc.sha256_checksum,
                doc.ingestion_ts,
                doc.page_count,
                doc.toc_page_offset,
                1 if doc.is_scanned else 0,
            ),
        )
        self._maybe_commit()

    def list_documents(self) -> List[DocumentRegistryRecord]:
        rows = self.conn.execute("SELECT * FROM document_registry ORDER BY source_tier, file_name").fetchall()
        return [
            DocumentRegistryRecord(
                doc_id=r["doc_id"],
                file_name=r["file_name"],
                doc_type=r["doc_type"],
                source_tier=r["source_tier"],
                version_or_date=r["version_or_date"],
                source_owner=r["source_owner"],
                confidentiality=r["confidentiality"],
                sha256_checksum=r["sha256_checksum"],
                ingestion_ts=r["ingestion_ts"],
                page_count=r["page_count"],
                toc_page_offset=r["toc_page_offset"],
                is_scanned=bool(r["is_scanned"]),
            )
            for r in rows
        ]

    def save_extracted_field(self, rec: ExtractedFieldRecord) -> None:
        self.conn.execute(
            "INSERT INTO extracted_field_record(slot_id, payload_json) VALUES (?, ?) "
            "ON CONFLICT(slot_id) DO UPDATE SET payload_json=excluded.payload_json",
            (rec.slot_id, rec.model_dump_json()),
        )
        self._maybe_commit()

    def save_calculated_metric(self, rec: CalculatedMetricRecord) -> None:
        self.conn.execute(
            "INSERT INTO calculated_metric_record(metric_id, payload_json) VALUES (?, ?) "
            "ON CONFLICT(metric_id) DO UPDATE SET payload_json=excluded.payload_json",
            (rec.metric_id, rec.model_dump_json()),
        )
        self._maybe_commit()

    def save_compliance_test(self, rec: ComplianceTestRecord) -> None:
        self.conn.execute(
            "INSERT INTO compliance_test_record(rule_id, payload_json) VALUES (?, ?) "
            "ON CONFLICT(rule_id) DO UPDATE SET payload_json=excluded.payload_json",
            (rec.rule_id, rec.model_dump_json()),
        )
        self._maybe_commit()

    def save_conflict(self, rec: ConflictRecord) -> None:
        self.conn.execute(
            "INSERT INTO conflict_record(conflict_id, payload_json) VALUES (?, ?) "
            "ON CONFLICT(conflict_id) DO UPDATE SET payload_json=excluded.payload_json",
            (rec.conflict_id, rec.model_dump_json()),
        )
        self._maybe_commit()

    def save_override(self, ov: ReviewerOverride) -> None:
        self.conn.execute(
            "INSERT INTO reviewer_override(override_id, slot_id, payload_json) VALUES (?, ?, ?)",
            (ov.override_id, ov.slot_id, ov.model_dump_json()),
        )
        self._maybe_commit()

    def save_ic_section(self, sec: ICNoteSection) -> None:
        self.conn.execute(
            "INSERT INTO ic_note_section(section_index, payload_json) VALUES (?, ?) "
            "ON CONFLICT(section_index) DO UPDATE SET payload_json=excluded.payload_json",
            (sec.section_index, sec.model_dump_json()),
        )
        self._maybe_commit()

    def save_model_registry_entry(self, entry: ModelRegistryRecord) -> None:
        self.conn.execute(
            "INSERT INTO model_api_registry(component_id, payload_json) VALUES (?, ?) "
            "ON CONFLICT(component_id) DO UPDATE SET payload_json=excluded.payload_json",
            (entry.component_id, entry.model_dump_json()),
        )
        self._maybe_commit()

    def list_model_registry(self) -> List[ModelRegistryRecord]:
        rows = self.conn.execute("SELECT payload_json FROM model_api_registry ORDER BY component_id").fetchall()
        return [ModelRegistryRecord.model_validate_json(r["payload_json"]) for r in rows]

    def append_audit_event(
        self,
        actor: str,
        action: AuditAction,
        target_id: str,
        reason: str,
        source_file: str = "",
        page_or_section: str = "",
        before_value: Optional[str] = None,
        after_value: Optional[str] = None,
        version: int = 1,
        timestamp: Optional[str] = None,
    ) -> AuditEvent:
        last = self.conn.execute(
            "SELECT seq_no, event_hash FROM audit_event ORDER BY seq_no DESC LIMIT 1"
        ).fetchone()
        next_seq = (int(last["seq_no"]) + 1) if last else 1
        prev_hash = str(last["event_hash"]) if last else ("0" * 64)
        ev = AuditEvent(
            event_id=f"EVT-{next_seq:06d}-{uuid.uuid4().hex[:8]}",
            seq_no=next_seq,
            actor=actor,
            action=action,
            timestamp=timestamp or utc_now_iso(),
            target_id=target_id,
            source_file=source_file,
            page_or_section=page_or_section,
            before_value=before_value,
            after_value=after_value,
            reason=reason,
            version=version,
            prev_hash=prev_hash,
            event_hash="",
        )
        ev.event_hash = compute_audit_event_hash(ev)
        self.conn.execute(
            """
            INSERT INTO audit_event (
                seq_no, event_id, actor, action, timestamp, target_id,
                source_file, page_or_section, before_value, after_value,
                reason, version, prev_hash, event_hash
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ev.seq_no,
                ev.event_id,
                ev.actor,
                ev.action.value,
                ev.timestamp,
                ev.target_id,
                ev.source_file,
                ev.page_or_section,
                ev.before_value,
                ev.after_value,
                ev.reason,
                ev.version,
                ev.prev_hash,
                ev.event_hash,
            ),
        )
        self._maybe_commit()
        return ev

    def list_audit_events(self) -> List[AuditEvent]:
        rows = self.conn.execute("SELECT * FROM audit_event ORDER BY seq_no ASC").fetchall()
        return [
            AuditEvent(
                event_id=r["event_id"],
                seq_no=r["seq_no"],
                actor=r["actor"],
                action=AuditAction(r["action"]),
                timestamp=r["timestamp"],
                target_id=r["target_id"],
                source_file=r["source_file"],
                page_or_section=r["page_or_section"],
                before_value=r["before_value"],
                after_value=r["after_value"],
                reason=r["reason"],
                version=r["version"],
                prev_hash=r["prev_hash"],
                event_hash=r["event_hash"],
            )
            for r in rows
        ]

    def verify_audit_chain(self) -> Tuple[bool, int, Optional[str]]:
        events = self.list_audit_events()
        expected_prev = "0" * 64
        for idx, ev in enumerate(events, start=1):
            if ev.seq_no != idx:
                return False, len(events), f"Sequence discontinuity at seq_no={ev.seq_no}, expected={idx}"
            if ev.prev_hash != expected_prev:
                return False, len(events), f"prev_hash mismatch at seq_no={ev.seq_no}"
            expected_hash = compute_audit_event_hash(ev)
            if ev.event_hash != expected_hash:
                return False, len(events), f"event_hash mismatch at seq_no={ev.seq_no}"
            expected_prev = ev.event_hash
        return True, len(events), None


class ModelAndAPIRegistry:
    """Tracks every model, API, library, and dataset per 05_Read_Me.docx Sec 6."""

    DEFAULT_COMPONENTS: List[ModelRegistryRecord] = [
        ModelRegistryRecord(
            component_id="LIB_DECIMAL",
            name="Python decimal.Decimal (prec=28)",
            kind="LIBRARY",
            version="stdlib-3.12",
            locality="LOCAL_ONBOX",
            max_confidentiality=Confidentiality.RESTRICTED,
            purpose="Deterministic 28-digit fixed-point financial DAG",
        ),
        ModelRegistryRecord(
            component_id="LIB_PDFPLUMBER",
            name="pdfplumber + pypdf + pypdfium2 + Pillow",
            kind="LIBRARY",
            version="0.11.11",
            locality="LOCAL_ONBOX",
            max_confidentiality=Confidentiality.RESTRICTED,
            purpose="Local PDF table/text extraction and evidence crop rendering",
        ),
        ModelRegistryRecord(
            component_id="LIB_OFFICE_IO",
            name="python-pptx + openpyxl + python-docx",
            kind="LIBRARY",
            version="1.0.2/3.1.5/1.2.0",
            locality="LOCAL_ONBOX",
            max_confidentiality=Confidentiality.RESTRICTED,
            purpose="Local PPTX CME ingestion and Excel/Word deliverable generation",
        ),
        ModelRegistryRecord(
            component_id="OCR_ONBOX",
            name="Local On-Box OCR Adapter (Scanned Policy & Hindi/English Ads)",
            kind="MODEL",
            version="local-v1",
            locality="LOCAL_ONBOX",
            max_confidentiality=Confidentiality.RESTRICTED,
            purpose="Offline OCR over scanned Investment Policy (T4) and FE/Jansatta ads (T2)",
        ),
        ModelRegistryRecord(
            component_id="LLM_PUBLIC_NARRATIVE",
            name="Swappable Citation-Bound Narrative LLM (OpenRouter / Groq / Local)",
            kind="API",
            version="swappable-v1",
            locality="SWAPPABLE_PUBLIC_ONLY",
            max_confidentiality=Confidentiality.PUBLIC,
            purpose="Unstructured RHP prose extraction and citation-bound IC narrative (PUBLIC slots only)",
        ),
        ModelRegistryRecord(
            component_id="DATASET_TONBO_PUBLIC",
            name="Tonbo Imaging India Limited Public IPO Pack (RHP, NSE, Anchor, Ads, Rating)",
            kind="DATASET",
            version="2026-10-16",
            locality="LOCAL_ONBOX",
            max_confidentiality=Confidentiality.PUBLIC,
            purpose="Primary Mainboard 100% OFS reference dataset",
        ),
        ModelRegistryRecord(
            component_id="DATASET_POLICY_CME_LOCAL",
            name="AU Bank Redacted Investment Policy Extract & Sep-2026 CME PPTX",
            kind="DATASET",
            version="2026-09-30",
            locality="LOCAL_ONBOX",
            max_confidentiality=Confidentiality.RESTRICTED,
            purpose="Strictly local bank policy limits and exposure baseline",
        ),
    ]

    def __init__(self, db: Optional[VeriDeskDB] = None) -> None:
        self.db = db
        self._records: Dict[str, ModelRegistryRecord] = {}
        if self.db is not None:
            with self.db.batch_write():
                for rec in self.DEFAULT_COMPONENTS:
                    self.register(rec)
        else:
            for rec in self.DEFAULT_COMPONENTS:
                self.register(rec)

    def register(self, rec: ModelRegistryRecord) -> None:
        self._records[rec.component_id] = rec
        if self.db is not None:
            self.db.save_model_registry_entry(rec)

    def list_all(self) -> List[ModelRegistryRecord]:
        return list(self._records.values())
