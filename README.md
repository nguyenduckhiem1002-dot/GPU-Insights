# gpu-insights — ứng dụng chính

Đọc hướng dẫn đầy đủ tại [`../README.md`](../README.md) (thư mục gốc dự án): công nghệ, kiến trúc, cách chạy, lệnh collector & kiểm thử.

Tóm tắt nhanh:

```bash
npm install
npm run dev          # http://localhost:3000
npm run start        # production (cần npm run build trước)
npm run collect      # cập nhật giá từ 9 nhà bán lẻ (Playwright + Chrome)
npm run db:reset     # tạo lại DB từ data/catalog.json
npm run test         # vitest 100 test
npm run e2e          # Playwright e2e (cần server chạy)
```

Cấu trúc: `src/app` (pages + API) · `src/components` · `src/lib` (logic thuần) · `src/server` (DB queries) · `src/db` (schema + seed) · `scripts` (collector) · `tests` · `data` (DB + snapshot JSON).
