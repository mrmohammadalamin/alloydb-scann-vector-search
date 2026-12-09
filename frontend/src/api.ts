import type {
  AgentQueryResponse,
  BenchmarkResponse,
  HealthResponse,
  TCOResponse,
  TenantProfile,
} from "./types";

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => jsonFetch<HealthResponse>("/api/health"),
  getTenants: () => jsonFetch<{ tenants: TenantProfile[] }>("/api/tenants"),
  queryAgent: (body: {
    query: string;
    tenant_id: string;
    index_choice: "auto" | "scann_sq8" | "scann_flat" | "hnsw";
    compare_all_indexes: boolean;
    top_k: number;
  }) =>
    jsonFetch<AgentQueryResponse>("/api/agent/query", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  runBenchmark: (body: {
    num_queries: number;
    top_k: number;
    scann_leaves_to_search: number;
    pre_reordering_num_neighbors: number;
    hnsw_ef_search: number;
  }) =>
    jsonFetch<BenchmarkResponse>("/api/benchmarks/run", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  calculateTCO: (body: {
    num_vectors_millions: number;
    dimensions: 768 | 1536 | 3072;
    target_qps: number;
    high_availability: boolean;
  }) =>
    jsonFetch<TCOResponse>("/api/tco/calculate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
