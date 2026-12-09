import React from "react";
import { Cpu, DollarSign, Layers, Shield, Terminal } from "lucide-react";

const PILLARS = [
  {
    icon: Shield,
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    title: "1. Zero-Trust Enterprise Security",
    points: [
      "IAM Database Authentication via AlloyDB Python Connector — zero hardcoded DB passwords.",
      "Private Service Connect / Private IP VPC peering keeps AlloyDB completely off the public internet.",
      "PostgreSQL Row-Level Security (RLS) enforced natively inside ScaNN Inline Filtered vector scans.",
      "End-to-end TLS encryption and Cloud Secret Manager integration.",
    ],
  },
  {
    icon: Layers,
    color: "text-blue-400",
    border: "border-blue-500/30",
    title: "2. Elastic Cloud Scalability",
    points: [
      "AlloyDB Disaggregated Intelligent Storage scales seamlessly up to 64 TB without manual sharding.",
      "Dedicated AlloyDB Read Pools isolate bursty AI agent vector queries from primary OLTP writes.",
      "Cloud Run serverless containers auto-scale from 0 to N instances based on agent concurrency.",
      "ScaNN AUTO mode (`auto_maintenance = 'ON'`) continuously maintains partition quality as data grows.",
    ],
  },
  {
    icon: Cpu,
    color: "text-amber-400",
    border: "border-amber-500/30",
    title: "3. Industry-Leading Vector Performance",
    points: [
      "Up to 6x faster unfiltered vector queries via sequential SIMD-accelerated leaf scans vs random HNSW hops.",
      "Up to 10x faster filtered vector search via PostgreSQL query-planner Inline Bitmap & Adaptive Filtering.",
      "SQ8 (8-bit scalar quantization) cuts index RAM 3–4x while preserving ~96–98% recall; FLAT guarantees 99%+.",
      "Supports native 3,072-d `gemini-embedding-001` vectors where pgvector HNSW fails (>2,000-d cap).",
    ],
  },
  {
    icon: DollarSign,
    color: "text-teal-400",
    border: "border-teal-500/30",
    title: "4. FinOps & Single-DB Cost Optimization",
    points: [
      "Eliminates separate dedicated vector databases (Pinecone/Qdrant/Milvus) and brittle Debezium CDC pipelines.",
      "4x lower index memory footprint allows running on smaller AlloyDB vCPU/RAM tiers.",
      "Matryoshka Representation Learning (MRL) lets teams right-size 1,536-d / 768-d vectors without re-training.",
      "Cloud Run scale-to-zero eliminates idle agent compute bills outside business peaks.",
    ],
  },
];

const SCANN_SQL_SNIPPET = `-- 1. Enable extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS alloydb_scann CASCADE;

-- 2. Create Manually-Tuned SQ8 ScaNN Index (~100 vectors per leaf)
SET maintenance_work_mem = '2GB';
CREATE INDEX idx_catalog_scann_sq8 ON catalog_products
USING scann (embedding cosine)
WITH (mode = 'MANUAL', num_leaves = 1000, quantizer = 'SQ8', auto_maintenance = 'ON');

-- 3. Enforce Multi-Tenant RLS + Query-Time Recall Tuning
BEGIN;
SET LOCAL app.current_tenant_id = 'tenant_apex';
SET LOCAL scann.num_leaves_to_search = 15;
SELECT sku, title, price, rating
FROM catalog_products
WHERE in_stock = TRUE AND price <= 350 AND warehouse_region = 'US-EAST'
ORDER BY embedding <=> $1::vector
LIMIT 10;
COMMIT;`;

const LANGCHAIN_SNIPPET = `from langchain_google_alloydb_pg import AlloyDBEngine, AlloyDBVectorStore
from langchain_google_alloydb_pg.indexes import ScaNNIndex, ScaNNQueryOptions
from langchain_google_vertexai import VertexAIEmbeddings

engine = await AlloyDBEngine.afrom_instance(
    project_id="my-gcp-project", region="us-central1",
    cluster="alloypulse-cluster", instance="alloypulse-read-pool",
    database="alloypulse",
)
store = await AlloyDBVectorStore.create(
    engine=engine,
    table_name="catalog_products",
    embedding_service=VertexAIEmbeddings(model_name="gemini-embedding-001"),
)
# Apply zero-knob AUTO ScaNN index (or manual SQ8/FLAT)
await store.aapply_vector_index(ScaNNIndex(name="scann_auto_idx", mode="AUTO"))

# Tuned search with ScaNNQueryOptions
docs = await store.asimilarity_search(
    query="waterproof alpine hardshell jacket under $350",
    k=6,
    search_kwargs={"query_options": ScaNNQueryOptions(pct_leaves_to_search=15)},
)`;

export const ArchitectureTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {PILLARS.map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.title}
              className={`rounded-2xl border ${p.border} bg-slate-900/70 p-5`}
            >
              <div className="flex items-center gap-2.5 text-sm font-bold text-white">
                <Icon className={`h-5 w-5 ${p.color}`} />
                {p.title}
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                {p.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current ${p.color}`} />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Terminal className="h-4 w-4 text-emerald-400" />
            AlloyDB ScaNN SQL + RLS Production Pattern
          </div>
          <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
            {SCANN_SQL_SNIPPET}
          </pre>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Terminal className="h-4 w-4 text-blue-400" />
            LangChain (`langchain-google-alloydb-pg`) Integration
          </div>
          <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-blue-300">
            {LANGCHAIN_SNIPPET}
          </pre>
        </div>
      </div>
    </div>
  );
};
