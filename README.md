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

### Cập nhật giá hằng ngày (Dot)

Dot chạy `node --import tsx scripts/verify-daily-prices.ts` trên checkout hiện hành của `main`.
Dùng `--preview --limit=8` để kiểm tra thử mà không tạo bản ghi công bố.
Job kiểm tra luân phiên các URL sản phẩm đã có, tối đa 45 trang mỗi cửa hàng trong một lượt.
Không thêm SKU mới hoặc xác nhận tồn kho từ trang danh mục. Trang bị chặn, thông tin không rõ
hoặc giá kèm điều kiện không được làm mới. Chỉ công bố khi có ít nhất ba giá mua rời còn hàng.

File `data/price-observations/YYYY-MM-DD.json` (ngày tại Việt Nam) là thay đổi duy nhất
job phát hành lên `main`. Khi Vercel triển khai, các lần ghi nhận hợp lệ trong 365 ngày
gần nhất được áp dụng lên bản sao SQLite riêng của phiên chạy, gắn đúng URL và phiên bản GPU.
Dữ liệu giá quá 72 giờ không tính là giá hiện tại. Đối chiếu thời điểm job sau deploy qua
`/api/stats` và xem độ phủ theo nguồn ở `/sources`.
