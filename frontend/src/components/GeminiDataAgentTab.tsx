import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Leaf,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { api } from "../api";
import type { AgentQueryResponse, TenantProfile } from "../types";

interface Props {
  tenants: TenantProfile[];
}

export const GeminiDataAgentTab: React.FC<Props> = ({ tenants }) => {
  const [tenantId, setTenantId] = useState<string>("tenant_apex");
  const [indexChoice, setIndexChoice] = useState<"auto" | "scann_sq8" | "scann_flat" | "hnsw">("auto");
  const [query, setQuery] = useState<string>(
    "Waterproof alpine hardshell jacket under $350 in stock in US-EAST rated 4.5+"
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AgentQueryResponse | null>(null);
  const [activeExplainIdx, setActiveExplainIdx] = useState<"scann_sq8" | "scann_flat" | "hnsw">("scann_sq8");
  const [error, setError] = useState<string | null>(null);

  const activeTenant = tenants.find((t) => t.tenant_id === tenantId) ?? tenants[0];

  const runSearch = async (overrideQuery?: string, overrideTenant?: string, overrideIdx?: typeof indexChoice) => {
    const q = overrideQuery ?? query;
    const t = overrideTenant ?? tenantId;
    const idx = overrideIdx ?? indexChoice;
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await api.queryAgent({
        query: q,
        tenant_id: t,
        index_choice: idx,
        compare_all_indexes: true,
        top_k: 6,
      });
      setResult(resp);
      setActiveExplainIdx(resp.selected_index);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to execute Gemini Data Agent query");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTenantSwitch = (newTenantId: string) => {
    setTenantId(newTenantId);
    const t = tenants.find((item) => item.tenant_id === newTenantId);
    if (t && t.sample_queries.length > 0) {
      setQuery(t.sample_queries[0]);
      runSearch(t.sample_queries[0], newTenantId, indexChoice);
    }
  };

  const maxLatency = result
    ? Math.max(...result.index_comparison.map((c) => c.latency_ms), 1)
    : 1;

  const activeExplain = result?.index_comparison.find((c) => c.index_id === activeExplainIdx);

  return (
    <div className="space-y-6">
      {/* Control Strip: Tenant RLS Switcher + Vector Index Selector */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 backdrop-blur">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              PostgreSQL Row-Level Security (RLS) Tenant Context
            </div>
            <div className="flex flex-wrap gap-2">
              {tenants.map((t) => {
                const selected = t.tenant_id === tenantId;
                return (
                  <button
                    key={t.tenant_id}
                    onClick={() => handleTenantSwitch(t.tenant_id)}
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition ${
                      selected
                        ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-200 shadow-sm shadow-emerald-950"
                        : "border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <Lock className={`h-3.5 w-3.5 ${selected ? "text-emerald-400" : "text-slate-500"}`} />
                    <div>
                      <div className="font-semibold">{t.company_name}</div>
                      <div className="text-[10px] text-slate-400">
                        {t.tenant_id} • {t.default_region}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              <Cpu className="h-4 w-4" />
              AlloyDB Vector Index Router
            </div>
            <div className="inline-flex rounded-xl border border-slate-700/80 bg-slate-950/80 p-1">
              {(
                [
                  { id: "auto", label: "Auto Router" },
                  { id: "scann_sq8", label: "ScaNN SQ8" },
                  { id: "scann_flat", label: "ScaNN FLAT" },
                  { id: "hnsw", label: "pgvector HNSW" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setIndexChoice(opt.id);
                    runSearch(query, tenantId, opt.id);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    indexChoice === opt.id
                      ? "bg-blue-600 text-white shadow"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Natural Language Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask the Gemini Data Agent (e.g., waterproof hiking jacket under $300 in stock in US-EAST rated 4.5+)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 transition hover:brightness-110 disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" />
            {loading ? "Running Data Agent..." : "Run Gemini Data Agent"}
          </button>
        </form>

        {/* Sample Prompt Chips */}
        {activeTenant && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400">Try prompt:</span>
            {activeTenant.sample_queries.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setQuery(sample);
                  runSearch(sample, tenantId, indexChoice);
                }}
                className="rounded-full border border-slate-700/80 bg-slate-950/70 px-3 py-1 text-xs text-slate-300 transition hover:border-blue-500/60 hover:text-blue-200"
              >
                {sample}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left 7 Cols: Grounded Answer + Side-by-Side Latency + Matched SKUs */}
          <div className="space-y-6 xl:col-span-7">
            {/* Grounded Agent Answer */}
            <div className="rounded-2xl border border-blue-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/30 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-blue-400" />
                  Gemini Data Agent Grounded Response
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    RLS: {result.tenant_id}
                  </span>
                  <span className="rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
                    Routed: {result.selected_index.toUpperCase()}
                  </span>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-slate-200">
                {result.answer.replace(/\*\*/g, "")}
              </p>
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400">
                <span className="font-semibold text-slate-200">Adaptive Router Decision: </span>
                {result.routing_rationale}
              </div>
            </div>

            {/* Live Side-by-Side Latency Comparison */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Zap className="h-4 w-4 text-amber-400" />
                  Side-by-Side Filtered Vector Latency (Same Query &amp; RLS Scope)
                </div>
                <span className="text-xs text-slate-400">Lower latency is better</span>
              </div>
              <div className="space-y-3">
                {result.index_comparison.map((entry) => {
                  const pct = Math.max(8, Math.round((entry.latency_ms / maxLatency) * 100));
                  const isScannSq8 = entry.index_id === "scann_sq8";
                  const isScannFlat = entry.index_id === "scann_flat";
                  return (
                    <div key={entry.index_id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 font-semibold text-slate-200">
                          <span>{entry.label}</span>
                          {entry.index_id === result.selected_index && (
                            <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-300">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="font-bold text-white">{entry.latency_ms} ms</span>
                          {entry.index_id !== "hnsw" && entry.speedup_vs_hnsw_x >= 1.05 && (
                            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                              {entry.speedup_vs_hnsw_x}x faster
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isScannSq8
                              ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                              : isScannFlat
                                ? "bg-gradient-to-r from-blue-500 to-cyan-400"
                                : "bg-gradient-to-r from-rose-600 to-amber-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Matched ACID-Verified Products */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Database className="h-4 w-4 text-emerald-400" />
                  ACID-Verified Catalog Matches ({result.products.length})
                </div>
                <span className="text-xs text-slate-400">
                  Zero stale vector sync • Live PostgreSQL stock &amp; pricing
                </span>
              </div>

              {result.products.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-center text-sm text-slate-400">
                  No SKUs matched every strict filter under tenant RLS scope{" "}
                  <code className="text-emerald-300">{result.tenant_id}</code>.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {result.products.map((p) => (
                    <div
                      key={p.sku}
                      className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 transition hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[11px] text-blue-400">{p.sku}</span>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                          sim {(p.similarity * 100).toFixed(1)}%
                        </span>
                      </div>
                      <h4 className="mt-1 text-sm font-bold text-white">{p.title}</h4>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.description}</p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 pt-2.5 text-xs">
                        <span className="font-bold text-white">${p.price.toFixed(2)}</span>
                        <span className="text-amber-300">★ {p.rating.toFixed(2)}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            p.in_stock
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {p.in_stock ? `${p.stock_qty} in stock` : "Out of stock"}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">{p.warehouse_region}</span>
                        {p.sustainability_certified && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-teal-300">
                            <Leaf className="h-3 w-3" /> Eco
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 5 Cols: 4-Step LangGraph Trace + EXPLAIN (ANALYZE, BUFFERS) + SQL */}
          <div className="space-y-6 xl:col-span-5">
            {/* LangGraph Execution Trace */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
                <Activity className="h-4 w-4 text-blue-400" />
                LangGraph Data Agent Execution Trace
              </div>
              <div className="space-y-3">
                {result.trace_steps.map((step) => (
                  <div
                    key={step.step}
                    className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        {step.step}
                      </div>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                        {step.engine}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">{step.summary}</p>
                    {Object.keys(step.details || {}).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {Object.entries(step.details).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-blue-300"
                          >
                            {k}={typeof v === "string" ? v.slice(0, 42) : JSON.stringify(v)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive EXPLAIN (ANALYZE, BUFFERS) Inspector */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Terminal className="h-4 w-4 text-emerald-400" />
                  EXPLAIN (ANALYZE, BUFFERS) Plan
                </div>
                <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
                  {(["scann_sq8", "scann_flat", "hnsw"] as const).map((id) => (
                    <button
                      key={id}
                      onClick={() => setActiveExplainIdx(id)}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        activeExplainIdx === id
                          ? "bg-emerald-600 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {id === "scann_sq8" ? "ScaNN SQ8" : id === "scann_flat" ? "ScaNN FLAT" : "HNSW"}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-emerald-300">
                {(activeExplain?.explain_plan || []).join("\n")}
              </pre>

              <div className="mt-4">
                <div className="mb-1.5 text-xs font-semibold text-slate-300">
                  Executed Single-Database RLS + Vector SQL
                </div>
                <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-blue-300">
                  {result.sql_executed}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
