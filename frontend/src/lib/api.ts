import {
  AuditVerifyResponse,
  BenchmarkResponse,
  DealState,
  DemoProfile,
  HealthResponse,
  LintNarrativeResponse,
  ModelRegistryResponse,
  UserRole,
} from "@/types/veridesk";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
)
  .trim()
  .replace(/\/+$/, "");

export function cropImageUrl(cropUri: string | null | undefined): string | null {
  if (!cropUri) return null;
  if (/^https?:\/\//i.test(cropUri)) return cropUri;
  const normalized = cropUri.startsWith("/") ? cropUri : `/${cropUri}`;
  return `${API_BASE}${normalized}`;
}

export function exportArtifactUrl(
  dealId: string,
  artifact:
    | "excel"
    | "word"
    | "exceptions_json"
    | "exceptions_csv"
    | "audit_json"
    | "audit_csv"
): string {
  return `${API_BASE}/api/deals/${encodeURIComponent(dealId)}/export/${artifact}`;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const payload = await res.json();
      if (payload?.detail) {
        detail = typeof payload.detail === "string" ? payload.detail : JSON.stringify(payload.detail);
      }
    } catch {
      const txt = await res.text().catch(() => "");
      if (txt) detail = txt;
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/api/health");
}

export function fetchModelRegistry(): Promise<ModelRegistryResponse> {
  return apiFetch<ModelRegistryResponse>("/api/governance/model-registry");
}

export function createDemoDeal(
  profile: DemoProfile,
  role: UserRole = "IC_APPROVER"
): Promise<DealState> {
  return apiFetch<DealState>(
    `/api/deals/demo/${encodeURIComponent(profile)}?role=${encodeURIComponent(role)}`,
    { method: "POST" }
  );
}

export function fetchDealState(
  dealId: string,
  role: UserRole = "IC_APPROVER"
): Promise<DealState> {
  return apiFetch<DealState>(
    `/api/deals/${encodeURIComponent(dealId)}/state?role=${encodeURIComponent(role)}`
  );
}

export function ingestCustomDeal(
  formData: FormData,
  role: UserRole = "IC_APPROVER"
): Promise<DealState> {
  return apiFetch<DealState>(
    `/api/deals/ingest?role=${encodeURIComponent(role)}`,
    {
      method: "POST",
      body: formData,
    }
  );
}

export function resolveConflict(
  dealId: string,
  payload: {
    conflict_id?: string;
    slot_id?: string;
    selected_value: string;
    rationale: string;
    reviewer: string;
  },
  role: UserRole = "IC_APPROVER"
): Promise<DealState> {
  return apiFetch<DealState>(
    `/api/deals/${encodeURIComponent(dealId)}/resolve-conflict?role=${encodeURIComponent(role)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export function injectConflict(
  dealId: string,
  payload: {
    slot_id?: string;
    competing_source?: string;
    competing_value?: string;
    reason?: string;
  } = {},
  role: UserRole = "IC_APPROVER"
): Promise<DealState> {
  return apiFetch<DealState>(
    `/api/deals/${encodeURIComponent(dealId)}/inject-conflict?role=${encodeURIComponent(role)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export function simulateBid(
  dealId: string,
  payload: {
    proposed_bid_cr: string;
    price_band_high?: string;
    gmp_inr?: string;
    treps_rate_pct?: string;
    fd_rate_pct?: string;
    expected_listing_gain_pct?: string;
    blocked_days?: number;
  },
  role: UserRole = "IC_APPROVER"
): Promise<DealState> {
  return apiFetch<DealState>(
    `/api/deals/${encodeURIComponent(dealId)}/simulate-bid?role=${encodeURIComponent(role)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export function lintNarrative(
  dealId: string,
  text: string
): Promise<LintNarrativeResponse> {
  return apiFetch<LintNarrativeResponse>(
    `/api/deals/${encodeURIComponent(dealId)}/lint-narrative`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }
  );
}

export function verifyAuditChain(dealId: string): Promise<AuditVerifyResponse> {
  return apiFetch<AuditVerifyResponse>(
    `/api/deals/${encodeURIComponent(dealId)}/audit/verify`
  );
}

export function runBenchmarkSuite(): Promise<BenchmarkResponse> {
  return apiFetch<BenchmarkResponse>("/api/benchmark/run");
}
