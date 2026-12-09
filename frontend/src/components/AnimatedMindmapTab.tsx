import React, { useMemo, useState } from "react";
import {
  Cpu,
  GitBranch,
  Layers,
  Pause,
  Play,
  Sparkles,
  Workflow,
  Zap,
} from "lucide-react";

type MindmapMode = "architecture" | "query_flow" | "scann_internals";

interface MindNode {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  color: string;
  bg: string;
  isHub?: boolean;
  service: string;
  summary: string;
  snippet: string;
  impact: string;
}

interface MindEdge {
  id: string;
  from: string;
  to: string;
  color: string;
  label?: string;
}

const MINDMAPS: Record<
  MindmapMode,
  {
    title: string;
    subtitle: string;
    nodes: MindNode[];
    edges: MindEdge[];
  }
> = {
  architecture: {
    title: "Google Cloud End-to-End Solution Architecture Mindmap",
    subtitle:
      "Click any node to inspect how Google Cloud AlloyDB, ScaNN, Vertex AI, Cloud Run, and IAM Security interconnect.",
    nodes: [
      {
        id: "hub",
        label: "AlloyPulse AI",
        sublabel: "Unified Data Agent Platform",
        x: 500,
        y: 270,
        color: "#38bdf8",
        bg: "#0c4a6e",
        isHub: true,
        service: "Google Cloud Architecture Hub",
        summary:
          "Single-database operational + high-dimensional vector AI agent combining AlloyDB ScaNN, Vertex AI Gemini, LangGraph, and Cloud Run.",
        snippet: "AlloyDB (ACID + ScaNN) + Vertex AI + Cloud Run (Private VPC)",
        impact: "Eliminates separate vector DB & CDC sync lag; cuts TCO 45–60%.",
      },
      // Branch 1: Edge & Serverless UI (Top-Left)
      {
        id: "cloud_run",
        label: "Cloud Run Service",
        sublabel: "FastAPI + React Studio",
        x: 215,
        y: 115,
        color: "#60a5fa",
        bg: "#172554",
        service: "Google Cloud Run (min=0, max=5)",
        summary:
          "Serves the React + Recharts UI and FastAPI backend in one container with Direct VPC Egress to AlloyDB over Private IP.",
        snippet: "gcloud run deploy alloypulse-ai --vpc-egress=private-ranges-only --min-instances=0",
        impact: "Serverless scale-to-zero billing; zero public database exposure.",
      },
      {
        id: "cloud_build",
        label: "Cloud Build & AR",
        sublabel: "CI/CD + Bootstrap Job",
        x: 75,
        y: 235,
        color: "#818cf8",
        bg: "#1e1b4b",
        service: "Cloud Build + Artifact Registry + Cloud Run Jobs",
        summary:
          "Multi-stage Docker image built in Cloud Build; Private-VPC Cloud Run Job loads 50K–100K vectors via PostgreSQL COPY and builds indexes.",
        snippet: "gcloud run jobs deploy alloypulse-bootstrap --command=python --args=-m,backend.bootstrap_gcp",
        impact: "In-region Gigabit loading with zero local database exposure.",
      },
      // Branch 2: Google AI & LangGraph (Top-Right)
      {
        id: "vertex_gemini",
        label: "Vertex AI Gemini 2.5",
        sublabel: "LangGraph Data Agent",
        x: 785,
        y: 115,
        color: "#c084fc",
        bg: "#3b0764",
        service: "Vertex AI (gemini-2.5-flash) + LangGraph",
        summary:
          "4-node LangGraph agent extracts structured SQL filters, adaptively routes between ScaNN SQ8 vs FLAT, and synthesizes grounded answers.",
        snippet: "ChatVertexAI(model_name='gemini-2.5-flash') -> StateGraph[extract -> route -> retrieve -> synthesize]",
        impact: "Combines semantic understanding with strict relational accuracy.",
      },
      {
        id: "vertex_embed",
        label: "Gemini Embeddings",
        sublabel: "1,536-d / 3,072-d MRL",
        x: 925,
        y: 245,
        color: "#e879f9",
        bg: "#4a044e",
        service: "Vertex AI gemini-embedding-001 + google_ml_integration",
        summary:
          "Matryoshka Representation Learning (MRL) produces 1,536-d vectors for apples-to-apples HNSW/ScaNN tests and 3,072-d full-precision vectors.",
        snippet: "VertexAIEmbeddings(model_name='gemini-embedding-001') # 1536d & 3072d",
        impact: "Native 3,072-d indexing in AlloyDB ScaNN (blocked in pgvector HNSW).",
      },
      // Branch 3: AlloyDB ScaNN Engine (Bottom-Right)
      {
        id: "alloydb_core",
        label: "AlloyDB PostgreSQL 16",
        sublabel: "Disaggregated Storage",
        x: 785,
        y: 425,
        color: "#34d399",
        bg: "#064e3b",
        service: "Google Cloud AlloyDB (Primary + Read Pools)",
        summary:
          "Enterprise PostgreSQL 16 with disaggregated storage (up to 64 TB) and horizontal Read Pools isolating AI agent queries from OLTP writes.",
        snippet: "CREATE EXTENSION vector; CREATE EXTENSION alloydb_scann CASCADE;",
        impact: "ACID-fresh inventory & pricing on every AI vector search.",
      },
      {
        id: "scann_index",
        label: "alloydb_scann Index",
        sublabel: "SQ8 / FLAT / Inline Filter",
        x: 590,
        y: 490,
        color: "#10b981",
        bg: "#022c22",
        service: "Google Research ScaNN Engine inside PostgreSQL",
        summary:
          "K-means tree partitioning with SQ8 8-bit scalar quantization (4.16x less RAM), FLAT (>=99% recall), and Inline Bitmap Filtering.",
        snippet: "USING scann (embedding cosine) WITH (num_leaves = 500, quantizer = 'SQ8')",
        impact: "Up to 6x faster unfiltered, 10x faster filtered, 4.16x less RAM.",
      },
      // Branch 4: Zero-Trust Security (Bottom-Left)
      {
        id: "security_rls",
        label: "IAM Auth + PG RLS",
        sublabel: "Private VPC Zero-Trust",
        x: 215,
        y: 425,
        color: "#fbbf24",
        bg: "#451a03",
        service: "AlloyDB IAM Auth + Private Service Access + PostgreSQL RLS",
        summary:
          "Passwordless IAM service account login via AlloyDB Python Connector; PostgreSQL Row-Level Security isolates tenants inside vector scans.",
        snippet: "SET LOCAL app.current_tenant_id = 'tenant_apex'; -- Enforced inside ScaNN scan",
        impact: "Zero cross-tenant data leakage & zero static database passwords.",
      },
      {
        id: "langchain_pg",
        label: "LangChain AlloyDB",
        sublabel: "AlloyDBVectorStore",
        x: 395,
        y: 490,
        color: "#22d3ee",
        bg: "#083344",
        service: "langchain-google-alloydb-pg",
        summary:
          "Official Google LangChain adapter (`AlloyDBEngine`, `AlloyDBVectorStore`, `ScaNNIndex`, `ScaNNQueryOptions`) for production RAG agents.",
        snippet: "ScaNNQueryOptions(pct_leaves_to_search=15)",
        impact: "Runtime recall/latency tuning without rebuilding indexes.",
      },
    ],
    edges: [
      { id: "e1", from: "cloud_build", to: "cloud_run", color: "#818cf8" },
      { id: "e2", from: "cloud_run", to: "hub", color: "#60a5fa", label: "HTTPS + Direct VPC" },
      { id: "e3", from: "hub", to: "vertex_gemini", color: "#c084fc", label: "LangGraph" },
      { id: "e4", from: "vertex_gemini", to: "vertex_embed", color: "#e879f9", label: "MRL Vectors" },
      { id: "e5", from: "hub", to: "alloydb_core", color: "#34d399", label: "mTLS Connector" },
      { id: "e6", from: "alloydb_core", to: "scann_index", color: "#10b981", label: "Inline Filter" },
      { id: "e7", from: "hub", to: "security_rls", color: "#fbbf24", label: "IAM + RLS" },
      { id: "e8", from: "security_rls", to: "langchain_pg", color: "#22d3ee" },
      { id: "e9", from: "langchain_pg", to: "scann_index", color: "#22d3ee", label: "ScaNNQueryOptions" },
    ],
  },

  query_flow: {
    title: "Live Hybrid Query Execution Flow Mindmap",
    subtitle:
      "Follow a real multi-tenant natural language query through every stage from prompt to ACID-verified ScaNN retrieval.",
    nodes: [
      {
        id: "q_user",
        label: "1. User Prompt",
        sublabel: "Natural Language + Tenant",
        x: 95,
        y: 270,
        color: "#60a5fa",
        bg: "#172554",
        service: "React Studio -> FastAPI /api/agent/query",
        summary:
          "User submits: 'Waterproof alpine hardshell jacket under $350 in stock in US-EAST rated 4.5+' under tenant_apex.",
        snippet: "POST /api/agent/query { tenant_id: 'tenant_apex', index_choice: 'auto' }",
        impact: "Captures both semantic intent and hard transactional constraints.",
      },
      {
        id: "q_extract",
        label: "2. Filter Extraction",
        sublabel: "Vertex AI Gemini 2.5",
        x: 285,
        y: 145,
        color: "#c084fc",
        bg: "#3b0764",
        service: "LangGraph Node 1 (extract_intent)",
        summary:
          "Gemini parses structured predicates: in_stock=TRUE, max_price=350, warehouse_region='US-EAST', min_rating=4.5, precision_intent.",
        snippet: "{ in_stock_only: true, max_price: 350, warehouse_region: 'US-EAST', min_rating: 4.5 }",
        impact: "Converts fuzzy human requests into exact SQL WHERE clauses.",
      },
      {
        id: "q_router",
        label: "3. Adaptive Router",
        sublabel: "SQ8 vs FLAT + Leaves",
        x: 500,
        y: 270,
        color: "#fbbf24",
        bg: "#451a03",
        isHub: true,
        service: "LangGraph Node 2 (route_vector_index)",
        summary:
          "Routes fast operational queries to ScaNN SQ8 (4.16x less RAM) and strict certified/compliance queries to ScaNN FLAT (>=99% recall).",
        snippet: "SET LOCAL scann.num_leaves_to_search = 25; -- Widens leaves for >=3 filters",
        impact: "Balances sub-10ms latency with strict enterprise accuracy.",
      },
      {
        id: "q_rls",
        label: "4. RLS & Private VPC",
        sublabel: "SET LOCAL tenant_id",
        x: 500,
        y: 95,
        color: "#f59e0b",
        bg: "#451a03",
        service: "AlloyDB IAM Auth + PostgreSQL RLS",
        summary:
          "Opens a transaction on AlloyDB via passwordless IAM Auth and binds the tenant context strictly to this transaction.",
        snippet: "SELECT set_config('app.current_tenant_id', 'tenant_apex', true);",
        impact: "PostgreSQL engine blocks all cross-tenant rows at scan time.",
      },
      {
        id: "q_scann",
        label: "5. Inline ScaNN Scan",
        sublabel: "B-Tree + Quantized Leaves",
        x: 725,
        y: 165,
        color: "#10b981",
        bg: "#064e3b",
        service: "AlloyDB Query Optimizer + alloydb_scann",
        summary:
          "Pairs composite B-Tree metadata bitmaps with ScaNN K-means leaves to evaluate filters inline during SIMD distance scoring.",
        snippet: "Custom Scan (vector scan) -> Index Scan on idx_bench_scann_sq8_cosine",
        impact: "Avoids HNSW's post-filtering row waste under tight selectivity.",
      },
      {
        id: "q_compare",
        label: "5b. Side-by-Side EXPLAIN",
        sublabel: "ScaNN vs HNSW Telemetry",
        x: 725,
        y: 385,
        color: "#38bdf8",
        bg: "#0c4a6e",
        service: "EXPLAIN (ANALYZE, BUFFERS) Inspector",
        summary:
          "Runs identical RLS-protected query on ScaNN SQ8, ScaNN FLAT, and pgvector HNSW to return real live server-side latency & plans.",
        snippet: "EXPLAIN (ANALYZE, BUFFERS) SELECT ... ORDER BY embedding <=> $1 LIMIT 6",
        impact: "Instant live proof during engineering reviews & demos.",
      },
      {
        id: "q_synth",
        label: "6. Grounded Answer",
        sublabel: "ACID Stock + Citations",
        x: 915,
        y: 270,
        color: "#34d399",
        bg: "#022c22",
        service: "LangGraph Node 4 (synthesize_response)",
        summary:
          "Returns live stock counts, prices, SKU citations, and speedup telemetry — guaranteed 100% consistent with operational Postgres tables.",
        snippet: "Found 5 ACID-verified SKUs (733 units in stock, 1.49ms DB execution)",
        impact: "Zero hallucinated or out-of-stock product recommendations.",
      },
    ],
    edges: [
      { id: "qe1", from: "q_user", to: "q_extract", color: "#60a5fa", label: "Prompt" },
      { id: "qe2", from: "q_extract", to: "q_router", color: "#c084fc", label: "Predicates" },
      { id: "qe3", from: "q_rls", to: "q_router", color: "#f59e0b", label: "Tenant RLS" },
      { id: "qe4", from: "q_router", to: "q_scann", color: "#10b981", label: "SQ8 / FLAT" },
      { id: "qe5", from: "q_router", to: "q_compare", color: "#38bdf8", label: "A/B Plan" },
      { id: "qe6", from: "q_scann", to: "q_synth", color: "#34d399", label: "Top-K SKUs" },
      { id: "qe7", from: "q_compare", to: "q_synth", color: "#38bdf8", label: "Telemetry" },
    ],
  },

  scann_internals: {
    title: "AlloyDB ScaNN vs. pgvector HNSW Internals Mindmap",
    subtitle:
      "Compare why Google Research's tree-quantized ScaNN index beats graph-based HNSW on memory, filtering, and 3,072-d scale.",
    nodes: [
      {
        id: "cmp_hub",
        label: "Vector Index Engine",
        sublabel: "PostgreSQL 16 Storage",
        x: 500,
        y: 270,
        color: "#38bdf8",
        bg: "#0c4a6e",
        isHub: true,
        service: "AlloyDB Vector Search Layer",
        summary:
          "Both pgvector HNSW and AlloyDB ScaNN run natively inside PostgreSQL, but their data structures behave drastically differently at scale.",
        snippet: "bench_hnsw (58.6 MB) vs bench_scann_sq8 (14.1 MB) on identical 50K x 1536d rows",
        impact: "Index architecture determines RAM cost, filtered latency, and max dimensions.",
      },
      // Left Side: HNSW Bottlenecks
      {
        id: "hnsw_root",
        label: "pgvector HNSW",
        sublabel: "Hierarchical Graph",
        x: 245,
        y: 270,
        color: "#f43f5e",
        bg: "#4c0519",
        service: "Standard OSS pgvector HNSW",
        summary:
          "Stores full float32 vectors + multi-layer navigation pointers. Fast on tiny unfiltered sets, but hits walls as scale and filters grow.",
        snippet: "USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64)",
        impact: "58.59 MB at 50K rows (~1.15 GB at 1M rows, ~53 GB at 5M rows).",
      },
      {
        id: "hnsw_ram",
        label: "4x RAM Bloat",
        sublabel: "Random Pointer Hops",
        x: 90,
        y: 120,
        color: "#fb7185",
        bg: "#4c0519",
        service: "HNSW Memory Overhead",
        summary:
          "Multi-layer graph links + uncompressed float32 vectors require ~1.85x raw vector bytes in RAM; disk spills cause latency cliffs.",
        snippet: "Buffers: shared hit=1690 read=284 (Random pointer-chasing graph traversal)",
        impact: "Forces oversized vCPU/RAM database tiers as embeddings grow.",
      },
      {
        id: "hnsw_filter",
        label: "Post-Filter Waste",
        sublabel: "Tight Filter Slowdown",
        x: 90,
        y: 270,
        color: "#fb7185",
        bg: "#4c0519",
        service: "HNSW Filtered Search Bottleneck",
        summary:
          "Traverses graph first, then discards rows failing WHERE predicates (in_stock, price, RLS) — wasting CPU and dropping Recall@10.",
        snippet: "Filtered (Medium): 50.15 ms p50 vs ScaNN 23.9 ms (up to 10x slower at scale)",
        impact: "Slows down multi-tenant and real-time operational AI agents.",
      },
      {
        id: "hnsw_2000",
        label: "2,000-d Hard Cap",
        sublabel: "Blocks 3,072-d Gemini",
        x: 90,
        y: 425,
        color: "#fb7185",
        bg: "#4c0519",
        service: "pgvector Float32 Dimension Limit",
        summary:
          "Attempting to create an HNSW index on native 3,072-d gemini-embedding-001 vector columns fails immediately.",
        snippet: "ERROR: column cannot have more than 2000 dimensions for hnsw index",
        impact: "Forces lossy truncation or workarounds for modern large models.",
      },
      // Right Side: ScaNN Advantages
      {
        id: "scann_root",
        label: "AlloyDB ScaNN",
        sublabel: "K-Means Tree Index",
        x: 755,
        y: 270,
        color: "#10b981",
        bg: "#064e3b",
        service: "Google Research alloydb_scann",
        summary:
          "Partitions vector space into K-means leaves (~100 vectors/leaf) with SIMD sequential scanning and PostgreSQL planner integration.",
        snippet: "USING scann (embedding cosine) WITH (num_leaves = 500, quantizer = 'SQ8')",
        impact: "4.16x smaller RAM, faster filtered search, native 3,072-d support.",
      },
      {
        id: "scann_sq8",
        label: "SQ8 & FLAT Modes",
        sublabel: "4.16x Smaller RAM",
        x: 910,
        y: 120,
        color: "#34d399",
        bg: "#022c22",
        service: "Quantization Flexibility",
        summary:
          "SQ8 compresses float32 -> int8 for 4.16x smaller index memory (14.08 MB vs 58.59 MB); FLAT preserves full precision for >=99% recall.",
        snippet: "quantizer = 'SQ8' (14.08 MB) | quantizer = 'FLAT' (44.38 MB, >=99% recall)",
        impact: "Runs 4x more vectors per GB of AlloyDB memory.",
      },
      {
        id: "scann_inline",
        label: "Inline Bitmap Filter",
        sublabel: "Adaptive Optimizer",
        x: 910,
        y: 270,
        color: "#34d399",
        bg: "#022c22",
        service: "PostgreSQL Planner + ScaNN Synergy",
        summary:
          "Evaluates B-Tree metadata filters and PostgreSQL RLS policies inline during tree leaf scanning — adapting automatically to selectivity.",
        snippet: "Execution Strategy: Index Scan on idx_bench_scann_sq8_cosine (Inline Filter)",
        impact: "Up to 10x faster filtered search with consistent high recall.",
      },
      {
        id: "scann_3072",
        label: "3,072-d Native PCA",
        sublabel: "Zero Dimension Wall",
        x: 910,
        y: 425,
        color: "#34d399",
        bg: "#022c22",
        service: "Automated PCA + High-Dim Indexing",
        summary:
          "Indexes native 3,072-d gemini-embedding-001 columns out of the box (5.93 MB index on showcase table) with zero manual pipelines.",
        snippet: "CREATE INDEX idx_3072_scann ON high_dim_3072_showcase USING scann (embedding_3072 cosine);",
        impact: "Future-proof for ultra-high-dimensional multimodal embeddings.",
      },
    ],
    edges: [
      { id: "ce1", from: "cmp_hub", to: "hnsw_root", color: "#f43f5e", label: "Baseline" },
      { id: "ce2", from: "hnsw_root", to: "hnsw_ram", color: "#fb7185" },
      { id: "ce3", from: "hnsw_root", to: "hnsw_filter", color: "#fb7185" },
      { id: "ce4", from: "hnsw_root", to: "hnsw_2000", color: "#fb7185" },
      { id: "ce5", from: "cmp_hub", to: "scann_root", color: "#10b981", label: "Google ScaNN" },
      { id: "ce6", from: "scann_root", to: "scann_sq8", color: "#34d399" },
      { id: "ce7", from: "scann_root", to: "scann_inline", color: "#34d399" },
      { id: "ce8", from: "scann_root", to: "scann_3072", color: "#34d399" },
    ],
  },
};

function buildCurvePath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  // Gentle curved mindmap branch
  const cx1 = mx - dy * 0.12;
  const cy1 = my + dx * 0.06;
  return `M ${x1} ${y1} Q ${cx1} ${cy1} ${x2} ${y2}`;
}

export const AnimatedMindmapTab: React.FC = () => {
  const [mode, setMode] = useState<MindmapMode>("architecture");
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [selectedId, setSelectedId] = useState<string>("hub");

  const currentMap = MINDMAPS[mode];

  const nodeById = useMemo(() => {
    const map: Record<string, MindNode> = {};
    currentMap.nodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [currentMap]);

  const selectedNode = nodeById[selectedId] ?? currentMap.nodes[0];

  const handleModeChange = (nextMode: MindmapMode) => {
    setMode(nextMode);
    setSelectedId(MINDMAPS[nextMode].nodes[0].id);
  };

  const durationSec = speed === 2 ? 1.5 : 3.0;

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <GitBranch className="h-4 w-4 text-emerald-400" />
              Interactive Animated Technical Mindmap
            </div>
            <p className="mt-1 text-xs text-slate-400">{currentMap.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="inline-flex rounded-xl border border-slate-700/80 bg-slate-950 p-1">
              {(
                [
                  { id: "architecture", label: "GCP Architecture", icon: Layers },
                  { id: "query_flow", label: "Live Query Flow", icon: Workflow },
                  { id: "scann_internals", label: "ScaNN vs HNSW", icon: Cpu },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleModeChange(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === item.id
                        ? "bg-blue-600 text-white shadow"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Animation Controls */}
            <button
              onClick={() => setPlaying(!playing)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
            >
              {playing ? <Pause className="h-3.5 w-3.5 text-amber-400" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
              {playing ? "Pause Flow" : "Play Flow"}
            </button>

            <button
              onClick={() => setSpeed(speed === 1 ? 2 : 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs font-semibold text-blue-300 hover:border-blue-500/60"
            >
              <Zap className="h-3.5 w-3.5" />
              {speed}x
            </button>
          </div>
        </div>
      </div>

      {/* Interactive SVG Canvas + Node Details Drawer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3 xl:col-span-8">
          <div className="mb-2 flex items-center justify-between px-2 pt-1">
            <span className="text-xs font-bold text-slate-200">{currentMap.title}</span>
            <span className="text-[11px] text-slate-400">Click any node to inspect details</span>
          </div>

          <svg
            viewBox="0 0 1000 560"
            className="h-auto w-full select-none rounded-xl border border-slate-900 bg-[radial-gradient(circle_at_50%_45%,rgba(30,58,138,0.18),rgba(2,6,23,0.98))]"
          >
            <defs>
              <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <pattern id="gridDots" width="28" height="28" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#1e293b" />
              </pattern>
            </defs>

            <rect width="1000" height="560" fill="url(#gridDots)" />

            {/* Curved Mindmap Edges + Animated Data Packets */}
            {currentMap.edges.map((edge, idx) => {
              const fromNode = nodeById[edge.from];
              const toNode = nodeById[edge.to];
              if (!fromNode || !toNode) return null;
              const d = buildCurvePath(fromNode.x, fromNode.y, toNode.x, toNode.y);
              const isHighlighted =
                selectedNode.id === edge.from || selectedNode.id === edge.to;

              return (
                <g key={edge.id}>
                  <path
                    id={`path-${edge.id}`}
                    d={d}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth={isHighlighted ? 3 : 1.8}
                    strokeOpacity={isHighlighted ? 0.95 : 0.45}
                    strokeDasharray={isHighlighted ? "none" : "6 4"}
                  />

                  {/* Animated Glowing Packet Flowing Along Path */}
                  {playing && (
                    <>
                      <circle r={isHighlighted ? 5.5 : 4} fill={edge.color} filter="url(#glow)">
                        <animateMotion
                          dur={`${durationSec + (idx % 3) * 0.35}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                      <circle r={2.5} fill="#ffffff" opacity="0.9">
                        <animateMotion
                          dur={`${durationSec + (idx % 3) * 0.35}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                    </>
                  )}

                  {edge.label && (
                    <text
                      x={(fromNode.x + toNode.x) / 2}
                      y={(fromNode.y + toNode.y) / 2 - 8}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Interactive Mindmap Nodes */}
            {currentMap.nodes.map((node) => {
              const isSelected = selectedNode.id === node.id;
              const w = node.isHub ? 172 : 156;
              const h = node.isHub ? 68 : 56;
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedId(node.id)}
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <rect
                      x={-w / 2 - 5}
                      y={-h / 2 - 5}
                      width={w + 10}
                      height={h + 10}
                      rx={17}
                      fill="none"
                      stroke={node.color}
                      strokeWidth="2"
                      strokeOpacity="0.85"
                      filter="url(#glow)"
                    >
                      {playing && (
                        <animate
                          attributeName="stroke-opacity"
                          values="0.95;0.35;0.95"
                          dur="1.8s"
                          repeatCount="indefinite"
                        />
                      )}
                    </rect>
                  )}

                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={13}
                    fill={node.bg}
                    stroke={node.color}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />

                  <text
                    y={-4}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={node.isHub ? "13.5" : "12"}
                    fontWeight="700"
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    y={14}
                    textAnchor="middle"
                    fill={node.color}
                    fontSize="10"
                    fontWeight="500"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.sublabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Deep-Dive Inspector */}
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 xl:col-span-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
            <Sparkles className="h-4 w-4" />
            Node Architecture Inspector
          </div>

          <div
            className="rounded-xl border p-4"
            style={{
              borderColor: `${selectedNode.color}55`,
              backgroundColor: `${selectedNode.bg}66`,
            }}
          >
            <div className="text-base font-extrabold text-white">{selectedNode.label}</div>
            <div
              className="mt-0.5 font-mono text-xs font-semibold"
              style={{ color: selectedNode.color }}
            >
              {selectedNode.service}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-400">How It Works &amp; Connects</div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{selectedNode.summary}</p>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-400">Key Config / SQL / SDK Pattern</div>
            <pre className="mt-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {selectedNode.snippet}
            </pre>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Real-World Production Impact
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">{selectedNode.impact}</p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Jump to Component
            </div>
            <div className="flex flex-wrap gap-1.5">
              {currentMap.nodes.map((n) => (
                <button
                  key={n.id}
                  onClick={() => setSelectedId(n.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    n.id === selectedNode.id
                      ? "border-blue-500 bg-blue-600/20 text-white"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
