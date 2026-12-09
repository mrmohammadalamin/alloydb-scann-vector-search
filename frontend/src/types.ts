export interface HealthResponse {
  status: string;
  service: string;
  mode: "alloydb_gcp" | "alloydb_omni" | "demo";
  embedding_model: string;
  embedding_dimensions: number;
  gemini_model: string;
  database: {
    connected: boolean;
    mode: string;
    version?: string;
    extensions: Array<{ name: string; version: string }>;
    read_pool_enabled?: boolean;
    iam_auth?: boolean;
    message?: string;
    error?: string;
  };
}

export interface TenantProfile {
  tenant_id: "tenant_apex" | "tenant_nova" | "tenant_verde";
  company_name: string;
  tier: string;
  default_region: string;
  badge_color: string;
  sample_queries: string[];
}

export interface ProductResult {
  sku: string;
  tenant_id: string;
  title: string;
  description: string;
  brand: string;
  category: string;
  subcategory: string;
  price: number;
  cost_price: number;
  margin_pct?: number;
  rating: number;
  review_count: number;
  stock_qty: number;
  in_stock: boolean;
  warehouse_region: string;
  sustainability_certified: boolean;
  similarity: number;
}

export interface IndexComparisonEntry {
  index_id: "scann_sq8" | "scann_flat" | "hnsw";
  label: string;
  latency_ms: number;
  results_count: number;
  speedup_vs_hnsw_x: number;
  explain_plan: string[];
}

export interface TraceStep {
  step: string;
  engine: string;
  summary: string;
  details: Record<string, unknown>;
}

export interface AgentQueryResponse {
  query: string;
  tenant_id: string;
  selected_index: "scann_sq8" | "scann_flat" | "hnsw";
  routing_rationale: string;
  extracted_filters: Record<string, unknown>;
  scann_leaves_to_search: number;
  answer: string;
  products: ProductResult[];
  sql_executed: string;
  source: "live_alloydb" | "reference_preview";
  index_comparison: IndexComparisonEntry[];
  trace_steps: TraceStep[];
}

export interface BenchmarkMetric {
  index_id: string;
  label: string;
  quantizer: string;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  avg_ms: number;
  qps: number;
  recall_at_10_pct: number;
  speedup_vs_hnsw_x: number;
  explain_plan: string[];
}

export interface BenchmarkWorkload {
  workload_id: string;
  name: string;
  description: string;
  selectivity: string;
  metrics: BenchmarkMetric[];
}

export interface BenchmarkResponse {
  run_id: string;
  source: "live_alloydb" | "reference_preview";
  environment_mode: string;
  notice?: string;
  dataset_rows: number;
  dimensions: number;
  tuning: {
    scann_num_leaves_to_search: number;
    scann_pre_reordering_num_neighbors: number;
    hnsw_ef_search: number;
    top_k: number;
  };
  storage_and_build: Array<{
    index_id: string;
    label: string;
    index_size_mb: number;
    build_time_seconds?: number;
    memory_reduction_vs_hnsw_x?: number;
    build_speedup_vs_hnsw_x?: number;
  }>;
  high_dim_3072_test?: {
    dimensions: number;
    embedding_model: string;
    hnsw: { status: string; error?: string; explanation?: string };
    scann_sq8: {
      status: string;
      build_time_seconds?: number;
      index_size_mb?: number;
      explanation?: string;
    };
  };
  workloads: BenchmarkWorkload[];
}

export interface TCOResponse {
  inputs: {
    num_vectors_millions: number;
    dimensions: number;
    target_qps: number;
    high_availability: boolean;
  };
  memory_footprint_gb: {
    raw_float32_gb: number;
    pgvector_hnsw_gb: number;
    alloydb_scann_sq8_gb: number;
    alloydb_scann_flat_gb: number;
    sq8_memory_reduction_x: number;
  };
  architectures: Array<{
    id: string;
    name: string;
    recommended: boolean;
    vcpus_provisioned: number;
    index_ram_gb: number;
    monthly_cost_usd: number;
    annual_cost_usd: number;
    breakdown: {
      database_compute_usd: number;
      storage_usd: number;
      vector_db_usd: number;
      cdc_sync_pipeline_usd: number;
    };
    advantages: string[];
  }>;
  summary: {
    monthly_savings_vs_dual_usd: number;
    annual_savings_vs_dual_usd: number;
    savings_vs_dual_pct: number;
    monthly_savings_vs_hnsw_usd: number;
    savings_vs_hnsw_pct: number;
  };
}
