# VeXeViet Backend (`vexeviet-be`)

Kho mã nguồn Backend dạng Turborepo microservices cho nền tảng đặt vé xe khách liên tỉnh và trợ lý du lịch nội địa. Hệ thống tách 4 dịch vụ nghiệp vụ (`user-service`, `route-service`, `booking-service`, `payment-service`) đứng sau cổng `api-gateway` viết bằng TypeScript và Express, đồng thời cung cấp điểm khởi chạy hợp nhất (`scripts/start-unified.js`) để chạy toàn bộ 5 dịch vụ trong cùng một tiến trình Node.js khi triển khai trên container đám mây. Kho mã nguồn phục vụ trực tiếp cho hai ứng dụng web tại [vexeviet-fe](https://github.com/BenWork17/vexeviet-fe).

## Hệ thống trực tuyến và tài khoản kiểm thử

Bạn có thể kiểm tra API đang chạy, xem đặc tả OpenAPI hoặc mở hai ứng dụng Frontend kết nối trực tiếp tới backend qua các địa chỉ sau:

| Thành phần | Đường dẫn truy cập | Nền tảng vận hành |
| :--- | :--- | :--- |
| API Gateway gốc | https://vexeviet-api-8752.onrender.com | Render Docker (Singapore) |
| Kiểm tra sức khoẻ dịch vụ (`/health`) | https://vexeviet-api-8752.onrender.com/health | Express API Gateway |
| Tài liệu OpenAPI 3.0 (Swagger UI) | https://vexeviet-api-8752.onrender.com/api/docs | `swagger-ui-express` |
| Đặc tả OpenAPI JSON | https://vexeviet-api-8752.onrender.com/api/docs.json | Express API Gateway |
| Ứng dụng hành khách (`vexeviet-fe`) | https://vexere.phangiabao.cv (dự phòng: https://vexeviet-web.vercel.app) | Vercel |
| Cổng quản trị và nhà xe (`vexeviet-fe`) | https://admin-vexere.phangiabao.cv (dự phòng: https://vexeviet-admin.vercel.app) | Vercel |

### Tài khoản kiểm thử trên dữ liệu mẫu

Bộ nạp dữ liệu `packages/database/prisma/seed-scale-5k.ts` khởi tạo 5.000 người dùng (2 `ADMIN`, 25 `OPERATOR` gắn kho ảnh từ `operator-media-manifest.json` trên Cloudinary, 4.973 `CUSTOMER`), 250 xe khách thuộc 7 mẫu sơ đồ ghế cùng dữ liệu tuyến, đơn đặt vé và thanh toán cả quá khứ lẫn tương lai. Bạn có thể đăng nhập bằng 3 tài khoản mặc định:

| Vai trò | Email | Mật khẩu | Phạm vi quyền hạn |
| :--- | :--- | :--- | :--- |
| Quản trị viên (`ADMIN`) | `admin@vexeviet.com` | `Admin@123456` | Quản trị toàn hệ thống, đối soát thanh toán, hoàn tiền, xem nhật ký kiểm toán |
| Đối tác nhà xe (`OPERATOR`) | `phuongtrang@vexeviet.com` | `Password@123` | Quản lý tuyến xe, khoá ghế bảo trì, đơn vé, doanh thu và ảnh của riêng nhà xe |
| Hành khách (`CUSTOMER`) | `customer@vexeviet.com` | `Password@123` | Tìm chuyến, giữ ghế, đặt vé, tạo liên kết chia sẻ chuyến đi và gửi đánh giá |

## Kiến trúc dịch vụ

Mọi request từ trình duyệt đi vào `api-gateway` (:3000) để áp dụng CORS, gắn mã truy vết `X-Request-Id`, giới hạn tần suất (rate limit `100` request/phút cho `/api/v1/auth/*` và `/api/v1/travel/*`) và định tuyến sang 4 dịch vụ nội bộ. Giao tiếp nội bộ giữa `payment-service` và `booking-service` (xác nhận hoặc báo thanh toán lỗi) đi kèm khoá `x-internal-api-key` theo cơ chế fail-closed khi biến môi trường chưa khai báo.

```mermaid
flowchart LR
  Clients["Frontend Clients\napps/web & apps/admin"]
  GW["api-gateway (:3000)\nProxy, Rate Limit, OpenAPI, X-Request-Id"]
  U["user-service (:3001)\nAuth, RBAC, Templates, Uploads, Audit"]
  R["route-service (:3002)\nRoutes, Search, Travel Hybrid RAG"]
  B["booking-service (:3003)\nSeats, Bookings, Vouchers, Reviews"]
  P["payment-service (:3004)\nVNPay, VietQR, Reconciliation"]
  DB[("MySQL 8 / TiDB Cloud\nPrisma 14 models")]
  RD[("Redis 7 / Upstash TLS\nSearch cache & Seat locks")]
  EXT["External Services\nCloudinary CDN, VNPay, Gemini API"]

  Clients --> GW
  GW --> U
  GW --> R
  GW --> B
  GW --> P
  P -. "x-internal-api-key" .-> B
  U --> DB
  R --> DB
  B --> DB
  P --> DB
  R --> RD
  B --> RD
  U --> EXT
  R --> EXT
  P --> EXT
```

### Phân bổ dịch vụ và tiền tố định tuyến

Bảng dưới đây đối chiếu trực tiếp từ `apps/api-gateway/src/config/services.config.ts` và các bộ định tuyến trong `services/*/src/`:

| Dịch vụ | Cổng mặc định | Tiền tố API qua Gateway | Trách nhiệm chính |
| :--- | :--- | :--- | :--- |
| `api-gateway` | `3000` | `/health`, `/services`, `/api/docs`, `/api/v1/*` | Proxy reverse tới 4 dịch vụ, chuẩn hoá `X-Request-Id`, áp dụng rate limit cho auth và travel AI, phục vụ Swagger UI. |
| `user-service` | `3001` | `/api/v1/auth`, `/users`, `/bus-templates`, `/uploads`, `/audit-logs` | Xác thực JWT (Access/Refresh Token), phân quyền `ADMIN`/`OPERATOR`/`CUSTOMER`, quản lý 7 mẫu sơ đồ xe, tải ảnh lên Cloudinary và ghi nhật ký kiểm toán. |
| `route-service` | `3002` | `/api/v1/routes`, `/search`, `/travel` | Quản lý tuyến xe, tìm kiếm có Redis cache, tính giá thấp nhất 7 ngày (`/routes/min-prices`), trợ lý du lịch Dual-Source Hybrid RAG (`/travel/analyze`, `/travel/rag/ask`, `/travel/rag/status`, `/travel/rag/reindex`). |
| `booking-service` | `3003` | `/api/v1/bookings`, `/seats`, `/reviews`, `/vouchers` | Khoá giữ ghế tạm thời theo TTL, khoá ghế bảo trì cho nhà xe, tạo/huỷ/xác nhận đơn hàng loạt, kiểm tra mã giảm giá, tra cứu đa chế độ (`/bookings/lookup`), tạo liên kết chia sẻ hành trình ký HMAC (`/bookings/shared/:token`), thống kê dashboard và đánh giá nhà xe. |
| `payment-service` | `3004` | `/api/v1/payments`, `/webhooks` | Khởi tạo giao dịch VNPay và chuyển khoản VietQR, tiếp nhận IPN/webhook, hoàn tiền, báo cáo đối soát lệch trạng thái (`/admin/reconciliation`) và đồng bộ lại đơn vé (`/admin/:paymentId/resync`). |

### Gói nội bộ dùng chung

Ba gói trong `packages/` đóng gói cấu hình, middleware và tầng truy cập dữ liệu để 5 dịch vụ dùng chung cùng một hợp đồng:

| Gói workspace | Công nghệ chính | Trách nhiệm |
| :--- | :--- | :--- |
| `@vexeviet/config` | Zod `3.22` | Kiểm tra biến môi trường khi khởi động và chuẩn hoá địa chỉ nội bộ giữa các dịch vụ. |
| `@vexeviet/common` | Express `4.18`, `ioredis` `5.9`, `jsonwebtoken` `9.0` | Chuẩn lỗi `AppError`, middleware `X-Request-Id` qua `AsyncLocalStorage`, logger, kiểm tra RBAC và kết nối Redis hỗ trợ TLS. |
| `@vexeviet/database` | Prisma `5.7` (MySQL) | Khai báo 14 model (`User`, `RefreshToken`, `BusTemplate`, `Bus`, `Seat`, `Route`, `Booking`, `BookingPassenger`, `BookingSeat`, `Payment`, `Transaction`, `AuditLog`, `OperatorReview`, `TravelKnowledgeDoc`), 10 migration và các script seed dữ liệu. |

## Giao diện tài liệu API và ứng dụng kết nối

Cổng tài liệu tương tác OpenAPI 3.0 tại `/api/docs` hỗ trợ thử nghiệm trực tiếp các endpoint trên Swagger UI:

![Tài liệu OpenAPI Swagger của VeXeViet API](./docs/screenshots/api-swagger.jpg)

Ba màn hình chính phía `vexeviet-fe` tiêu thụ trực tiếp dữ liệu từ API Gateway:

| Tìm kiếm chuyến xe (`apps/web`) | Dashboard quản trị (`ADMIN`) | Dashboard nhà xe (`OPERATOR`) |
| :---: | :---: | :---: |
| ![Giao diện tìm chuyến xe](https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/docs/screenshots/web-search.jpg) | ![Giao diện Dashboard quản trị](https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/docs/screenshots/admin-dashboard.jpg) | ![Giao diện Dashboard nhà xe](https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/docs/screenshots/operator-dashboard.jpg) |

## Cấu trúc monorepo

```text
vexeviet-be/
├── apps/
│   └── api-gateway/             # (:3000) Cổng định tuyến /api/v1/*, CORS, rate limit, OpenAPI
├── services/
│   ├── user-service/            # (:3001) Auth JWT, người dùng, nhà xe, mẫu xe, Cloudinary, audit logs
│   ├── route-service/           # (:3002) Tuyến xe, tìm kiếm Redis cache, Travel Hybrid RAG AI
│   ├── booking-service/         # (:3003) Giữ ghế, đặt vé, mã giảm giá, chia sẻ chuyến đi, đánh giá
│   └── payment-service/         # (:3004) VNPay, VietQR, webhook, hoàn tiền và đối soát
├── packages/
│   ├── config/                  # (@vexeviet/config) Kiểm tra biến môi trường bằng Zod
│   ├── common/                  # (@vexeviet/common) AppError, correlation middleware, logger, Redis TLS
│   └── database/                # (@vexeviet/database) Prisma schema (14 models), 10 migrations, seed scripts
├── scripts/
│   ├── start-unified.js         # Khởi chạy đủ 4 microservices và API Gateway trong 1 tiến trình Node.js
│   ├── harvest-operator-images.mjs # Sinh và tải kho ảnh thực tế của 25 nhà xe lên Cloudinary
│   └── ...                      # Script dựng image, migrate và thiết lập Kubernetes
├── docs/                        # Tài liệu API, kiến trúc cổng, ADR, K8s và hướng dẫn triển khai Cloud
├── tests/                       # Bộ kiểm thử tích hợp Postman (Newman) và kiểm thử tải k6
├── .github/workflows/           # Pipeline CI/CD bảo mật (ci.yml) và lịch giữ ấm Render (keep-alive.yml)
├── Dockerfile                   # Docker multi-stage trên node:20-alpine cho chế độ unified
└── render.yaml                  # Render Blueprint triển khai tự động tại vùng Singapore
```

## Khởi chạy môi trường phát triển

Bạn cần cài đặt các công cụ sau trên máy phát triển:

- `Node.js >= 18.0.0` (theo trường `engines` trong `package.json`; khuyến nghị dùng `Node.js 20` để khớp `Dockerfile` và CI).
- `pnpm >= 8.0.0` (workspace khoá `pnpm@8.12.0`).
- `Docker` và `Docker Compose` để chạy MySQL 8 (`:3306`) và Redis 7 (`:6379`) cục bộ.

Thực hiện lần lượt các bước sau tại thư mục gốc `vexeviet-be`:

1. Cài đặt phụ thuộc và tạo tệp biến môi trường từ tệp mẫu:

```bash
pnpm install
cp .env.example .env
```

2. Khởi động MySQL 8 và Redis 7 qua Docker, sau đó sinh Prisma Client, áp dụng migration và build các gói dùng chung:

```bash
pnpm docker:up
pnpm prisma:generate
pnpm prisma:deploy
pnpm dev:packages
```

3. Nạp dữ liệu mẫu (tuỳ chọn; chọn bộ cơ bản `db:seed` hoặc bộ 5.000 người dùng `db:seed:5k`) và lập chỉ mục vector cho Travel RAG nếu bạn đã cấu hình `GEMINI_API_KEY`:

```bash
pnpm db:seed:5k
pnpm rag:index
```

4. Khởi chạy đồng thời API Gateway (`:3000`) và 4 dịch vụ (`:3001-3004`):

```bash
pnpm dev:services
```

Nếu bạn muốn kiểm tra chế độ chạy hợp nhất giống môi trường production trên Render (toàn bộ dịch vụ nằm trong cùng một tiến trình Node.js), chạy `pnpm build` rồi chạy `pnpm start:unified`.

### Biến môi trường chính

Tệp `.env.example` và `render.yaml` chứa toàn bộ danh sách biến môi trường; bảng dưới đây tóm tắt các nhóm cần thiết khi cấu hình:

| Nhóm biến | Khoá chính | Bắt buộc | Công dụng |
| :--- | :--- | :--- | :--- |
| Cơ sở dữ liệu và cache | `DATABASE_URL`, `REDIS_URL` (`REDIS_HOST`, `REDIS_PORT`) | Có | Kết nối MySQL 8 / TiDB Cloud TLS và Redis 7 / Upstash TLS (`rediss://`). |
| Xác thực và giao tiếp nội bộ | `JWT_SECRET`, `BOOKING_SERVICE_INTERNAL_API_KEY` | Có | Ký JWT phiên đăng nhập và bảo vệ endpoint nội bộ `/confirm`, `/payment-failed` của `booking-service`. |
| Mạng và CORS | `PORT`, `TRUST_PROXY_HOPS`, `WEB_URL`, `CORS_ORIGINS`, `FRONTEND_PAYMENT_RESULT_URL` | Có | Cấu hình cổng Gateway (`3000`), số tầng proxy tin cậy cho rate limiter (đặt `1` sau reverse proxy, không đặt `true`) và nguồn gốc Frontend hợp lệ. |
| Kho ảnh CDN | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` | Bắt buộc trên production | Lưu ảnh đại diện, logo nhà xe và ảnh đội xe lên Cloudinary (hoặc đặt `IMAGE_STORAGE=local` khi phát triển cục bộ). |
| Thanh toán VNPay | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `VNPAY_RETURN_URL` | Khi bật VNPay | Thông số kết nối cổng thanh toán VNPay Sandbox hoặc Production. |
| Trợ lý du lịch Hybrid RAG | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `RAG_EMBEDDING_DIM`, `RAG_TOP_K` | Tuỳ chọn | Gọi Google Gemini (`gemini-4-hydrogen`) và nhúng vector (`gemini-embedding-001`, 768 chiều). Khi để trống, hệ thống tự fallback sang ước tính toán học và tìm kiếm từ khoá. |
| Khởi tạo container (`render.yaml`) | `RUN_MIGRATIONS`, `SEED_IF_EMPTY`, `WAIT_FOR_DB`, `WAIT_FOR_REDIS` | Tuỳ chọn | Điều khiển `docker-entrypoint.sh` tự chờ cơ sở dữ liệu, chạy `prisma migrate deploy` và nạp dữ liệu mẫu khi bảng `users` đang trống. |

## Chuẩn phản hồi lỗi và truy vết `X-Request-Id`

Middleware `createCorrelationMiddleware` trong `@vexeviet/common` tạo hoặc kế thừa mã `X-Request-Id` trên mọi request vào `api-gateway`, gắn vào header phản hồi, lưu qua `AsyncLocalStorage` cho logger và chuyển tiếp xuống các dịch vụ nội bộ. Khi xảy ra lỗi, mọi dịch vụ trả về một cấu trúc JSON đồng nhất:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Thông báo lỗi chi tiết",
    "details": []
  },
  "requestId": "9f82a1c0-4b1e-4d9a-8c2a-1d3e5f7a9b0c"
}
```

## Kiểm thử, hạ tầng triển khai và CI/CD

### Lệnh kiểm thử và vận hành

Workspace hiện có 13 tệp kiểm thử đơn vị cùng bộ kiểm thử tích hợp Postman và kiểm thử tải k6:

| Lệnh | Tác vụ thực thi |
| :--- | :--- |
| `pnpm lint` | Kiểm tra quy tắc ESLint toàn monorepo. |
| `pnpm type-check` | Kiểm tra kiểu tĩnh TypeScript trên toàn bộ workspace. |
| `pnpm test` | Chạy toàn bộ unit test qua Turborepo. |
| `pnpm test:integration` | Chạy bộ kiểm thử tích hợp API bằng Newman (`tests/integration/VeXeViet-API.postman_collection.json`). |
| `pnpm test:perf` | Chạy kịch bản kiểm thử tải bằng k6 (`tests/performance/k6/run-all.js`). |
| `pnpm docker:apps:up` | Dựng toàn bộ hạ tầng kèm các container ứng dụng qua Docker Compose. |
| `pnpm start:unified` | Chạy cả 4 dịch vụ và API Gateway trên cùng một tiến trình Node.js sau khi `pnpm build`. |

### Hạ tầng đám mây và quy trình CI/CD

| Thành phần | Dịch vụ và cấu hình thực tế |
| :--- | :--- |
| Môi trường chạy container | Render Docker Web Service tại vùng Singapore (`render.yaml`), build đa tầng từ `node:20-alpine` (`Dockerfile`) chạy chế độ unified phù hợp giới hạn 512 MB RAM, kết hợp workflow `.github/workflows/keep-alive.yml` ping `/health` mỗi 12 phút (tối đa 10 lần thử lại khi container khởi động nguội). |
| Cơ sở dữ liệu | TiDB Cloud Serverless (tương thích MySQL 8.0 qua kết nối TLS, quản lý pool kết nối và tự động thử lại trong `@vexeviet/database`). |
| Cache và khoá ghế | Upstash Redis qua giao thức `rediss://` hỗ trợ TLS SNI. |
| Kho ảnh đa phương tiện | Cloudinary CDN với tham số tối ưu tự động `f_auto,q_auto`. |
| Pipeline CI/CD (`.github/workflows/ci.yml`) | Chạy `lint`, `type-check` và `unit test` trên Node 20; quét bí mật bằng `Gitleaks`, kiểm tra Dockerfile bằng `Hadolint`, quét lỗ hổng CVE trên image và filesystem bằng `Trivy`; khi push lên nhánh `main` và vượt qua mọi bước kiểm tra, pipeline đẩy image `user-service` và `payment-service` lên `GHCR`. |

## Tài liệu chuyên sâu

Các đặc tả kiến trúc, vận hành và kiểm thử chi tiết nằm trong thư mục `docs/`:

- [Tổng quan tài liệu API và Postman](docs/api/README.md): hướng dẫn dùng Swagger UI, OpenAPI JSON và bộ sưu tập Postman.
- [Quy ước cổng và kiến trúc dịch vụ](docs/architecture/ARCHITECTURE-PORTS.md): phân bổ cổng nội bộ và luồng gọi giữa các dịch vụ.
- [ADR 001 - Chọn MySQL thay cho PostgreSQL](docs/architecture/adr/001-mysql-vs-postgresql.md): lý do lựa chọn hệ quản trị cơ sở dữ liệu và đánh đổi kỹ thuật.
- [Triển khai trên Kubernetes](docs/architecture/K8S-DEPLOYMENT.md): cấu hình manifest và quy trình vận hành cụm K8s.
- [Cloudinary, nạp dữ liệu 5.000 người dùng và deploy Cloud](docs/guides/CLOUD-MEDIA-SEEDING-DEPLOYMENT.md): hướng dẫn dựng kho ảnh, chạy `db:seed:5k` và triển khai trên hạ tầng miễn phí.
- [Khởi tạo dữ liệu mẫu cơ bản](docs/guides/DATABASE-SEEDING.md) và [Thiết lập cơ sở dữ liệu](docs/guides/DATABASE-SETUP.md): hướng dẫn cấu hình MySQL cục bộ và nạp dữ liệu phát triển.
- [Chuẩn xử lý lỗi](docs/guides/ERROR-HANDLING.md) và [Khắc phục sự cố thường gặp](docs/guides/TROUBLESHOOTING.md): quy ước mã lỗi và cách xử lý khi cài đặt cục bộ.
- [Kho mã nguồn Frontend (`vexeviet-fe`)](https://github.com/BenWork17/vexeviet-fe): ứng dụng hành khách `apps/web` và cổng quản trị `apps/admin`.
