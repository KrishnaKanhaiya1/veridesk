"""Strict InfoSec Pre-Push Audit Script for VeriDesk DCM."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List

REPO_ROOT = Path(__file__).resolve().parents[1]

REQUIRED_GITIGNORE_ENTRIES = [
    "data_private/",
    "backend/data/exports/",
    "backend/static/crops_private/",
    "docs/ppt_screenshots/",
    "*.zip",
    ".env",
    ".env.local",
    "*.db",
    "*.db-wal",
    "*.db-shm",
]

FORBIDDEN_PATH_PATTERNS = [
    re.compile(r"data_private/", re.I),
    re.compile(r"crops_private/", re.I),
    re.compile(r"ppt_screenshots/", re.I),
    re.compile(r"backend/data/", re.I),
    re.compile(r"Equity_Investments_IPO_Extract", re.I),
    re.compile(r"Capital Market Exposure", re.I),
    re.compile(r"\.(?:zip|db|db-wal|db-shm|xlsx|docx|pptx)$", re.I),
]

SECRET_PATTERNS = [
    ("OPENAI_OR_OPENROUTER_KEY", re.compile(r"\bsk-(?:or-v1-)?[A-Za-z0-9_\-]{18,}\b")),
    ("GROQ_API_KEY", re.compile(r"\bgsk_[A-Za-z0-9]{18,}\b")),
    ("AWS_ACCESS_KEY", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("PRIVATE_KEY_BLOCK", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----")),
    ("HARDCODED_BEARER", re.compile(r"Authorization[\"']?\s*[:=]\s*[\"']Bearer\s+[A-Za-z0-9._\-]{16,}[\"']")),
]

TEXT_EXTENSIONS = {
    ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".json", ".yaml", ".yml",
    ".md", ".txt", ".css", ".env", ".example", ".toml", ".cfg", ".ini", "",
}


def _git_output(args: List[str]) -> List[str]:
    proc = subprocess.run(
        ["git", *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    return [line.strip().replace("\\", "/") for line in proc.stdout.splitlines() if line.strip()]


def run_audit() -> Dict[str, Any]:
    findings: List[str] = []

    # 1. Verify .gitignore rules (including no UTF-8 BOM on line 1)
    gi_path = REPO_ROOT / ".gitignore"
    if not gi_path.exists():
        findings.append("Missing root .gitignore file.")
        gi_lines: set[str] = set()
    else:
        raw_bytes = gi_path.read_bytes()
        if raw_bytes.startswith(b"\xef\xbb\xbf"):
            findings.append(".gitignore contains a UTF-8 BOM; remove BOM so line-1 ignore rules work everywhere.")
        gi_lines = {ln.strip() for ln in gi_path.read_text(encoding="utf-8").splitlines() if ln.strip() and not ln.strip().startswith("#")}
        for req in REQUIRED_GITIGNORE_ENTRIES:
            if req not in gi_lines:
                findings.append(f".gitignore missing required entry: {req}")

    # 2. Verify every tracked + untracked-but-unignored file
    unignored_files = sorted(set(_git_output(["ls-files", "--cached", "--others", "--exclude-standard"])))
    if not unignored_files:
        findings.append("No tracked or unignored files discovered by git ls-files.")

    forbidden_hits: List[str] = []
    secret_hits: List[Dict[str, Any]] = []

    for rel in unignored_files:
        for pat in FORBIDDEN_PATH_PATTERNS:
            if pat.search(rel):
                forbidden_hits.append(f"{rel} (matched {pat.pattern})")
                break

        p = REPO_ROOT / rel
        if not p.is_file():
            continue
        if p.name == "infosec_audit.py":
            continue
        if p.suffix.lower() in TEXT_EXTENSIONS or p.name in {"Dockerfile", ".dockerignore", ".gitignore"}:
            try:
                content = p.read_text(encoding="utf-8", errors="ignore")
            except Exception:
                continue
            for sec_name, sec_re in SECRET_PATTERNS:
                for m in sec_re.finditer(content):
                    secret_hits.append({"file": rel, "type": sec_name, "snippet": m.group(0)[:12] + "..."})

    if forbidden_hits:
        findings.append(f"Forbidden confidential/runtime files exposed to Git: {forbidden_hits}")
    if secret_hits:
        findings.append(f"Potential leaked secret(s) detected: {secret_hits}")

    # 3. Verify crops_public/*.png exist and are NOT ignored
    crops_public_dir = REPO_ROOT / "backend" / "static" / "crops_public"
    public_pngs = sorted(p.name for p in crops_public_dir.glob("*.png")) if crops_public_dir.exists() else []
    if len(public_pngs) < 16:
        findings.append(f"Expected >= 16 PNG files in backend/static/crops_public/, found {len(public_pngs)}: {public_pngs}")
    unignored_public_pngs = [f for f in unignored_files if f.startswith("backend/static/crops_public/") and f.endswith(".png")]
    if len(unignored_public_pngs) < 16:
        findings.append(f"backend/static/crops_public/*.png appears gitignored or missing from unignored list ({len(unignored_public_pngs)} found).")

    # 4. Explicitly verify sensitive local artifacts are ignored if present on disk
    for local_sensitive in ("data_private", "backend/static/crops_private", "docs/ppt_screenshots", "backend/data/exports"):
        target = REPO_ROOT / local_sensitive
        if target.exists():
            chk = subprocess.run(
                ["git", "check-ignore", "-q", local_sensitive],
                cwd=str(REPO_ROOT),
            )
            if chk.returncode != 0:
                findings.append(f"Sensitive local path is NOT ignored by git: {local_sensitive}")

    return {
        "passed": len(findings) == 0,
        "unignored_file_count": len(unignored_files),
        "crops_public_png_count": len(unignored_public_pngs),
        "forbidden_hits": forbidden_hits,
        "secret_hits": secret_hits,
        "findings": findings,
    }


def main() -> int:
    res = run_audit()
    print(json.dumps(res, indent=2))
    return 0 if res["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
