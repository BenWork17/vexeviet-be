<div align="center">
  <img src="https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/apps/web/public/icons/icon-512x512.svg" alt="Logo VeXeViet" width="84" height="84" />
  <h1>VeXeViet Backend</h1>
  <p>
    <strong>Kiến trúc Backend Microservices cho nền tảng đặt vé xe khách liên tỉnh, đối soát thanh toán và trợ lý du lịch Hybrid RAG AI.</strong>
  </p>
  <p>
    Monorepo Turborepo tách 4 dịch vụ nghiệp vụ TypeScript/Express (<code>user</code>, <code>route</code>, <code>booking</code>, <code>payment</code>) đứng sau cổng <code>api-gateway</code>, hỗ trợ chạy phân tán hoặc đóng gói hợp nhất trong một tiến trình Node.js cho container 512 MB RAM.
  </p>

  <p>
    <a href="https://github.com/BenWork17/vexeviet-be/actions/workflows/ci.yml"><img src="https://github.com/BenWork17/vexeviet-be/actions/workflows/ci.yml/badge.svg" alt="Backend CI & Security Scan" /></a>
    <a href="https://github.com/BenWork17/vexeviet-be/actions/workflows/keep-alive.yml"><img src="https://github.com/BenWork17/vexeviet-be/actions/workflows/keep-alive.yml/badge.svg" alt="Keep Render Backend Warm" /></a>
    <a href="https://vexeviet-api-8752.onrender.com/api/docs"><img src="https://img.shields.io/badge/OpenAPI_3.0-Swagger_UI-85EA2D?logo=swagger&logoColor=black" alt="OpenAPI Swagger UI" /></a>
    <img src="https://img.shields.io/badge/Node.js-20_Alpine-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
    <img src="https://img.shields.io/badge/TypeScript-5.3-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.3" />
    <img src="https://img.shields.io/badge/Prisma-5.7_MySQL-2D3748?logo=prisma&logoColor=white" alt="Prisma 5.7" />
    <img src="https://img.shields.io/badge/Docker-Render_Ready-2496ED?logo=docker&logoColor=white" alt="Docker Ready" />
  </p>

  <p>
    <a href="#tính-năng-chính">Tính năng</a> ·
    <a href="#demo-và-tài-liệu-api">Demo & API</a> ·
    <a href="#cài-đặt-nhanh">Cài đặt nhanh</a> ·
    <a href="#kiến-trúc-hệ-thống">Kiến trúc</a> ·
    <a href="#cơ-chế-bảo-mật">Bảo mật</a> ·
    <a href="#biên-dịch-và-kiểm-thử">Kiểm thử & CI</a> ·
    <a href="#khắc-phục-sự-cố">Sự cố</a>
  </p>
</div>

<p align="center">
  <img src="docs/screenshots/api-swagger.jpg" alt="Cổng tài liệu tương tác OpenAPI 3.0 Swagger UI của VeXeViet API" width="100%" />
  <br />
  <em>Tài liệu tương tác OpenAPI 3.0 (/api/docs) tại API Gateway: gom toàn bộ hợp đồng 4 microservices, kiểm thử trực tiếp với JWT Bearer và chuẩn mã truy vết X-Request-Id.</em>
</p>

---

## Tính năng chính

VeXeViet Backend cung cấp API hợp nhất cho hai ứng dụng web tại [vexeviet-fe](https://github.com/BenWork17/vexeviet-fe) với ranh giới miền rõ ràng giữa 4 dịch vụ và 3 gói dùng chung:

- **Cổng `api-gateway` và truy vết xuyên suốt `X-Request-Id`**: Định tuyến toàn bộ `/api/v1/*` sang 4 dịch vụ qua `http-proxy-middleware`, gắn mã tương quan `X-Request-Id` qua `AsyncLocalStorage`, chuẩn hoá cấu trúc JSON lỗi đồng nhất trên mọi dịch vụ và phục vụ đặc tả OpenAPI tại `/api/docs`.
- **Quản lý định danh, RBAC và kho ảnh CDN (`user-service`)**: Xác thực JWT (Access/Refresh Token), xác minh OTP, đặt lại mật khẩu, phân quyền 3 vai trò (`ADMIN`, `OPERATOR`, `CUSTOMER`), danh mục 7 mẫu sơ đồ xe (`bus-templates`), tải ảnh nhà xe lên Cloudinary CDN (`f_auto,q_auto`) và ghi nhật ký kiểm toán (`audit-logs`).
- **Tìm kiếm có Redis cache và Trợ lý du lịch Dual-Source Hybrid RAG (`route-service`)**: Quản lý tuyến xe, tìm kiếm hành trình lưu cache Redis, tính dải giá thấp nhất 7 ngày (`/routes/min-prices`) và cung cấp bộ API Travel AI (`/travel/analyze`, `/travel/rag/ask`, `/travel/rag/status`, `/travel/rag/reindex`) kết hợp Google Gemini (`gemini-4-hydrogen`), vector nhúng 768 chiều (`gemini-embedding-001`) trên bảng `TravelKnowledgeDoc` cùng cơ chế tự fallback khi thiếu khoá API.
- **Khoá giữ ghế theo thời hạn, mã giảm giá và chia sẻ chuyến đi (`booking-service`)**: Giữ ghế tạm thời bằng Redis TTL để tránh trùng chỗ, hỗ trợ nhà xe khoá/mở ghế bảo trì (`/seats/admin/block`), áp dụng mã giảm giá (`/vouchers/validate`), tra cứu vé công khai đa chế độ (`/bookings/lookup`), tạo liên kết chia sẻ hành trình ký HMAC-SHA256 không cần trạng thái (`/bookings/shared/:token`), thống kê dashboard và đánh giá nhà xe.
- **Thanh toán VNPay / VietQR và đối soát lệch trạng thái (`payment-service`)**: Khởi tạo giao dịch VNPay và chuyển khoản VietQR, xử lý IPN/webhook, hỗ trợ hoàn tiền (`ADMIN`), phát hiện đơn lệch trạng thái thanh toán (`/payments/admin/reconciliation`) và đồng bộ lại đơn vé qua endpoint nội bộ bảo vệ bằng `x-internal-api-key`.
- **Chế độ hợp nhất 1 tiến trình cho hạ tầng Cloud tiết kiệm RAM**: Tập lệnh `scripts/start-unified.js` khởi chạy đồng thời 4 microservices trên loopback (`:3001-3004`) và `api-gateway` (`0.0.0.0:$PORT`) trong cùng một tiến trình Node.js, làm ấm sẵn kết nối TLS tới TiDB Cloud và vận hành ổn định trong giới hạn 512 MB RAM của Render Free.

### Ma trận dịch vụ và định tuyến

| Dịch vụ | Cổng nội bộ | Tiền tố API qua Gateway | Kho dữ liệu / Tích hợp |
|---|---|---|---|
| **`api-gateway`** | `3000` | `/health`, `/services`, `/api/docs`, `/api/v1/*` | Proxy reverse, CORS, Rate Limiter, Swagger UI |
| **`user-service`** | `3001` | `/api/v1/auth`, `/users`, `/bus-templates`, `/uploads`, `/audit-logs` | Prisma MySQL, Redis, Cloudinary CDN |
| **`route-service`** | `3002` | `/api/v1/routes`, `/search`, `/travel` | Prisma MySQL (`TravelKnowledgeDoc`), Redis cache, Google Gemini |
| **`booking-service`** | `3003` | `/api/v1/bookings`, `/seats`, `/reviews`, `/vouchers` | Prisma MySQL, Redis TTL seat locks, HMAC-SHA256 share token |
| **`payment-service`** | `3004` | `/api/v1/payments`, `/webhooks` | Prisma MySQL, VNPay Sandbox/Prod, VietQR webhook, internal sync |

---

## Demo và tài liệu API

### Hệ thống trực tuyến

| Thành phần | Đường dẫn truy cập | Nền tảng vận hành |
|---|---|---|
| **API Gateway gốc** | https://vexeviet-api-8752.onrender.com | Render Docker (Singapore) |
| **Kiểm tra trạng thái (`/health`)** | https://vexeviet-api-8752.onrender.com/health | Express API Gateway |
| **OpenAPI 3.0 (Swagger UI)** | https://vexeviet-api-8752.onrender.com/api/docs | `swagger-ui-express` |
| **Đặc tả OpenAPI JSON** | https://vexeviet-api-8752.onrender.com/api/docs.json | Express API Gateway |
| **Ứng dụng hành khách (`vexeviet-fe`)** | https://vexere.phangiabao.cv (dự phòng: https://vexeviet-web.vercel.app) | Vercel |
| **Cổng quản trị & nhà xe (`vexeviet-fe`)** | https://admin-vexere.phangiabao.cv (dự phòng: https://vexeviet-admin.vercel.app) | Vercel |

### Tài khoản kiểm thử trên dữ liệu mẫu 5.000 người dùng

Tập lệnh `packages/database/prisma/seed-scale-5k.ts` nạp 5.000 người dùng (2 `ADMIN`, 25 `OPERATOR` gắn 69 ảnh thực tế trên Cloudinary từ `operator-media-manifest.json`, 4.973 `CUSTOMER`), 250 xe khách cùng dữ liệu tuyến, đơn đặt vé và thanh toán cả quá khứ lẫn tương lai.

| Vai trò | Email đăng nhập | Mật khẩu | Phạm vi quyền hạn |
|---|---|---|---|
| **Quản trị viên (`ADMIN`)** | `admin@vexeviet.com` | `Admin@123456` | Toàn quyền quản trị, đối soát thanh toán, hoàn tiền, xem audit logs |
| **Đối tác nhà xe (`OPERATOR`)** | `phuongtrang@vexeviet.com` | `Password@123` | Quản lý tuyến xe, khoá ghế bảo trì, đơn vé, doanh thu và ảnh của đơn vị |
| **Hành khách (`CUSTOMER`)** | `customer@vexeviet.com` | `Password@123` | Tìm chuyến, giữ ghế, đặt vé, chia sẻ hành trình và gửi đánh giá |

### Ứng dụng Frontend kết nối trực tiếp tới Backend

<table>
  <tr>
    <td width="33%" align="center">
      <img src="https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/docs/screenshots/web-search.jpg" alt="Tìm kiếm chuyến xe trên apps/web" />
      <br />
      <strong>Tìm kiếm chuyến xe (<code>apps/web</code>)</strong>
      <br />
      <sub>Tiêu thụ <code>/api/v1/search/routes</code> và <code>/routes/min-prices</code> có cache Redis.</sub>
    </td>
    <td width="33%" align="center">
      <img src="https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/docs/screenshots/admin-dashboard.jpg" alt="Dashboard quản trị ADMIN" />
      <br />
      <strong>Dashboard Quản trị (<code>ADMIN</code>)</strong>
      <br />
      <sub>Tổng hợp số liệu toàn sàn từ <code>/bookings/admin/dashboard</code> và <code>/payments/admin/summary</code>.</sub>
    </td>
    <td width="33%" align="center">
      <img src="https://raw.githubusercontent.com/BenWork17/vexeviet-fe/main/docs/screenshots/operator-dashboard.jpg" alt="Dashboard đối tác nhà xe OPERATOR" />
      <br />
      <strong>Dashboard Nhà xe (<code>OPERATOR</code>)</strong>
      <br />
      <sub>Phân quyền phạm vi tự động theo <code>operatorId</code> trong JWT tại tầng service.</sub>
    </td>
  </tr>
</table>

---

## Cài đặt nhanh

Bạn cần chuẩn bị **Node.js `>= 18.0.0`** (khuyến nghị **Node.js 20** để khớp CI và `Dockerfile`), **pnpm `>= 8.0.0`** (`pnpm@8.12.0`) và **Docker / Docker Compose** để chạy MySQL 8 (`:3306`) cùng Redis 7 (`:6379`).

1. Cài đặt phụ thuộc và tạo tệp biến môi trường từ tệp mẫu:
   ```bash
   pnpm install
   cp .env.example .env
   ```
2. Khởi động MySQL 8 và Redis 7, sinh Prisma Client, áp dụng 10 migration và biên dịch 3 gói dùng chung:
   ```bash
   pnpm docker:up
   pnpm prisma:generate
   pnpm prisma:deploy
   pnpm dev:packages
   ```
3. Nạp dữ liệu mẫu (tuỳ chọn: `pnpm db:seed` cho bộ gọn hoặc `pnpm db:seed:5k` cho bộ 5.000 người dùng) và lập chỉ mục vector RAG nếu bạn đã điền `GEMINI_API_KEY`:
   ```bash
   pnpm db:seed:5k
   pnpm rag:index
   ```
4. Khởi chạy đồng thời API Gateway (`:3000`) và 4 microservices (`:3001-3004`):
   ```bash
   pnpm dev:services
   ```
   Nếu bạn muốn chạy thử chế độ đóng gói một tiến trình giống Render, chạy `pnpm build` rồi chạy `pnpm start:unified`.

### Bảng biến môi trường chính

| Nhóm biến | Khoá chính | Bắt buộc | Công dụng |
|---|---|---|---|
| **Cơ sở dữ liệu & Cache** | `DATABASE_URL`, `REDIS_URL` (`REDIS_HOST`, `REDIS_PORT`) | Có | Kết nối MySQL 8 / TiDB Cloud TLS và Redis 7 / Upstash TLS (`rediss://`) |
| **Xác thực & Nội bộ** | `JWT_SECRET`, `BOOKING_SERVICE_INTERNAL_API_KEY` | Có | Ký JWT phiên đăng nhập và bảo vệ endpoint nội bộ `/confirm`, `/payment-failed` |
| **Mạng & Proxy** | `PORT`, `TRUST_PROXY_HOPS`, `WEB_URL`, `CORS_ORIGINS`, `FRONTEND_PAYMENT_RESULT_URL` | Có | Cấu hình cổng Gateway, số tầng reverse proxy cho rate limiter (không đặt `true`) và CORS |
| **Kho ảnh CDN** | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` | Production | Lưu ảnh người dùng và 25 nhà xe trên Cloudinary (hoặc đặt `IMAGE_STORAGE=local` ở máy cục bộ) |
| **Thanh toán VNPay** | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `VNPAY_RETURN_URL` | Khi bật VNPay | Thông số kết nối cổng thanh toán VNPay Sandbox hoặc Production |
| **Travel Hybrid RAG AI** | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `RAG_EMBEDDING_DIM`, `RAG_TOP_K` | Tuỳ chọn | Gọi Gemini (`gemini-4-hydrogen`) và nhúng 768 chiều (`gemini-embedding-001`); tự fallback khi trống |
| **Khởi tạo Container** | `RUN_MIGRATIONS`, `SEED_IF_EMPTY`, `WAIT_FOR_DB`, `WAIT_FOR_REDIS` | Tuỳ chọn | Điều khiển `docker-entrypoint.sh` tự chờ cơ sở dữ liệu, chạy migration và seed khi bảng `users` trống |

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
  subgraph CLIENTS["Frontend Clients"]
    WEB["apps/web (:8081)"]
    ADMIN["apps/admin (:8082)"]
  end

  subgraph BE["VeXeViet Backend (Microservices hoặc Unified Node Process)"]
    GW["api-gateway (:3000)\nCORS | Rate Limit | OpenAPI | X-Request-Id"]
    USER["user-service (:3001)\nAuth JWT | RBAC | Templates | Uploads | Audit"]
    ROUTE["route-service (:3002)\nRoutes | Search Cache | Travel Hybrid RAG"]
    BOOK["booking-service (:3003)\nSeats TTL | Bookings | Vouchers | HMAC Share"]
    PAY["payment-service (:3004)\nVNPay | VietQR | IPN | Reconciliation"]
  end

  subgraph INFRA["Dữ liệu & Hạ tầng Đám mây"]
    DB[("MySQL 8 / TiDB Cloud TLS\nPrisma: 14 models, 10 migrations")]
    RD[("Redis 7 / Upstash TLS\nSearch cache & Seat locks")]
    EXT["Cloudinary CDN | VNPay | Google Gemini"]
  end

  WEB --> GW
  ADMIN --> GW
  GW --> USER
  GW --> ROUTE
  GW --> BOOK
  GW --> PAY
  PAY -. "x-internal-api-key (fail-closed)" .-> BOOK
  USER --> DB
  ROUTE --> DB
  BOOK --> DB
  PAY --> DB
  ROUTE --> RD
  BOOK --> RD
  USER --> EXT
  ROUTE --> EXT
  PAY --> EXT
```

### Chuẩn phản hồi lỗi và truy vết `X-Request-Id`

Middleware `createCorrelationMiddleware` trong `@vexeviet/common` tạo hoặc kế thừa `X-Request-Id` trên mọi request đi qua `api-gateway`, gắn vào header phản hồi, đẩy vào `AsyncLocalStorage` cho logger và chuyển tiếp tới dịch vụ đích. Toàn bộ dịch vụ trả về một cấu trúc JSON lỗi đồng nhất:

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

---

## Cơ chế bảo mật

| Bề mặt | Cơ chế bảo vệ đang áp dụng |
|---|---|
| **Phân quyền RBAC và cách ly dữ liệu nhà xe** | Mọi endpoint bảo vệ xác thực JWT Bearer (`authMiddleware`) kết hợp kiểm tra vai trò (`adminOnly`, `operatorOrAdmin`). Với vai trò `OPERATOR`, các truy vấn tuyến xe, khoá ghế bảo trì, danh sách đơn vé và thống kê dashboard đều suy diễn `operatorId` trực tiếp từ token trong tầng service, không cho phép mở rộng phạm vi qua query string. |
| **Giao tiếp nội bộ fail-closed** | Các endpoint cập nhật trạng thái đơn vé sau thanh toán (`POST /api/v1/bookings/:id/confirm`, `/payment-failed`) yêu cầu header `x-internal-api-key` khớp `BOOKING_SERVICE_INTERNAL_API_KEY`; nếu biến môi trường chưa khai báo, middleware từ chối toàn bộ request. |
| **Giới hạn tần suất và chống giả mạo IP** | `api-gateway` áp dụng rate limit `100` request/phút cho `/api/v1/auth/*` và `/api/v1/travel/*`. Số tầng proxy tin cậy cấu hình rõ bằng số nguyên qua `TRUST_PROXY_HOPS` (mặc định tắt, đặt `1` trên Render, tuyệt đối không bật `true` để ngăn giả mạo `X-Forwarded-For`). |
| **Chống lộ tài khoản & liên kết chia sẻ ký HMAC** | `POST /api/v1/auth/forgot-password` luôn trả HTTP `200` đồng nhất dù email có tồn tại hay không. Liên kết chia sẻ hành trình công khai (`/api/v1/bookings/shared/:token`) xác thực bằng chữ ký HMAC-SHA256 kèm thời hạn hết hiệu lực. |
| **Kiểm tra đầu vào và bảo mật CI/CD** | Toàn bộ payload request và biến môi trường được kiểm tra bằng Zod; truy vấn dùng Prisma tham số hoá. Pipeline `.github/workflows/ci.yml` chạy với quyền `contents: read`, quét bí mật lịch sử bằng `Gitleaks`, kiểm tra `Dockerfile` bằng `Hadolint` (container chạy non-root `USER app`) và quét lỗ hổng CVE bằng `Trivy` trước khi đẩy image lên `GHCR`. |

---

## Cấu trúc dự án

```text
vexeviet-be/
├── apps/
│   └── api-gateway/                 # (:3000) Proxy /api/v1/*, CORS, rate limit, OpenAPI (/api/docs)
├── services/
│   ├── user-service/                # (:3001) Auth JWT/OTP, người dùng, nhà xe, mẫu xe, Cloudinary, audit logs
│   ├── route-service/               # (:3002) Tuyến xe, tìm kiếm Redis cache, Travel Hybrid RAG AI
│   ├── booking-service/             # (:3003) Giữ ghế TTL, khoá bảo trì, đặt vé, voucher, chia sẻ HMAC, review
│   └── payment-service/             # (:3004) VNPay, VietQR, IPN/webhook, hoàn tiền và đối soát lệch trạng thái
├── packages/
│   ├── config/                      # (@vexeviet/config) Xác thực biến môi trường bằng Zod và chuẩn hoá URL
│   ├── common/                      # (@vexeviet/common) AppError, correlation middleware, logger, Redis TLS
│   └── database/                    # (@vexeviet/database) Prisma schema (14 models), 10 migrations, seed scripts
├── scripts/
│   ├── start-unified.js             # Khởi chạy đủ 4 microservices và API Gateway trên 1 tiến trình Node.js
│   ├── harvest-operator-images.mjs  # Dựng và tải 69 ảnh thực tế của 25 nhà xe lên Cloudinary CDN
│   └── ...                          # Script build Docker image, migrate và thiết lập Kubernetes
├── .github/workflows/
│   ├── ci.yml                       # CI: lint, type-check, unit test, Gitleaks, Hadolint, Trivy, GHCR publish
│   └── keep-alive.yml               # Ping /health mỗi 12 phút (tối đa 10 lần thử lại khi Render khởi động nguội)
├── docs/                            # Đặc tả API, kiến trúc cổng, ADR, K8s và hướng dẫn triển khai Cloud
├── tests/                           # Bộ kiểm thử tích hợp Postman (Newman) và kiểm thử tải k6
├── Dockerfile                       # Multi-stage node:20-alpine, chạy non-root USER app, HEALTHCHECK /health
└── render.yaml                      # Render Blueprint triển khai tự động tại vùng Singapore
```

---

## Biên dịch và kiểm thử

Workspace hiện có **13 tệp kiểm thử đơn vị**, bộ kiểm thử tích hợp Postman (Newman) và bộ kiểm thử tải k6:

1. Kiểm tra lint tĩnh, kiểu TypeScript và chạy toàn bộ unit test:
   ```bash
   pnpm lint
   pnpm type-check
   pnpm test
   ```
2. Chạy kiểm thử tích hợp API qua Newman (yêu cầu các dịch vụ cục bộ đang chạy):
   ```bash
   pnpm test:integration
   ```
3. Chạy kịch bản kiểm thử tải với k6 (hỗ trợ chạy riêng `test:perf:health`, `test:perf:auth`, `test:perf:search`, `test:perf:booking`):
   ```bash
   pnpm test:perf
   ```
4. Đóng gói và chạy thử toàn bộ ngăn xếp bằng Docker Compose:
   ```bash
   pnpm docker:apps:up
   ```

### Hạ tầng đám mây và quy trình CI/CD

| Thành phần | Dịch vụ và cấu hình thực tế |
|---|---|
| **Compute Container** | Render Docker Web Service tại vùng Singapore (`render.yaml`), chạy `Dockerfile` multi-stage (`node:20-alpine`, `scripts/start-unified.js`) kèm lịch ping `keep-alive.yml` mỗi 12 phút (10 lần thử lại, cách nhau 10 giây). |
| **Cơ sở dữ liệu** | TiDB Cloud Serverless (tương thích MySQL 8.0 qua TLS, tự làm ấm kết nối khi khởi động). |
| **Cache & Khoá ghế** | Upstash Redis qua giao thức `rediss://` hỗ trợ TLS SNI. |
| **Kho ảnh CDN** | Cloudinary với tham số tự động tối ưu định dạng và dung lượng `f_auto,q_auto`. |
| **CI/CD & Container Registry** | GitHub Actions (`ci.yml`) chạy `quality` (lint, type-check, test) + `security` (Gitleaks, Hadolint, Trivy image & fs) rồi xuất bản image `user-service` và `payment-service` lên `GHCR` khi push lên `main`. |

---

## Khắc phục sự cố

<details>
<summary><strong>Dịch vụ khởi động báo lỗi kết nối MySQL hoặc thiếu Prisma Client</strong></summary>

1. Kiểm tra container MySQL 8 và Redis 7 đã khởi chạy bằng `pnpm docker:up` và đối chiếu `DATABASE_URL` trong `.env`.
2. Chạy tuần tự `pnpm prisma:generate`, `pnpm prisma:deploy` và `pnpm dev:packages` trước khi gọi `pnpm dev:services`.

</details>

<details>
<summary><strong>Thanh toán xong nhưng đơn vé vẫn ở trạng thái <code>PENDING</code></strong></summary>

1. Kiểm tra biến `BOOKING_SERVICE_INTERNAL_API_KEY` giống hệt nhau giữa `payment-service` và `booking-service` (middleware nội bộ chạy fail-closed khi biến này trống).
2. Với tài khoản `ADMIN`, mở mục đối soát (`GET /api/v1/payments/admin/reconciliation`) và kích hoạt đồng bộ lại đơn vé qua `POST /api/v1/payments/admin/:paymentId/resync`.

</details>

<details>
<summary><strong>Tải ảnh nhà xe báo lỗi thiếu cấu hình Cloudinary ở môi trường cục bộ</strong></summary>

1. Nếu bạn không dùng tài khoản Cloudinary khi phát triển dưới máy cá nhân, đặt `IMAGE_STORAGE=local` trong `.env` để lưu tạm vào thư mục `uploads/`.
2. Trên môi trường production (Render), cần khai báo đầy đủ `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET`.

</details>

<details>
<summary><strong>Travel AI không dùng Gemini mà trả lời theo chế độ fallback</strong></summary>

1. Kiểm tra `GEMINI_API_KEY` đã khai báo trong `.env` và kiểm tra trạng thái chỉ mục tại `GET /api/v1/travel/rag/status`.
2. Chạy `pnpm rag:index` (hoặc gọi `POST /api/v1/travel/rag/reindex` bằng tài khoản `ADMIN`) để nạp lại vector 768 chiều vào bảng `TravelKnowledgeDoc`.

</details>

---

## Tài liệu chuyên sâu và đóng góp

- [Tổng quan tài liệu API và Postman](docs/api/README.md) · [Kiến trúc cổng dịch vụ](docs/architecture/ARCHITECTURE-PORTS.md) · [ADR 001 - Chọn MySQL thay PostgreSQL](docs/architecture/adr/001-mysql-vs-postgresql.md) · [Triển khai Kubernetes](docs/architecture/K8S-DEPLOYMENT.md) · [Cloudinary, seed 5.000 người dùng và deploy Cloud](docs/guides/CLOUD-MEDIA-SEEDING-DEPLOYMENT.md) · [Thiết lập cơ sở dữ liệu](docs/guides/DATABASE-SETUP.md) · [Chuẩn xử lý lỗi](docs/guides/ERROR-HANDLING.md) · [Khắc phục sự cố](docs/guides/TROUBLESHOOTING.md) · [Kho mã nguồn Frontend (`vexeviet-fe`)](https://github.com/BenWork17/vexeviet-fe)

Dự án áp dụng quy trình **GitHub Flow**:

1. Tách nhánh mới từ `main` (`feat/...`, `fix/...`, `docs/...`), giữ tên nhánh và tiêu đề commit bằng ASCII theo chuẩn Conventional Commits.
2. Chạy đầy đủ `pnpm lint`, `pnpm type-check` và `pnpm test` cục bộ trước khi mở Pull Request.
3. Chờ toàn bộ job `quality` và `security` (Gitleaks, Hadolint, Trivy) trên GitHub Actions báo xanh trước khi merge vào `main`.
