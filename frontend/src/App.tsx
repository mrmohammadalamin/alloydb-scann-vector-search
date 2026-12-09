import React, { useEffect, useState } from "react";
import { BarChart3, Bot, Database, DollarSign, GitBranch, Layers } from "lucide-react";
import { api } from "./api";
import { AnimatedMindmapTab } from "./components/AnimatedMindmapTab";
import { ArchitectureTab } from "./components/ArchitectureTab";
import { BenchmarkStudioTab } from "./components/BenchmarkStudioTab";
import { GeminiDataAgentTab } from "./components/GeminiDataAgentTab";
import { TcoOptimizerTab } from "./components/TcoOptimizerTab";
import type { HealthResponse, TenantProfile } from "./types";

type TabId = "agent" | "benchmark" | "mindmap" | "tco" | "architecture";

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("agent");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [tenants, setTenants] = useState<TenantProfile[]>([]);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
    api
      .getTenants()
      .then((res) => setTenants(res.tenants))
      .catch(() => {});
  }, []);

  const isLive = health?.database.connected ?? false;

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "agent", label: "Gemini Data Agent", icon: Bot },
    { id: "benchmark", label: "ScaNN vs HNSW Lab", icon: BarChart3 },
    { id: "mindmap", label: "Animated Mindmap", icon: GitBranch },
    { id: "tco", label: "FinOps & TCO", icon: DollarSign },
    { id: "architecture", label: "Architecture & Code", icon: Layers },
  ];

  return (
    <div className="min-h-screen">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 shadow-lg shadow-blue-950/60">
              <Database className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white">AlloyPulse AI</h1>
                <span className="rounded-full border border-blue-500/40 bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                  Google Cloud AlloyDB + ScaNN
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Real-World Vector Search: Hands-On Performance &amp; Multi-Tenant Gemini Data Agent
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                isLive
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isLive ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                }`}
              />
              {isLive
                ? `LIVE: ${health?.mode.toUpperCase()}`
                : "PREVIEW MODE (Connect AlloyDB for Live SQL)"}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-slate-800 text-white shadow-inner"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-emerald-400" : "text-slate-500"}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "agent" && <GeminiDataAgentTab tenants={tenants} />}
        {activeTab === "benchmark" && <BenchmarkStudioTab />}
        {activeTab === "mindmap" && <AnimatedMindmapTab />}
        {activeTab === "tco" && <TcoOptimizerTab />}
        {activeTab === "architecture" && <ArchitectureTab />}
      </main>
    </div>
  );
}
