"""High-Dimensional Multi-Tenant Catalog Data Generator & Fast AlloyDB COPY Loader.

Supports loading 10,000 to 1,000,000+ SKUs with 1,536-d vectors (and 3,072-d showcase rows)
into AlloyDB for PostgreSQL or AlloyDB Omni using high-throughput PostgreSQL COPY.
"""

from __future__ import annotations

import argparse
import io
import json
import logging
import math
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from backend.config import get_settings
from backend.db import db_manager
from backend.embeddings import embedding_service, format_pgvector

logger = logging.getLogger(__name__)

TENANT_CATALOG_BLUEPRINTS: dict[str, dict[str, Any]] = {
    "tenant_apex": {
        "company": "Apex Outdoor Gear",
        "brands": ["SummitCore", "GlacierPeak", "AlpineForge", "TrailVanguard", "NordicRidge"],
        "categories": {
            "Alpine & Hiking": [
                ("Waterproof Hardshell Jacket", "3-layer breathable Gore-Tex membrane waterproof alpine jacket engineered for sub-zero storm climbs and heavy snow", 180, 480),
                ("Insulated Mountaineering Boots", "Crampon-compatible waterproof alpine trekking boots with Vibram traction and thermal lining for glacial terrain", 160, 420),
                ("All-Weather Trekking Pants", "Abrasion-resistant stretch softshell hiking pants with DWR waterproof coating and articulated knees", 85, 210),
                ("Carbon Fiber Trekking Poles", "Ultralight shock-absorbing folding trekking poles with cork grip for steep mountain ascents", 70, 190),
            ],
            "Ultralight Camping": [
                ("Ultralight 2P Expedition Tent", "Sub-1kg dyneema ultralight backpacking tent rated for 4-season alpine windstorms", 290, 690),
                ("850-Fill Down Sleeping Bag", "Hydrophobic goose down ultralight sleeping bag rated to -15C for winter backpacking", 220, 540),
                ("Titanium Backpacking Stove", "Ultralight pocket titanium stove system with piezo igniter and rapid boil wind screen", 45, 130),
                ("65L Expedition Backpack", "Waterproof ripstop mountaineering pack with internal aluminum frame and hydration sleeve", 150, 360),
            ],
            "Hydration & Recovery": [
                ("Insulated Thermal Titanium Flask", "Vacuum-sealed ultralight thermal bottle maintaining boiling water for 24 hours in sub-zero expeditions", 38, 95),
                ("Gravity Backcountry Water Filter", "Hollow-fiber 0.1 micron backcountry purifier filtering 2 liters per minute for trail teams", 42, 115),
            ],
        },
    },
    "tenant_nova": {
        "company": "NovaTech Electronics",
        "brands": ["NovaAudio", "HyperSilicon", "QuantumEdge", "AeroLink", "VoltCraft"],
        "categories": {
            "Audio & Compute": [
                ("Adaptive Noise-Canceling Headphones", "Studio-grade wireless Bluetooth 5.4 ANC headphones with 48-hour battery and lossless USB-C DAC", 140, 399),
                ("4K OLED Creator Monitor", "32-inch 240Hz HDR OLED workstation display with 99% DCI-P3 color accuracy and Thunderbolt 4 hub", 580, 1299),
                ("Thunderbolt 4 NVMe SSD", "4TB rugged IP67 waterproof external NVMe SSD delivering 3800MB/s sustained video editing throughput", 180, 490),
                ("Ultra-Compact Mechanical Keyboard", "Low-profile wireless tri-mode aluminum mechanical keyboard with hot-swappable tactile switches", 95, 240),
            ],
            "Edge AI & Power": [
                ("Wi-Fi 7 Tri-Band Mesh Router", "Enterprise-grade 10Gbps Wi-Fi 7 mesh node with hardware VPN acceleration and low-latency QoS", 210, 599),
                ("240W GaN Multi-Port Charger", "Pocket-sized gallium nitride USB-C PD 3.1 power brick charging two laptops and a tablet simultaneously", 55, 159),
                ("4K Autonomous Inspection Drone", "Obstacle-avoiding edge AI thermal drone with 45-minute flight endurance and encrypted telemetry", 650, 1850),
                ("Solar LiFePO4 Portable Power Station", "1500Wh rapid-charge solar generator with pure sine wave AC inverter for off-grid workstations", 490, 1199),
            ],
        },
    },
    "tenant_verde": {
        "company": "Verde Home & Living",
        "brands": ["EcoCraft", "PureAir", "LumaNord", "TerraBrew", "ErgoStudio"],
        "categories": {
            "Sustainable Home": [
                ("HEPA-14 Smart Air Purifier", "Whisper-quiet medical-grade HEPA air purifier removing 99.99% VOCs and allergens with real-time AQI sensors", 160, 440),
                ("Organic Bamboo Ergonomic Standing Desk", "Dual-motor motorized standing desk with FSC-certified sustainable bamboo desktop and memory presets", 380, 890),
                ("Recycled Wool Acoustic Desk Mat", "Sustainably sourced merino wool felt ergonomic workspace pad crafted from zero-waste fibers", 35, 89),
                ("Precision Thermal Espresso Machine", "PID-controlled stainless steel espresso maker with ceramic burr grinder and low-energy eco boiler", 320, 950),
            ],
            "Wellness & Lighting": [
                ("Circadian Full-Spectrum LED Desk Lamp", "Flicker-free CRI 98 architectural aluminum LED lamp adjusting color temperature automatically", 65, 195),
                ("Natural Cork Non-Slip Yoga Mat", "Antimicrobial sustainably harvested cork and recycled rubber recovery mat with high-density cushion", 48, 120),
            ],
        },
    },
}

REGIONS = ["US-EAST", "US-WEST", "EU-CENTRAL", "AP-SOUTH"]
VARIANTS = ["Pro", "Ultra", "Lite", "Max", "Apex", "Carbon", "Eco", "Field", "Studio", "SE"]
EDITIONS = ["2025 Edition", "2026 Gen-2", "Expedition Series", "Enterprise Pack", "Core Series"]


@dataclass
class CatalogRecord:
    sku: str
    tenant_id: str
    title: str
    description: str
    brand: str
    category: str
    subcategory: str
    price: float
    cost_price: float
    rating: float
    review_count: int
    stock_qty: int
    in_stock: bool
    warehouse_region: str
    sustainability_certified: bool
    metadata: dict[str, Any]
    embedding: list[float]


def _build_record(idx: int, rng: np.random.Generator, dims: int = 1536) -> CatalogRecord:
    tenant_ids = list(TENANT_CATALOG_BLUEPRINTS.keys())
    tenant_id = tenant_ids[idx % len(tenant_ids)]
    bp = TENANT_CATALOG_BLUEPRINTS[tenant_id]

    categories = list(bp["categories"].keys())
    category = categories[(idx // len(tenant_ids)) % len(categories)]
    templates = bp["categories"][category]
    base_name, base_desc, low_p, high_p = templates[(idx // 7) % len(templates)]

    brand = bp["brands"][(idx // 3) % len(bp["brands"])]
    variant = VARIANTS[idx % len(VARIANTS)]
    edition = EDITIONS[(idx // 11) % len(EDITIONS)]
    region = REGIONS[(idx // 5) % len(REGIONS)]

    price = round(float(rng.uniform(low_p, high_p)), 2)
    margin = float(rng.uniform(0.28, 0.55))
    cost_price = round(price * (1.0 - margin), 2)
    rating = round(float(np.clip(rng.normal(4.45, 0.38), 3.1, 5.0)), 2)
    review_count = int(rng.integers(12, 2400))

    # ~72% in-stock, ~28% out-of-stock to make real-time filtered search meaningful
    stock_qty = int(rng.integers(1, 250)) if rng.random() < 0.72 else 0
    sustainability = bool(rng.random() < (0.78 if tenant_id == "tenant_verde" else 0.35))

    sku = f"{tenant_id.split('_')[1].upper()}-{idx + 100001:07d}"
    title = f"{brand} {base_name} {variant} ({edition})"
    description = (
        f"{title}. {base_desc}. Engineered by {brand} for {bp['company']} in {region}. "
        f"{'Certified carbon-neutral sustainable materials.' if sustainability else 'High-durability commercial specification.'} "
        f"Category: {category}."
    )

    vec = embedding_service.encode_clustered_local(description, dims=dims)

    return CatalogRecord(
        sku=sku,
        tenant_id=tenant_id,
        title=title,
        description=description,
        brand=brand,
        category=category,
        subcategory=base_name,
        price=price,
        cost_price=cost_price,
        rating=rating,
        review_count=review_count,
        stock_qty=stock_qty,
        in_stock=stock_qty > 0,
        warehouse_region=region,
        sustainability_certified=sustainability,
        metadata={
            "edition": edition,
            "variant": variant,
            "company": bp["company"],
            "warranty_months": int(rng.choice([12, 24, 36, 60])),
        },
        embedding=vec,
    )


def generate_preview_catalog(count: int = 450, dims: int = 1536) -> list[CatalogRecord]:
    """Generate a deterministic in-memory sample catalog for offline UI preview mode."""
    rng = np.random.default_rng(seed=2026)
    return [_build_record(i, rng, dims=dims) for i in range(count)]


def apply_schema() -> None:
    """Apply infra/schema.sql to the connected AlloyDB instance."""
    schema_path = Path(__file__).resolve().parent.parent / "infra" / "schema.sql"
    sql_text = schema_path.read_text(encoding="utf-8")
    with db_manager.cursor(read_only=False) as cur:
        cur.execute(sql_text)
    logger.info("Applied schema from %s", schema_path)


def bulk_load_alloydb(
    num_rows: int = 100000,
    dims: int = 1536,
    batch_size: int = 2000,
    truncate_first: bool = True,
    load_3072_showcase: int = 2500,
) -> dict[str, Any]:
    """High-throughput COPY pipeline populating catalog_products + identical benchmark tables."""
    t0 = time.perf_counter()
    apply_schema()

    rng = np.random.default_rng(seed=2026)

    with db_manager.cursor(read_only=False) as cur:
        cur.execute("SELECT set_config('app.current_tenant_id', 'ALL', true)")

        if truncate_first:
            for old_idx in (
                "idx_bench_hnsw_cosine",
                "idx_bench_scann_sq8_cosine",
                "idx_bench_scann_flat_cosine",
                "idx_catalog_scann_auto",
                "idx_3072_hnsw_test",
                "idx_3072_scann_test",
            ):
                cur.execute(f"DROP INDEX IF EXISTS {old_idx}")
            cur.execute(
                "TRUNCATE catalog_products, bench_hnsw, bench_scann_sq8, "
                "bench_scann_flat, high_dim_3072_showcase RESTART IDENTITY"
            )

        copy_sql = (
            "COPY catalog_products "
            "(sku, tenant_id, title, description, brand, category, subcategory, "
            "price, cost_price, rating, review_count, stock_qty, warehouse_region, "
            "sustainability_certified, metadata, embedding) "
            "FROM STDIN WITH (FORMAT csv)"
        )

        batches = math.ceil(num_rows / batch_size)
        for b in range(batches):
            start = b * batch_size
            end = min(start + batch_size, num_rows)
            buf = io.StringIO()

            for i in range(start, end):
                rec = _build_record(i, rng, dims=dims)
                fields = [
                    rec.sku,
                    rec.tenant_id,
                    rec.title.replace('"', '""'),
                    rec.description.replace('"', '""'),
                    rec.brand,
                    rec.category,
                    rec.subcategory,
                    f"{rec.price:.2f}",
                    f"{rec.cost_price:.2f}",
                    f"{rec.rating:.2f}",
                    str(rec.review_count),
                    str(rec.stock_qty),
                    rec.warehouse_region,
                    "true" if rec.sustainability_certified else "false",
                    json.dumps(rec.metadata).replace('"', '""'),
                    format_pgvector(rec.embedding),
                ]
                buf.write(",".join(f'"{f}"' for f in fields) + "\n")

            cur.copy_csv(copy_sql, buf.getvalue())

            if (b + 1) % 5 == 0 or (b + 1) == batches:
                logger.info("Loaded %d / %d rows into catalog_products", end, num_rows)

        # Mirror identical rows into benchmark tables (explicit column list excluding generated `in_stock`)
        logger.info("Mirroring identical dataset into bench_hnsw, bench_scann_sq8, bench_scann_flat...")
        mirror_cols = (
            "sku, tenant_id, title, description, brand, category, subcategory, "
            "price, cost_price, rating, review_count, stock_qty, warehouse_region, "
            "sustainability_certified, metadata, embedding, updated_at"
        )
        for tbl in ("bench_hnsw", "bench_scann_sq8", "bench_scann_flat"):
            cur.execute(f"INSERT INTO {tbl} ({mirror_cols}) SELECT {mirror_cols} FROM catalog_products")

        # Load 3,072-d native gemini-embedding-001 showcase rows
        if load_3072_showcase > 0:
            buf3072 = io.StringIO()
            for i in range(load_3072_showcase):
                rec = _build_record(i, rng, dims=3072)
                row = [
                    rec.sku,
                    rec.tenant_id,
                    rec.title.replace('"', '""'),
                    rec.category,
                    format_pgvector(rec.embedding),
                ]
                buf3072.write(",".join(f'"{f}"' for f in row) + "\n")
            cur.copy_csv(
                "COPY high_dim_3072_showcase (sku, tenant_id, title, category, embedding_3072) "
                "FROM STDIN WITH (FORMAT csv)",
                buf3072.getvalue(),
            )

        # Update planner statistics so ScaNN Adaptive Filtering has accurate selectivity histograms
        for tbl in (
            "catalog_products",
            "bench_hnsw",
            "bench_scann_sq8",
            "bench_scann_flat",
            "high_dim_3072_showcase",
        ):
            cur.execute(f"ANALYZE {tbl}")

    elapsed = round(time.perf_counter() - t0, 2)
    return {
        "rows_loaded": num_rows,
        "dimensions": dims,
        "showcase_3072_rows": load_3072_showcase,
        "elapsed_seconds": elapsed,
        "rows_per_second": round(num_rows / max(elapsed, 0.01), 1),
    }


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    settings = get_settings()
    parser = argparse.ArgumentParser(description="AlloyPulse AI — Bulk Data Pipeline")
    parser.add_argument("--rows", type=int, default=settings.default_dataset_size)
    parser.add_argument("--dims", type=int, default=settings.embedding_dimensions)
    parser.add_argument("--batch-size", type=int, default=2000)
    parser.add_argument("--showcase-3072", type=int, default=2500)
    args = parser.parse_args()

    result = bulk_load_alloydb(
        num_rows=args.rows,
        dims=args.dims,
        batch_size=args.batch_size,
        load_3072_showcase=args.showcase_3072,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
