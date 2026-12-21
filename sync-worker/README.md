# TOEIC Sync Worker (Cloudflare Workers + D1 Free)

Backend siêu gọn nhẹ (1 bảng D1, không cần đăng nhập phức tạp) để đồng bộ tiến độ học tự động giữa Laptop và điện thoại Android cho 2 người dùng tin cậy (`user1` và `user2`).

## API Endpoints

- `GET /health` — kiểm tra Worker đang chạy.
- `GET /sync` — tải tiến độ mới nhất của người dùng (header `Authorization: Bearer <SYNC_CODE>`).
- `PUT /sync` hoặc `POST /sync` — lưu tiến độ mới kèm kiểm tra `expectedVersion` (trả `409 Conflict` + bản mới nhất nếu máy cũ ghi đè nhầm bản mới).

## Triển khai nhanh bằng Wrangler CLI (5 phút)

Mở PowerShell tại thư mục `sync-worker`:

```powershell
cd sync-worker
```

### Bước 1: Đăng nhập Cloudflare
```powershell
npx wrangler login
```

### Bước 2: Tạo D1 database (gói Free)
```powershell
npx wrangler d1 create toeic-sync-db
```
Copy giá trị `database_id` từ kết quả lệnh trên và dán vào `sync-worker/wrangler.toml` thay cho `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

### Bước 3: Tạo bảng dữ liệu trên D1 remote
```powershell
npx wrangler d1 execute toeic-sync-db --remote --file=./schema.sql
```

### Bước 4: Deploy Worker lần đầu
```powershell
npx wrangler deploy
```
Lưu lại đường dẫn Worker được trả về, ví dụ:
`https://toeic-sync-worker.<subdomain-cua-ban>.workers.dev`

### Bước 5: Đặt 2 mã bí mật riêng cho bạn và bạn của bạn (Worker Secrets)

Tạo nhanh 2 mã bí mật ngẫu nhiên chuẩn mật mã bằng Node (chạy 2 lần để lấy 2 mã khác nhau):
```powershell
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

Đặt 2 secrets vào Worker (mỗi người 1 mã riêng, dữ liệu tách biệt hoàn toàn):
```powershell
npx wrangler secret put SYNC_CODE_USER1
npx wrangler secret put SYNC_CODE_USER2
```

### Bước 6: Kiểm tra Worker sống
```powershell
curl.exe https://toeic-sync-worker.<subdomain-cua-ban>.workers.dev/health
```
Kết quả `{"ok":true,"service":"toeic-sync-worker"}` là hoàn tất!

### (Tuỳ chọn) Gắn sẵn URL Worker vào GitHub Pages để không phải dán tay

Vào repo GitHub → **Settings → Secrets and variables → Actions → Variables → New repository variable**:
- Name: `VITE_SYNC_API_URL`
- Value: `https://toeic-sync-worker.<subdomain-cua-ban>.workers.dev`

Sau đó đẩy code (hoặc chạy lại workflow `Deploy TOEIC 0-800 & DTVT to GitHub Pages`) là Web App sẽ tự nhận sẵn địa chỉ Worker; bạn và bạn của bạn chỉ cần dán **Mã đồng bộ** 1 lần duy nhất (hoặc bấm link `#sync=...` trên điện thoại).
