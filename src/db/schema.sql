-- GPU Insights SQLite schema
-- Bảng chipset: thông số tham chiếu của GPU (die/chipset), không phụ thuộc phiên bản thương mại.
CREATE TABLE IF NOT EXISTS gpu_chips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,                 -- VD: GeForce RTX 4060 Ti
  brand TEXT NOT NULL,                -- nvidia | amd | intel
  family TEXT NOT NULL,               -- geForce | radeon | arc | quadro | radeon-pro | instinct
  series TEXT NOT NULL,               -- RTX 40 Series
  segment TEXT NOT NULL,              -- gaming | workstation | datacenter
  architecture TEXT,
  launch_date TEXT,                   -- ISO yyyy-mm-dd
  process_nm TEXT,
  cuda_cores INTEGER,
  stream_processors INTEGER,
  xe_cores INTEGER,
  tensor_cores INTEGER,
  rt_cores INTEGER,
  base_clock_mhz INTEGER,
  boost_clock_mhz INTEGER,
  fp32_tflops REAL,
  fp16_tflops REAL,
  bf16_tflops REAL,
  fp8_tflops REAL,
  int8_tops REAL,
  tdp_w INTEGER,
  psU_recommended_w INTEGER,
  pcie TEXT,
  supports_cuda INTEGER DEFAULT 0,       -- 1 nếu hỗ trợ chính thức (tương đương cuda_support='official')
  supports_rocm INTEGER DEFAULT 0,
  supports_oneapi INTEGER DEFAULT 0,
  cuda_support TEXT,                    -- official | community | none | unverified
  rocm_support TEXT,
  oneapi_support TEXT,
  framework_source_url TEXT,            -- nguồn xác minh hỗ trợ framework (CUDA/ROCm/oneAPI docs)
  spec_source_url TEXT,
  spec_source_name TEXT,
  spec_verified_at TEXT,
  notes TEXT
);

-- Bảng variant: phiên bản thương mại (VD RTX 4060 Ti 8GB / 16GB)
CREATE TABLE IF NOT EXISTS gpu_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chip_id INTEGER NOT NULL REFERENCES gpu_chips(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,                 -- Tên hiển thị: GeForce RTX 4060 Ti 16GB
  vram_gb INTEGER NOT NULL,
  memory_type TEXT,                   -- GDDR6, GDDR6X, GDDR7, HBM2e...
  memory_bus_bits INTEGER,
  memory_bandwidth_gbs REAL,
  memory_clock_mhz INTEGER,
  form_factor TEXT DEFAULT 'desktop', -- desktop | laptop
  variant_note TEXT,
  UNIQUE(chip_id, vram_gb, form_factor)
);

-- Nhà bán lẻ
CREATE TABLE IF NOT EXISTS retailers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  website TEXT NOT NULL,
  collector TEXT NOT NULL,            -- key collector: gearvn | hacom | memoryzone ...
  notes TEXT
);

-- Sản phẩm thương mại của nhà bán
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  retailer_id INTEGER NOT NULL REFERENCES retailers(id),
  variant_id INTEGER REFERENCES gpu_variants(id),
  raw_title TEXT NOT NULL,
  chipset_text TEXT,
  brand_text TEXT,                    -- hãng card (ASUS, MSI, Zotac...)
  url TEXT NOT NULL,
  image_url TEXT,
  image_source TEXT,
  condition TEXT NOT NULL DEFAULT 'new', -- new | used | refurbished
  warranty_months INTEGER,
  stock_status TEXT DEFAULT 'unknown', -- in_stock | out_of_stock | preorder | unknown
  price_list INTEGER,                  -- giá niêm yết (VND)
  price_sale INTEGER,                  -- giá bán thực tế (VND) — chỉ giá bán lẻ hợp lệ mua rời được
  price_note TEXT,
  price_kind TEXT,                     -- retail | bundle | list_only | installment | deposit | contact | out_of_stock | unknown_stock | invalid
  price_updated_at TEXT,               -- thời điểm ghi nhận giá hợp lệ gần nhất (không làm mới nếu crawl không có giá hợp lệ)
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  verified_at TEXT,
  match_confidence REAL DEFAULT 0,
  UNIQUE(retailer_id, url)
);

-- Lịch sử giá: chỉ ghi điểm đo thực tế
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  price INTEGER NOT NULL,
  observed_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'collector',
  price_kind TEXT DEFAULT 'retail',    -- loại giá tại thời điểm đo
  is_valid INTEGER NOT NULL DEFAULT 1, -- 0 = bị cách ly (không dùng cho thống kê / biểu đồ)
  invalid_reason TEXT,
  UNIQUE(listing_id, observed_at)
);
CREATE INDEX IF NOT EXISTS idx_price_history_listing ON price_history(listing_id, observed_at);

-- Bản ghi thị trường tổng hợp theo variant (tính từ listings còn hàng)
CREATE TABLE IF NOT EXISTS market_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  variant_id INTEGER NOT NULL REFERENCES gpu_variants(id),
  condition TEXT NOT NULL DEFAULT 'new',
  median_price INTEGER,
  min_price INTEGER,
  max_price INTEGER,
  avg_price INTEGER,
  sample_count INTEGER NOT NULL DEFAULT 0,
  outlier_count INTEGER NOT NULL DEFAULT 0,
  newest_observed_at TEXT,
  computed_at TEXT NOT NULL,
  UNIQUE(variant_id, condition)
);

-- Benchmark tokens/s ĐÃ XÁC MINH (chỉ ghi khi có nguồn đo thật kèm cấu hình; hiện bảng trống)
CREATE TABLE IF NOT EXISTS benchmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  variant_id INTEGER NOT NULL REFERENCES gpu_variants(id) ON DELETE CASCADE,
  model_slug TEXT NOT NULL,
  quant TEXT,
  context_length INTEGER,
  backend TEXT,
  tokens_per_sec REAL NOT NULL,
  config TEXT,
  source_url TEXT NOT NULL,
  measured_at TEXT,
  verified_at TEXT
);

-- Model AI tham chiếu cho công cụ VRAM (dữ liệu cấu hình model, không phải giá)
CREATE TABLE IF NOT EXISTS ai_models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  family TEXT NOT NULL,
  total_params_b REAL NOT NULL,       -- tổng tham số (tỷ)
  active_params_b REAL,               -- active params nếu MoE
  layers INTEGER,
  hidden_size INTEGER,
  num_kv_heads INTEGER,
  num_attention_heads INTEGER,
  head_dim INTEGER,
  native_context INTEGER,
  source_url TEXT
);

-- Log lần chạy collector
CREATE TABLE IF NOT EXISTS collect_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  retailers_ok INTEGER DEFAULT 0,
  retailers_failed INTEGER DEFAULT 0,
  listings_seen INTEGER DEFAULT 0,
  listings_matched INTEGER DEFAULT 0,
  error_summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_listings_variant ON listings(variant_id);
CREATE INDEX IF NOT EXISTS idx_listings_retailer ON listings(retailer_id);
CREATE INDEX IF NOT EXISTS idx_chips_brand ON gpu_chips(brand);
