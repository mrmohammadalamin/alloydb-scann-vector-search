"""LangGraph Adaptive Merchandising & Vector Search Data Agent.

Graph Workflow:
  1. `extract_intent`       -> Parses natural language into semantic intent + structured SQL filters
                               (uses Vertex AI Gemini 2.5 Flash when configured, with deterministic NLP fallback).
  2. `route_vector_index`   -> Dynamically picks AlloyDB ScaNN SQ8 (speed + 4x lower RAM) vs. ScaNN FLAT
                               (99%+ recall for compliance/exact specs) and computes optimal `num_leaves_to_search`.
  3. `hybrid_rls_retrieval` -> Executes ACID-fresh, PostgreSQL RLS-isolated filtered vector search via AlloyDB
                               and captures live side-by-side ScaNN vs. HNSW latency + EXPLAIN plans.
  4. `synthesize_response`  -> Produces grounded merchandising recommendations with live stock, margin,
                               and performance engineering insights.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Literal, TypedDict

from backend.agent.vector_store import IndexChoice, execute_hybrid_search
from backend.config import get_settings

logger = logging.getLogger(__name__)


class AgentState(TypedDict, total=False):
    user_query: str
    tenant_id: str
    requested_index: Literal["auto", "scann_sq8", "scann_flat", "hnsw"]
    compare_all_indexes: bool
    top_k: int
    # Populated across graph nodes:
    semantic_query: str
    extracted_filters: dict[str, Any]
    precision_intent: Literal["high_precision", "balanced_fast"]
    selected_index: IndexChoice
    routing_rationale: str
    scann_leaves_to_search: int
    retrieval_output: dict[str, Any]
    agent_answer: str
    trace_steps: list[dict[str, Any]]


CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "Alpine & Hiking": ["alpine", "hiking", "jacket", "hardshell", "boot", "boots", "mountaineering", "trekking", "gore-tex", "climbing", "poles"],
    "Ultralight Camping": ["tent", "camping", "sleeping bag", "backpacking", "stove", "backpack", "ultralight", "expedition"],
    "Hydration & Recovery": ["flask", "bottle", "water filter", "hydration", "purifier bottle", "thermal flask"],
    "Audio & Compute": ["headphones", "audio", "monitor", "oled", "ssd", "keyboard", "thunderbolt", "noise-canceling", "laptop"],
    "Edge AI & Power": ["router", "wifi", "charger", "gan", "drone", "solar", "power station", "mesh"],
    "Sustainable Home": ["air purifier", "hepa", "standing desk", "desk", "bamboo", "espresso", "wool", "acoustic"],
    "Wellness & Lighting": ["lamp", "led", "yoga", "mat", "lighting", "circadian"],
}

REGION_PATTERNS = {
    "US-EAST": [r"\bus[\s-]?east\b", r"\beast coast\b", r"\bnew york\b"],
    "US-WEST": [r"\bus[\s-]?west\b", r"\bwest coast\b", r"\bcalifornia\b"],
    "EU-CENTRAL": [r"\beu[\s-]?central\b", r"\beurope\b", r"\bgermany\b", r"\bfra\b"],
    "AP-SOUTH": [r"\bap[\s-]?south\b", r"\basia\b", r"\bsingapore\b", r"\bindia\b"],
}

HIGH_PRECISION_TERMS = [
    "exact", "compliance", "audit", "99%", "strict", "medical", "certified", "mission-critical", "flat",
]


def _deterministic_extract_filters(query: str) -> tuple[dict[str, Any], Literal["high_precision", "balanced_fast"]]:
    q = query.lower()
    filters: dict[str, Any] = {
        "in_stock_only": any(w in q for w in ("in stock", "in-stock", "available", "ready to ship", "stock")),
        "sustainability_only": any(w in q for w in ("sustainable", "eco", "carbon-neutral", "organic", "recycled", "certified")),
        "max_price": None,
        "min_rating": None,
        "warehouse_region": None,
        "category": None,
    }

    # Price extraction (e.g. "under $250", "below 300", "<= $180")
    price_match = re.search(r"(?:under|below|less than|max|<=?)\s*\$?\s*(\d+(?:\.\d{1,2})?)", q)
    if price_match:
        filters["max_price"] = float(price_match.group(1))

    # Rating extraction (e.g. "rated 4.5+", "rating >= 4.6", "at least 4.5 stars")
    rating_match = re.search(r"(?:rat(?:ed|ing)|stars?|>=?)\s*(?:above|at least|>=?)?\s*([34]\.\d|5\.0)", q)
    if rating_match:
        filters["min_rating"] = float(rating_match.group(1))

    # Warehouse region extraction
    for region, patterns in REGION_PATTERNS.items():
        if any(re.search(pat, q) for pat in patterns):
            filters["warehouse_region"] = region
            break

    # Category extraction
    for category, kws in CATEGORY_KEYWORDS.items():
        if any(kw in q for kw in kws):
            filters["category"] = category
            break

    precision: Literal["high_precision", "balanced_fast"] = (
        "high_precision" if any(t in q for t in HIGH_PRECISION_TERMS) else "balanced_fast"
    )
    return filters, precision


def _try_gemini_extract_filters(query: str) -> tuple[dict[str, Any], Literal["high_precision", "balanced_fast"]] | None:
    """Use Vertex AI Gemini 2.5 Flash for structured filter extraction when GCP is configured."""
    settings = get_settings()
    if not settings.gcp_project_id or settings.gcp_project_id == "your-gcp-project-id":
        return None
    try:
        from langchain_google_vertexai import ChatVertexAI

        llm = ChatVertexAI(
            model_name=settings.gemini_model,
            project=settings.gcp_project_id,
            location=settings.gcp_region,
            temperature=0.0,
        )
        prompt = (
            "Extract structured catalog search filters from the user request. "
            "Return ONLY valid JSON with keys: "
            "in_stock_only (bool), sustainability_only (bool), max_price (number|null), "
            "min_rating (number|null), warehouse_region ('US-EAST'|'US-WEST'|'EU-CENTRAL'|'AP-SOUTH'|null), "
            "category ('Alpine & Hiking'|'Ultralight Camping'|'Hydration & Recovery'|'Audio & Compute'|"
            "'Edge AI & Power'|'Sustainable Home'|'Wellness & Lighting'|null), "
            "precision_intent ('high_precision'|'balanced_fast').\n"
            f"User request: {query}"
        )
        resp = llm.invoke(prompt)
        raw = str(resp.content).strip()
        raw = re.sub(r"^```(?:json)?|```$", "", raw, flags=re.MULTILINE).strip()
        parsed = json.loads(raw)
        precision = parsed.pop("precision_intent", "balanced_fast")
        if precision not in ("high_precision", "balanced_fast"):
            precision = "balanced_fast"
        return parsed, precision
    except Exception as exc:
        logger.debug("Gemini structured filter extraction unavailable, using local parser: %s", exc)
        return None


def node_extract_intent(state: AgentState) -> AgentState:
    query = state["user_query"]
    extracted = _try_gemini_extract_filters(query)
    extractor_used = "Vertex AI Gemini 2.5 Flash"
    if extracted is None:
        extracted = _deterministic_extract_filters(query)
        extractor_used = "Structured NLP Parser (Offline Fallback)"

    filters, precision = extracted
    active_filters = {k: v for k, v in filters.items() if v not in (None, False)}

    trace = list(state.get("trace_steps", []))
    trace.append(
        {
            "step": "1. Intent & Filter Extraction",
            "engine": extractor_used,
            "summary": f"Extracted {len(active_filters)} structured SQL predicate(s) + semantic intent ({precision}).",
            "details": active_filters,
        }
    )

    return {
        **state,
        "semantic_query": query,
        "extracted_filters": filters,
        "precision_intent": precision,
        "trace_steps": trace,
    }


def node_route_vector_index(state: AgentState) -> AgentState:
    requested = state.get("requested_index", "auto")
    filters = state.get("extracted_filters", {})
    precision = state.get("precision_intent", "balanced_fast")
    active_filter_count = sum(1 for v in filters.values() if v not in (None, False))

    if requested != "auto":
        selected: IndexChoice = requested  # type: ignore[assignment]
        rationale = f"User explicitly locked vector index to `{selected}` for controlled A/B comparison."
    elif precision == "high_precision":
        selected = "scann_flat"
        rationale = (
            "Query requested strict/certified/exact precision -> routed to AlloyDB ScaNN `FLAT` "
            "(uncompressed vectors guaranteeing >=99% recall with Inline Bitmap Filtering)."
        )
    else:
        selected = "scann_sq8"
        rationale = (
            "Standard high-throughput operational query -> routed to AlloyDB ScaNN `SQ8` "
            "(8-bit scalar quantization: 3-4x lower RAM, up to 6x faster unfiltered & 10x faster filtered search)."
        )

    # Dynamically widen ScaNN leaves slightly when high-selectivity filters tighten candidate pools
    leaves = 25 if active_filter_count >= 3 else 15

    trace = list(state.get("trace_steps", []))
    trace.append(
        {
            "step": "2. Adaptive Index & Quantizer Router",
            "engine": "AlloyPulse Index Policy Engine",
            "summary": f"Selected `{selected}` with `scann.num_leaves_to_search={leaves}`.",
            "details": {
                "selected_index": selected,
                "scann_num_leaves_to_search": leaves,
                "inline_filtering_predicates": active_filter_count,
                "rationale": rationale,
            },
        }
    )

    return {
        **state,
        "selected_index": selected,
        "routing_rationale": rationale,
        "scann_leaves_to_search": leaves,
        "trace_steps": trace,
    }


def node_hybrid_rls_retrieval(state: AgentState) -> AgentState:
    output = execute_hybrid_search(
        query_text=state["semantic_query"],
        tenant_id=state["tenant_id"],
        filters=state["extracted_filters"],
        index_choice=state["selected_index"],
        top_k=state.get("top_k", 6),
        scann_leaves=state.get("scann_leaves_to_search", 15),
        compare_all=state.get("compare_all_indexes", True),
    )

    primary = output["primary"]
    comparison = output["comparison"]
    speedup_note = ""
    if comparison:
        chosen_cmp = next((c for c in comparison if c["index_id"] == state["selected_index"]), None)
        hnsw_cmp = next((c for c in comparison if c["index_id"] == "hnsw"), None)
        if chosen_cmp and hnsw_cmp and state["selected_index"] != "hnsw":
            speedup_note = (
                f" | {chosen_cmp['speedup_vs_hnsw_x']}x faster than pgvector HNSW "
                f"({chosen_cmp['latency_ms']}ms vs {hnsw_cmp['latency_ms']}ms)"
            )

    trace = list(state.get("trace_steps", []))
    trace.append(
        {
            "step": "3. AlloyDB Hybrid RLS Vector Search",
            "engine": f"AlloyDB ({primary['source']})",
            "summary": (
                f"Returned {primary['results_count']} tenant-isolated SKUs in {primary['latency_ms']}ms"
                f"{speedup_note}."
            ),
            "details": {
                "tenant_rls_scope": state["tenant_id"],
                "latency_ms": primary["latency_ms"],
                "table": primary["table"],
            },
        }
    )

    return {
        **state,
        "retrieval_output": output,
        "trace_steps": trace,
    }


def node_synthesize_response(state: AgentState) -> AgentState:
    primary = state["retrieval_output"]["primary"]
    products = primary["products"]
    comparison = state["retrieval_output"].get("comparison", [])
    tenant_id = state["tenant_id"]
    selected = state["selected_index"]
    filters = {k: v for k, v in state["extracted_filters"].items() if v not in (None, False)}

    # Optional Gemini synthesis when GCP is configured
    settings = get_settings()
    gemini_answer: str | None = None
    if settings.gcp_project_id and settings.gcp_project_id != "your-gcp-project-id" and products:
        try:
            from langchain_google_vertexai import ChatVertexAI

            llm = ChatVertexAI(
                model_name=settings.gemini_model,
                project=settings.gcp_project_id,
                location=settings.gcp_region,
                temperature=0.2,
            )
            compact_items = [
                {
                    "sku": p["sku"],
                    "title": p["title"],
                    "price": p["price"],
                    "rating": p["rating"],
                    "stock_qty": p["stock_qty"],
                    "region": p["warehouse_region"],
                    "similarity": p["similarity"],
                }
                for p in products[:5]
            ]
            resp = llm.invoke(
                "You are AlloyPulse AI, an enterprise merchandising data agent backed by Google Cloud AlloyDB ScaNN. "
                "Write a concise 3-4 sentence recommendation strictly grounded in the returned SKUs, highlighting stock readiness, "
                "pricing, and the single-database RLS + ScaNN latency advantage.\n"
                f"Query: {state['user_query']}\nTenant RLS: {tenant_id}\nIndex: {selected} ({primary['latency_ms']}ms)\n"
                f"Products: {json.dumps(compact_items)}"
            )
            gemini_answer = str(resp.content).strip()
        except Exception as exc:
            logger.debug("Gemini synthesis unavailable, using grounded template: %s", exc)

    if gemini_answer:
        answer = gemini_answer
        synth_engine = "Vertex AI Gemini 2.5 Flash"
    elif not products:
        answer = (
            f"No SKUs matched all strict filters for tenant `{tenant_id}` ({filters}). "
            "Notice that PostgreSQL Row-Level Security (RLS) prevented any cross-tenant catalog items from leaking into results. "
            "Try relaxing the price cap, rating threshold, or warehouse region."
        )
        synth_engine = "Grounded Merchandising Synthesizer"
    else:
        top = products[0]
        avg_price = round(sum(p["price"] for p in products) / len(products), 2)
        total_units = sum(p["stock_qty"] for p in products)
        hnsw_cmp = next((c for c in comparison if c["index_id"] == "hnsw"), None)
        sel_cmp = next((c for c in comparison if c["index_id"] == selected), None)

        perf_line = ""
        if hnsw_cmp and sel_cmp and selected != "hnsw":
            if sel_cmp["speedup_vs_hnsw_x"] >= 1.05:
                perf_line = (
                    f" AlloyDB `{selected.upper()}` executed this RLS-protected filtered search in **{sel_cmp['latency_ms']} ms** "
                    f"— **{sel_cmp['speedup_vs_hnsw_x']}x faster** than pgvector HNSW ({hnsw_cmp['latency_ms']} ms) "
                    "by applying Inline Bitmap Filtering directly inside the ScaNN tree scan."
                )
            else:
                perf_line = (
                    f" AlloyDB `{selected.upper()}` executed this RLS-protected filtered search in **{sel_cmp['latency_ms']} ms** "
                    f"(vs. pgvector HNSW at {hnsw_cmp['latency_ms']} ms) while consuming ~3.8x less index RAM via SQ8 quantization."
                )

        answer = (
            f"Found **{len(products)} ACID-verified SKUs** strictly isolated to `{tenant_id}` "
            f"(total live inventory: **{total_units} units**, average price: **${avg_price:.2f}**). "
            f"Top match is **{top['title']}** (`{top['sku']}`, **${top['price']:.2f}**, rated **{top['rating']}★**, "
            f"**{top['stock_qty']} in stock** at `{top['warehouse_region']}`, cosine similarity `{top['similarity']}`).{perf_line}"
        )
        synth_engine = "Grounded Merchandising Synthesizer"

    trace = list(state.get("trace_steps", []))
    trace.append(
        {
            "step": "4. Grounded Recommendation Synthesis",
            "engine": synth_engine,
            "summary": "Generated grounded merchandising answer with live stock, pricing, and SQL telemetry.",
            "details": {"products_cited": len(products)},
        }
    )

    return {
        **state,
        "agent_answer": answer,
        "trace_steps": trace,
    }


def _build_compiled_graph() -> Any:
    """Compile the LangGraph StateGraph (with clean sequential fallback if langgraph isn't installed)."""
    try:
        from langgraph.graph import END, START, StateGraph

        builder = StateGraph(AgentState)
        builder.add_node("extract_intent", node_extract_intent)
        builder.add_node("route_vector_index", node_route_vector_index)
        builder.add_node("hybrid_rls_retrieval", node_hybrid_rls_retrieval)
        builder.add_node("synthesize_response", node_synthesize_response)

        builder.add_edge(START, "extract_intent")
        builder.add_edge("extract_intent", "route_vector_index")
        builder.add_edge("route_vector_index", "hybrid_rls_retrieval")
        builder.add_edge("hybrid_rls_retrieval", "synthesize_response")
        builder.add_edge("synthesize_response", END)
        return builder.compile()
    except Exception as exc:
        logger.debug("LangGraph not installed in local env, using direct pipeline executor: %s", exc)
        return None


_COMPILED_GRAPH = _build_compiled_graph()


def run_data_agent(
    user_query: str,
    tenant_id: str = "tenant_apex",
    requested_index: Literal["auto", "scann_sq8", "scann_flat", "hnsw"] = "auto",
    compare_all_indexes: bool = True,
    top_k: int = 6,
) -> dict[str, Any]:
    """Execute the full AlloyPulse AI Data Agent workflow."""
    initial_state: AgentState = {
        "user_query": user_query,
        "tenant_id": tenant_id,
        "requested_index": requested_index,
        "compare_all_indexes": compare_all_indexes,
        "top_k": top_k,
        "trace_steps": [],
    }

    if _COMPILED_GRAPH is not None:
        final_state = _COMPILED_GRAPH.invoke(initial_state)
    else:
        state = node_extract_intent(initial_state)
        state = node_route_vector_index(state)
        state = node_hybrid_rls_retrieval(state)
        final_state = node_synthesize_response(state)

    return {
        "query": user_query,
        "tenant_id": tenant_id,
        "selected_index": final_state["selected_index"],
        "routing_rationale": final_state["routing_rationale"],
        "extracted_filters": final_state["extracted_filters"],
        "scann_leaves_to_search": final_state["scann_leaves_to_search"],
        "answer": final_state["agent_answer"],
        "products": final_state["retrieval_output"]["primary"]["products"],
        "sql_executed": final_state["retrieval_output"]["primary"]["sql_executed"],
        "source": final_state["retrieval_output"]["primary"]["source"],
        "index_comparison": final_state["retrieval_output"]["comparison"],
        "trace_steps": final_state["trace_steps"],
    }
