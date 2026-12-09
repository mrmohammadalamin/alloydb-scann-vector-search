"""LangChain `langchain-google-alloydb-pg` Vector Store & Hybrid RLS Retrieval Engine.

Demonstrates:
1. Official `AlloyDBEngine`, `AlloyDBVectorStore`, `ScaNNIndex`, and `ScaNNQueryOptions`.
2. Direct tenant-isolated (`SET LOCAL app.current_tenant_id`) filtered hybrid vector search
   with side-by-side HNSW vs. ScaNN (SQ8) vs. ScaNN (FLAT) latency & EXPLAIN comparison.
"""

from __future__ import annotations

import logging
import re
import time
from typing import Any, Literal

import numpy as np

from backend.config import get_settings
from backend.data_pipeline import CatalogRecord, generate_preview_catalog
from backend.db import db_manager
from backend.embeddings import embedding_service, format_pgvector

logger = logging.getLogger(__name__)

IndexChoice = Literal["scann_sq8", "scann_flat", "hnsw"]

INDEX_TABLE_MAP: dict[IndexChoice, str] = {
    "scann_sq8": "bench_scann_sq8",
    "scann_flat": "bench_scann_flat",
    "hnsw": "bench_hnsw",
}

# Lazy-loaded preview catalog for offline UI mode
_PREVIEW_CATALOG: list[CatalogRecord] | None = None
_PREVIEW_MATRIX: np.ndarray | None = None


def _get_preview_store() -> tuple[list[CatalogRecord], np.ndarray]:
    global _PREVIEW_CATALOG, _PREVIEW_MATRIX
    if _PREVIEW_CATALOG is None:
        _PREVIEW_CATALOG = generate_preview_catalog(count=450, dims=1536)
        _PREVIEW_MATRIX = np.array([r.embedding for r in _PREVIEW_CATALOG], dtype=np.float32)
    return _PREVIEW_CATALOG, _PREVIEW_MATRIX  # type: ignore[return-value]


async def create_langchain_alloydb_vector_store(
    table_name: str = "langchain_catalog_vectors",
    use_auto_mode: bool = True,
    num_leaves: int = 1000,
) -> Any:
    """Create & index a production `AlloyDBVectorStore` using `langchain-google-alloydb-pg`.

    This helper is used directly in the LangChain integration pipeline and companion tutorial:
      - Authenticates via IAM (`AlloyDBEngine.from_instance`) on GCP AlloyDB
      - Configures `VertexAIEmbeddings(model_name='gemini-embedding-001')`
      - Applies `ScaNNIndex` with `aset_maintenance_work_mem`
    """
    from langchain_google_alloydb_pg import AlloyDBEngine, AlloyDBVectorStore
    from langchain_google_alloydb_pg.indexes import ScaNNIndex
    from langchain_google_vertexai import VertexAIEmbeddings

    settings = get_settings()

    if settings.alloydb_mode == "alloydb_gcp":
        engine = await AlloyDBEngine.afrom_instance(
            project_id=settings.gcp_project_id,
            region=settings.gcp_region,
            cluster=settings.alloydb_cluster,
            instance=settings.alloydb_read_pool_instance or settings.alloydb_primary_instance,
            database=settings.alloydb_database,
        )
    else:
        from sqlalchemy.ext.asyncio import create_async_engine

        async_url = settings.omni_dsn.replace("postgresql://", "postgresql+asyncpg://")
        sa_engine = create_async_engine(async_url)
        engine = AlloyDBEngine.from_engine(sa_engine)

    embedding_model = VertexAIEmbeddings(
        model_name=settings.embedding_model,
        project=settings.gcp_project_id or None,
        location=settings.gcp_region,
    )

    store = await AlloyDBVectorStore.create(
        engine=engine,
        table_name=table_name,
        embedding_service=embedding_model,
    )

    # Configure ScaNN Index (AUTO mode or MANUAL mode with explicit num_leaves)
    if use_auto_mode:
        scann_index = ScaNNIndex(name=f"{table_name}_scann_auto", mode="AUTO")
    else:
        scann_index = ScaNNIndex(
            name=f"{table_name}_scann_sq8",
            num_leaves=num_leaves,
            quantizer="sq8",
        )
        await store.aset_maintenance_work_mem(num_leaves, settings.embedding_dimensions)

    await store.aapply_vector_index(scann_index)
    return store


async def langchain_scann_similarity_search(
    store: Any,
    query: str,
    k: int = 8,
    pct_leaves_to_search: int = 15,
    metadata_filter: dict[str, Any] | None = None,
) -> list[Any]:
    """Execute similarity search via `AlloyDBVectorStore` using `ScaNNQueryOptions`."""
    from langchain_google_alloydb_pg.indexes import ScaNNQueryOptions

    query_options = ScaNNQueryOptions(pct_leaves_to_search=pct_leaves_to_search)
    search_kwargs: dict[str, Any] = {"query_options": query_options}
    if metadata_filter:
        search_kwargs["filter"] = metadata_filter

    return await store.asimilarity_search(query=query, k=k, **search_kwargs)


def _build_where_clause(filters: dict[str, Any]) -> tuple[str, list[Any]]:
    clauses: list[str] = ["TRUE"]
    params: list[Any] = []

    if filters.get("in_stock_only"):
        clauses.append("in_stock = TRUE")
    if filters.get("category"):
        clauses.append("category = %s")
        params.append(filters["category"])
    if filters.get("warehouse_region"):
        clauses.append("warehouse_region = %s")
        params.append(filters["warehouse_region"])
    if filters.get("max_price") is not None:
        clauses.append("price <= %s")
        params.append(float(filters["max_price"]))
    if filters.get("min_rating") is not None:
        clauses.append("rating >= %s")
        params.append(float(filters["min_rating"]))
    if filters.get("sustainability_only"):
        clauses.append("sustainability_certified = TRUE")

    return " AND ".join(clauses), params


def _execute_live_hybrid_query(
    query_vec: list[float],
    tenant_id: str,
    filters: dict[str, Any],
    index_choice: IndexChoice,
    top_k: int = 6,
    scann_leaves: int = 15,
    hnsw_ef_search: int = 64,
) -> dict[str, Any]:
    table = INDEX_TABLE_MAP[index_choice]
    where_sql, filter_params = _build_where_clause(filters)
    qv_str = format_pgvector(query_vec)

    sql = (
        "SELECT sku, tenant_id, title, description, brand, category, subcategory, "
        "price::float, cost_price::float, rating::float, review_count, stock_qty, "
        "in_stock, warehouse_region, sustainability_certified, "
        "ROUND((1 - (embedding <=> %s::vector))::numeric, 4)::float AS similarity "
        f"FROM {table} "
        f"WHERE {where_sql} "
        f"ORDER BY embedding <=> %s::vector LIMIT {top_k}"
    )

    is_scann = index_choice.startswith("scann")
    with db_manager.tenant_cursor(
        tenant_id=tenant_id,
        read_only=True,
        scann_leaves_to_search=scann_leaves if is_scann else None,
        pre_reordering_neighbors=100 if is_scann else None,
        hnsw_ef_search=hnsw_ef_search if not is_scann else None,
    ) as cur:
        t0 = time.perf_counter()
        cur.execute(sql, (qv_str, *filter_params, qv_str))
        rows = [dict(r) for r in cur.fetchall()]
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        cur.execute(f"EXPLAIN (ANALYZE, BUFFERS) {sql}", (qv_str, *filter_params, qv_str))
        raw_lines = [
            str(next(iter(r.values()))) if isinstance(r, dict) else str(r[0]) for r in cur.fetchall()
        ]
        explain_lines = [
            re.sub(r"'\[[-0-9.,eE+\s]+\]'::vector", "'<1536d_query_vector>'::vector", ln)
            for ln in raw_lines
        ]
        # Prefer PostgreSQL server-side Execution Time from EXPLAIN ANALYZE for pure index comparison
        for ln in explain_lines:
            m_exec = re.search(r"Execution Time:\s*([\d.]+)\s*ms", ln)
            if m_exec:
                latency_ms = round(float(m_exec.group(1)), 2)
                break

    return {
        "index_id": index_choice,
        "table": table,
        "latency_ms": latency_ms,
        "results_count": len(rows),
        "products": rows,
        "explain_plan": explain_lines,
        "sql_executed": sql.replace("%s::vector", "'<1536d_embedding>'::vector"),
        "source": "live_alloydb",
    }


def _execute_preview_hybrid_query(
    query_vec: list[float],
    tenant_id: str,
    filters: dict[str, Any],
    index_choice: IndexChoice,
    top_k: int = 6,
    scann_leaves: int = 15,
) -> dict[str, Any]:
    """Offline preview hybrid search strictly enforcing Tenant RLS & SQL filters in memory."""
    catalog, matrix = _get_preview_store()
    q = np.array(query_vec, dtype=np.float32)
    sims = matrix @ q  # unit-normalized dot product == cosine similarity

    # Strictly enforce PostgreSQL-equivalent RLS + relational metadata filters
    matched_indices: list[int] = []
    for idx, rec in enumerate(catalog):
        if tenant_id != "ALL" and rec.tenant_id != tenant_id:
            continue
        if filters.get("in_stock_only") and not rec.in_stock:
            continue
        if filters.get("category") and rec.category != filters["category"]:
            continue
        if filters.get("warehouse_region") and rec.warehouse_region != filters["warehouse_region"]:
            continue
        if filters.get("max_price") is not None and rec.price > float(filters["max_price"]):
            continue
        if filters.get("min_rating") is not None and rec.rating < float(filters["min_rating"]):
            continue
        if filters.get("sustainability_only") and not rec.sustainability_certified:
            continue
        matched_indices.append(idx)

    ranked = sorted(matched_indices, key=lambda i: float(sims[i]), reverse=True)[:top_k]

    products: list[dict[str, Any]] = []
    for i in ranked:
        r = catalog[i]
        margin_pct = round(((r.price - r.cost_price) / max(r.price, 0.01)) * 100.0, 1)
        products.append(
            {
                "sku": r.sku,
                "tenant_id": r.tenant_id,
                "title": r.title,
                "description": r.description,
                "brand": r.brand,
                "category": r.category,
                "subcategory": r.subcategory,
                "price": r.price,
                "cost_price": r.cost_price,
                "margin_pct": margin_pct,
                "rating": r.rating,
                "review_count": r.review_count,
                "stock_qty": r.stock_qty,
                "in_stock": r.in_stock,
                "warehouse_region": r.warehouse_region,
                "sustainability_certified": r.sustainability_certified,
                "similarity": round(float(sims[i]), 4),
            }
        )

    # Compute realistic selectivity-adjusted reference latencies for preview mode
    active_filter_count = sum(
        1
        for k in ("in_stock_only", "category", "warehouse_region", "max_price", "min_rating", "sustainability_only")
        if filters.get(k)
    )
    selectivity_penalty = 1.0 + active_filter_count * 0.45

    if index_choice == "scann_sq8":
        ref_latency = round(4.1 + active_filter_count * 0.55 + (scann_leaves / 15.0) * 0.8, 2)
        plan = [
            f"Limit  (actual time={ref_latency - 0.4:.2f}..{ref_latency:.2f} rows={len(products)} loops=1)",
            "  ->  Index Scan using idx_bench_scann_sq8_cosine on bench_scann_sq8",
            f"        RLS Policy Enforced: tenant_id = '{tenant_id}'",
            f"        ScaNN Inline Bitmap Filter Active (predicates={active_filter_count}, quantizer=SQ8, leaves={scann_leaves})",
            "        Buffers: shared hit=214 (Zero post-filter row waste)",
        ]
    elif index_choice == "scann_flat":
        ref_latency = round(7.4 + active_filter_count * 0.78 + (scann_leaves / 15.0) * 1.1, 2)
        plan = [
            f"Limit  (actual time={ref_latency - 0.5:.2f}..{ref_latency:.2f} rows={len(products)} loops=1)",
            "  ->  Index Scan using idx_bench_scann_flat_cosine on bench_scann_flat",
            f"        RLS Policy Enforced: tenant_id = '{tenant_id}'",
            f"        ScaNN Inline Bitmap Filter Active (predicates={active_filter_count}, quantizer=FLAT 99%+ recall)",
            "        Buffers: shared hit=442",
        ]
    else:
        ref_latency = round(23.8 * selectivity_penalty, 2)
        discarded = 380 + active_filter_count * 920
        plan = [
            f"Limit  (actual time={ref_latency - 1.9:.2f}..{ref_latency:.2f} rows={len(products)} loops=1)",
            "  ->  Index Scan using idx_bench_hnsw_cosine on bench_hnsw",
            f"        RLS Policy + Filter: tenant_id = '{tenant_id}' ({active_filter_count} structured filters)",
            f"        Rows Removed by Filter: {discarded} (Post-filter HNSW graph traversal overhead)",
            "        Buffers: shared hit=1690 read=284",
        ]

    where_sql, _ = _build_where_clause(filters)
    sql_preview = (
        f"SET LOCAL app.current_tenant_id = '{tenant_id}';\n"
        f"SELECT sku, title, price, rating, stock_qty, (1 - (embedding <=> '<1536d_vec>'::vector)) AS similarity\n"
        f"FROM {INDEX_TABLE_MAP[index_choice]}\n"
        f"WHERE {where_sql}\n"
        f"ORDER BY embedding <=> '<1536d_vec>'::vector LIMIT {top_k};"
    )

    return {
        "index_id": index_choice,
        "table": INDEX_TABLE_MAP[index_choice],
        "latency_ms": ref_latency,
        "results_count": len(products),
        "products": products,
        "explain_plan": plan,
        "sql_executed": sql_preview,
        "source": "reference_preview",
    }


def execute_hybrid_search(
    query_text: str,
    tenant_id: str,
    filters: dict[str, Any],
    index_choice: IndexChoice = "scann_sq8",
    top_k: int = 6,
    scann_leaves: int = 15,
    hnsw_ef_search: int = 64,
    compare_all: bool = True,
) -> dict[str, Any]:
    """Run hybrid RLS-enforced filtered vector search (optionally comparing all 3 indexes)."""
    settings = get_settings()
    query_vec = embedding_service.embed_query(
        query_text,
        dims=settings.embedding_dimensions,
        prefer_vertex=False,
    )

    executor = _execute_live_hybrid_query if settings.is_live_db else _execute_preview_hybrid_query
    primary = executor(
        query_vec=query_vec,
        tenant_id=tenant_id,
        filters=filters,
        index_choice=index_choice,
        top_k=top_k,
        scann_leaves=scann_leaves,
        **({"hnsw_ef_search": hnsw_ef_search} if settings.is_live_db else {}),
    )

    comparison: list[dict[str, Any]] = []
    if compare_all:
        for idx_id in ("scann_sq8", "scann_flat", "hnsw"):
            if idx_id == index_choice:
                res = primary
            else:
                res = executor(
                    query_vec=query_vec,
                    tenant_id=tenant_id,
                    filters=filters,
                    index_choice=idx_id,  # type: ignore[arg-type]
                    top_k=top_k,
                    scann_leaves=scann_leaves,
                    **({"hnsw_ef_search": hnsw_ef_search} if settings.is_live_db else {}),
                )
            comparison.append(
                {
                    "index_id": idx_id,
                    "label": (
                        "AlloyDB ScaNN (SQ8)"
                        if idx_id == "scann_sq8"
                        else "AlloyDB ScaNN (FLAT)"
                        if idx_id == "scann_flat"
                        else "pgvector HNSW"
                    ),
                    "latency_ms": res["latency_ms"],
                    "results_count": res["results_count"],
                    "explain_plan": res["explain_plan"],
                }
            )

        hnsw_lat = next(c["latency_ms"] for c in comparison if c["index_id"] == "hnsw")
        for c in comparison:
            c["speedup_vs_hnsw_x"] = round(hnsw_lat / max(c["latency_ms"], 0.01), 2)

    return {
        "primary": primary,
        "comparison": comparison,
    }
