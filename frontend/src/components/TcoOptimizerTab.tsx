import React, { useEffect, useState } from "react";
import { CheckCircle2, DollarSign, HardDrive, TrendingDown } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import type { TCOResponse } from "../types";

export const TcoOptimizerTab: React.FC = () => {
  const [vectorsM, setVectorsM] = useState(5);
  const [dimensions, setDimensions] = useState<768 | 1536 | 3072>(1536);
  const [targetQps, setTargetQps] = useState(150);
  const [ha, setHa] = useState(true);
  const [tco, setTco] = useState<TCOResponse | null>(null);

  useEffect(() => {
    let active = true;
    api
      .calculateTCO({
        num_vectors_millions: vectorsM,
        dimensions,
        target_qps: targetQps,
        high_availability: ha,
      })
      .then((res) => {
        if (active) setTco(res);
      });
    return () => {
      active = false;
    };
  }, [vectorsM, dimensions, targetQps, ha]);

  const costChartData =
    tco?.architectures.map((a) => ({
      name:
        a.id === "alloydb_scann_sq8"
          ? "AlloyDB + ScaNN (SQ8)"
          : a.id === "postgres_hnsw"
            ? "Postgres + HNSW"
            : "Postgres + Vector DB + CDC",
      "DB Compute": a.breakdown.database_compute_usd,
      Storage: a.breakdown.storage_usd,
      "Dedicated Vector DB": a.breakdown.vector_db_usd,
      "CDC Sync ETL": a.breakdown.cdc_sync_pipeline_usd,
    })) ?? [];

  return (
    <div className="space-y-6">
      {/* Interactive Workload Sliders */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
          <DollarSign className="h-4 w-4 text-emerald-400" />
          Interactive Enterprise Vector Search FinOps &amp; TCO Calculator
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold text-slate-200">
              Dataset Size: <span className="font-mono text-emerald-300">{vectorsM}M vectors</span>
            </span>
            <input
              type="range"
              min={1}
              max={50}
              step={1}
              value={vectorsM}
              onChange={(e) => setVectorsM(Number(e.target.value))}
              className="accent-emerald-500"
            />
          </label>

          <div className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold text-slate-200">Embedding Dimensions</span>
            <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-1">
              {([768, 1536, 3072] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDimensions(d)}
                  className={`flex-1 rounded-lg py-1 font-mono text-xs font-semibold transition ${
                    dimensions === d ? "bg-blue-600 text-white" : "text-slate-400"
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold text-slate-200">
              Sustained Throughput: <span className="font-mono text-blue-300">{targetQps} QPS</span>
            </span>
            <input
              type="range"
              min={50}
              max={1500}
              step={50}
              value={targetQps}
              onChange={(e) => setTargetQps(Number(e.target.value))}
              className="accent-blue-500"
            />
          </label>

          <div className="flex flex-col justify-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-200">Production Resilience</span>
            <button
              onClick={() => setHa(!ha)}
              className={`rounded-xl border px-3 py-2 font-semibold transition ${
                ha
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 bg-slate-950 text-slate-400"
              }`}
            >
              High Availability (Multi-Zone): {ha ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </div>

      {tco && (
        <>
          {/* Savings Highlight Row */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/25 p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-300">
                <span>Annual Savings vs Dual-DB Stack</span>
                <TrendingDown className="h-4 w-4" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-white">
                ${tco.summary.annual_savings_vs_dual_usd.toLocaleString()}/yr
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {tco.summary.savings_vs_dual_pct}% lower TCO by eliminating separate Vector DB + CDC ETL
              </p>
            </div>

            <div className="rounded-2xl border border-blue-500/40 bg-blue-950/25 p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-300">
                <span>ScaNN SQ8 Index RAM Footprint</span>
                <HardDrive className="h-4 w-4" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-white">
                {tco.memory_footprint_gb.alloydb_scann_sq8_gb} GB
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {tco.memory_footprint_gb.sq8_memory_reduction_x}x smaller than pgvector HNSW (
                {tco.memory_footprint_gb.pgvector_hnsw_gb} GB)
              </p>
            </div>

            <div className="rounded-2xl border border-teal-500/40 bg-teal-950/25 p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-teal-300">
                <span>Monthly Savings vs Postgres HNSW</span>
                <DollarSign className="h-4 w-4" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-white">
                ${tco.summary.monthly_savings_vs_hnsw_usd.toLocaleString()}/mo
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {tco.summary.savings_vs_hnsw_pct}% compute/RAM savings from SQ8 compression
              </p>
            </div>
          </div>

          {/* Cost Breakdown Stacked Bar Chart */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="mb-1 text-sm font-bold text-white">
              Estimated Monthly Infrastructure Cost Breakdown (USD/month)
            </h3>
            <p className="mb-4 text-xs text-slate-400">
              Compares single-database AlloyDB ScaNN (SQ8) against oversized HNSW RAM tiers and dual-database CDC architectures.
            </p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costChartData} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    formatter={(val: number) => `$${val.toLocaleString()}/mo`}
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="DB Compute" stackId="a" fill="#3b82f6" />
                  <Bar dataKey="Storage" stackId="a" fill="#14b8a6" />
                  <Bar dataKey="Dedicated Vector DB" stackId="a" fill="#f59e0b" />
                  <Bar dataKey="CDC Sync ETL" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Architecture Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {tco.architectures.map((arch) => (
              <div
                key={arch.id}
                className={`rounded-2xl border p-5 ${
                  arch.recommended
                    ? "border-emerald-500/60 bg-emerald-950/20"
                    : "border-slate-800 bg-slate-900/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-white">{arch.name}</h4>
                  {arch.recommended && (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      RECOMMENDED
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-white">
                    ${arch.monthly_cost_usd.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-400">/month</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">
                  {arch.vcpus_provisioned} vCPU • {arch.index_ram_gb} GB vector RAM
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-300">
                  {arch.advantages.map((adv) => (
                    <li key={adv} className="flex items-start gap-2">
                      <CheckCircle2
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          arch.recommended ? "text-emerald-400" : "text-slate-500"
                        }`}
                      />
                      <span>{adv}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
