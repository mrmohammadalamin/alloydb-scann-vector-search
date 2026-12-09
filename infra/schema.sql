-- ==============================================================================
-- AlloyPulse AI — AlloyDB for PostgreSQL & ScaNN Index Schema
-- Supports both Google Cloud AlloyDB for PostgreSQL and AlloyDB Omni (Docker)
-- ==============================================================================

-- 1. Enable Vector, AlloyDB ScaNN, and Google ML Integration Extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS alloydb_scann CASCADE;

-- google_ml_integration is available natively on AlloyDB for PostgreSQL (GCP)
-- and AlloyDB Omni when configured with Vertex AI. Guarded so local setups never fail.
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS google_ml_integration CASCADE;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'google_ml_integration not enabled in this environment: %', SQLERRM;
END $$;

-- 2. Tenant Registry (Multi-Tenant Merchandising Demo)
CREATE TABLE IF NOT EXISTS tenants (
    tenant_id TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    tier TEXT NOT NULL,
    default_region TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO tenants (tenant_id, company_name, tier, default_region)
VALUES
    ('tenant_apex', 'Apex Outdoor Gear', 'Enterprise', 'US-EAST'),
    ('tenant_nova', 'NovaTech Electronics', 'Enterprise', 'US-WEST'),
    ('tenant_verde', 'Verde Home & Living', 'Growth', 'EU-CENTRAL')
ON CONFLICT (tenant_id) DO NOTHING;

-- 3. Primary Production Catalog Table (Used by LangChain AlloyDBVectorStore + Data Agent)
CREATE TABLE IF NOT EXISTS catalog_products (
    id BIGSERIAL PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    cost_price NUMERIC(10, 2) NOT NULL,
    rating NUMERIC(3, 2) NOT NULL,
    review_count INT NOT NULL DEFAULT 0,
    stock_qty INT NOT NULL DEFAULT 0,
    in_stock BOOLEAN GENERATED ALWAYS AS (stock_qty > 0) STORED,
    warehouse_region TEXT NOT NULL,
    sustainability_certified BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding vector(1536) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- B-Tree indexes enabling AlloyDB ScaNN Inline Bitmap Filtering & Adaptive Filtering
CREATE INDEX IF NOT EXISTS idx_catalog_tenant_cat_stock_price
    ON catalog_products (tenant_id, category, in_stock, price);

CREATE INDEX IF NOT EXISTS idx_catalog_region_rating
    ON catalog_products (warehouse_region, rating DESC);

CREATE INDEX IF NOT EXISTS idx_catalog_sustainability
    ON catalog_products (sustainability_certified) WHERE sustainability_certified = TRUE;

-- 4. Apples-to-Apples Benchmark Tables (Identical Heap Width, Identical Rows, Distinct Vector Index)
-- Separating into identical shadow tables guarantees zero heap-size distortion during
-- EXPLAIN (ANALYZE, BUFFERS) and pg_relation_size() comparisons across index types.
CREATE TABLE IF NOT EXISTS bench_hnsw (LIKE catalog_products INCLUDING DEFAULTS INCLUDING GENERATED);
CREATE TABLE IF NOT EXISTS bench_scann_sq8 (LIKE catalog_products INCLUDING DEFAULTS INCLUDING GENERATED);
CREATE TABLE IF NOT EXISTS bench_scann_flat (LIKE catalog_products INCLUDING DEFAULTS INCLUDING GENERATED);

-- Identical relational B-Tree indexes on all 3 benchmark tables for fair filtered search comparison
CREATE INDEX IF NOT EXISTS idx_bench_hnsw_filters
    ON bench_hnsw (tenant_id, category, in_stock, price, warehouse_region, rating);
CREATE INDEX IF NOT EXISTS idx_bench_sq8_filters
    ON bench_scann_sq8 (tenant_id, category, in_stock, price, warehouse_region, rating);
CREATE INDEX IF NOT EXISTS idx_bench_flat_filters
    ON bench_scann_flat (tenant_id, category, in_stock, price, warehouse_region, rating);

-- 5. High-Dimensional 3,072-d Showcase Table (gemini-embedding-001 native dimensions)
-- Demonstrates ScaNN indexing 3,072-d vectors where pgvector HNSW fails (>2,000-d limit)
CREATE TABLE IF NOT EXISTS high_dim_3072_showcase (
    id BIGSERIAL PRIMARY KEY,
    sku TEXT NOT NULL,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    embedding_3072 vector(3072) NOT NULL
);

-- 6. Benchmark Audit History Table (Stores historical benchmark runs for the UI)
CREATE TABLE IF NOT EXISTS benchmark_runs (
    run_id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    environment_mode TEXT NOT NULL,
    dataset_rows INT NOT NULL,
    dimensions INT NOT NULL,
    config JSONB NOT NULL,
    results JSONB NOT NULL
);

-- 7. Enterprise Security: PostgreSQL Row-Level Security (RLS)
-- Enforces strict tenant isolation natively inside ScaNN Inline Filtered scans.
-- Application sets: SET LOCAL app.current_tenant_id = 'tenant_apex';
-- Benchmark admin sets: SET LOCAL app.current_tenant_id = 'ALL';
ALTER TABLE catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE bench_hnsw ENABLE ROW LEVEL SECURITY;
ALTER TABLE bench_scann_sq8 ENABLE ROW LEVEL SECURITY;
ALTER TABLE bench_scann_flat ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_catalog ON catalog_products;
CREATE POLICY tenant_isolation_catalog ON catalog_products
    USING (
        current_setting('app.current_tenant_id', true) = 'ALL'
        OR tenant_id = current_setting('app.current_tenant_id', true)
    );

DROP POLICY IF EXISTS tenant_isolation_bench_hnsw ON bench_hnsw;
CREATE POLICY tenant_isolation_bench_hnsw ON bench_hnsw
    USING (
        current_setting('app.current_tenant_id', true) = 'ALL'
        OR tenant_id = current_setting('app.current_tenant_id', true)
    );

DROP POLICY IF EXISTS tenant_isolation_bench_sq8 ON bench_scann_sq8;
CREATE POLICY tenant_isolation_bench_sq8 ON bench_scann_sq8
    USING (
        current_setting('app.current_tenant_id', true) = 'ALL'
        OR tenant_id = current_setting('app.current_tenant_id', true)
    );

DROP POLICY IF EXISTS tenant_isolation_bench_flat ON bench_scann_flat;
CREATE POLICY tenant_isolation_bench_flat ON bench_scann_flat
    USING (
        current_setting('app.current_tenant_id', true) = 'ALL'
        OR tenant_id = current_setting('app.current_tenant_id', true)
    );

-- Force RLS even for table owners during application sessions if desired via non-superuser role:
-- Note: In production on GCP AlloyDB, connect as IAM app role (non-superuser) so RLS is strictly enforced.

-- 8. Helper View: Vector Index Size & Memory Footprint Comparison
CREATE OR REPLACE VIEW v_vector_index_metrics AS
SELECT
    schemaname,
    relname AS tablename,
    indexrelname AS indexname,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size_pretty,
    pg_relation_size(indexrelid) AS index_size_bytes,
    pg_size_pretty(pg_total_relation_size(relid)) AS total_table_size_pretty,
    idx_scan AS total_index_scans,
    idx_tup_read AS tuples_read
FROM pg_stat_user_indexes
WHERE indexrelname LIKE '%hnsw%' OR indexrelname LIKE '%scann%'
ORDER BY index_size_bytes DESC;
