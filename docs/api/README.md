# VeXeViet API documentation

Reference guide for the VeXeViet Backend HTTP API exposed through `apps/api-gateway` (`http://localhost:3000` locally, `https://vexeviet-api-8752.onrender.com` on production). The live interactive specification served at `/api/docs` is the authoritative schema; this document summarizes gateway routing, authentication, rate limits, and the unified error envelope.

## Interactive specifications and collections

| Surface | Location | Purpose |
| :--- | :--- | :--- |
| Swagger UI | `http://localhost:3000/api/docs` | Interactive OpenAPI 3.0 explorer |
| OpenAPI JSON | `http://localhost:3000/api/docs.json` | Machine-readable OpenAPI 3.0 schema |
| Service registry | `http://localhost:3000/services` | Active gateway route prefixes and health endpoints |
| Postman collection | `tests/integration/VeXeViet-API.postman_collection.json` | End-to-end integration collection for Postman or Newman |
| Postman environment | `tests/integration/VeXeViet-API.postman_environment.json` | Local environment variables for the collection |

## Gateway route prefixes

The gateway (`apps/api-gateway/src/config/services.config.ts`) proxies all `/api/v1/*` traffic to four downstream services:

| Prefix | Downstream service | Main capabilities |
| :--- | :--- | :--- |
| `/health` | `api-gateway` | Process liveness and uptime check |
| `/api/v1/auth` | `user-service` | Registration, login, JWT refresh, logout, OTP verification, password reset |
| `/api/v1/users` | `user-service` | User profile management, admin user listing, operator profiles |
| `/api/v1/bus-templates` | `user-service` | Read-only catalog of physical bus seat layout templates |
| `/api/v1/uploads` | `user-service` | Avatar and operator vehicle photo uploads to Cloudinary |
| `/api/v1/audit-logs` | `user-service` | Audit trail queries (`ADMIN` and scoped `OPERATOR`) |
| `/api/v1/routes` | `route-service` | Route CRUD, operator own routes (`/my/routes`), 7-day lowest prices (`/min-prices`), admin listing |
| `/api/v1/search` | `route-service` | Redis-cached route search (`/routes`), popular routes (`/popular`), autocomplete (`/suggestions`) |
| `/api/v1/travel` | `route-service` | Hybrid RAG itinerary analysis (`/analyze`), Q&A (`/rag/ask`), status (`/rag/status`), admin reindex (`/rag/reindex`) |
| `/api/v1/seats` | `booking-service` | Seat availability, TTL seat holds (`/hold`, `/release`), maintenance blocks (`/admin/block`, `/admin/unblock`) |
| `/api/v1/bookings` | `booking-service` | Booking creation, multi-mode public lookup (`/lookup`), HMAC trip safety share (`/share-token`, `/shared/:token`), admin batch actions |
| `/api/v1/vouchers` | `booking-service` | Public promo listing (`/`) and discount validation (`/validate`) |
| `/api/v1/reviews` | `booking-service` | Passenger reviews and operator replies |
| `/api/v1/payments` | `payment-service` | VNPay and VietQR bank transfers, status checks, refunds, reconciliation (`/admin/reconciliation`), booking resync (`/admin/:paymentId/resync`) |
| `/api/v1/webhooks` | `payment-service` | External payment gateway IPN callbacks |

## Authentication and internal calls

Protected endpoints require a JWT Bearer token in the `Authorization` header:

```http
Authorization: Bearer <access_token>
```

Internal service-to-service endpoints on `booking-service` (`POST /api/v1/bookings/:id/confirm` and `POST /api/v1/bookings/:id/payment-failed`) require the `x-internal-api-key` header matching `BOOKING_SERVICE_INTERNAL_API_KEY`. When that environment variable is unset, the middleware fails closed.

## Request tracing and error envelope

The gateway and every service mount `createCorrelationMiddleware` (`packages/common/src/middlewares/correlation.middleware.ts`). The gateway generates or preserves `X-Request-Id`, returns it as a response header, forwards it downstream, and normalizes all error responses into one JSON shape:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": []
  },
  "requestId": "9f82a1c0-4b1e-4d9a-8c2a-1d3e5f7a9b0c"
}
```

| HTTP status | Meaning |
| :--- | :--- |
| `200` / `201` | Request succeeded or resource created |
| `400` | Validation error or malformed request payload |
| `401` | Missing, expired, or invalid JWT |
| `403` | Authenticated role lacks permission for the target resource |
| `404` | Resource not found |
| `409` | State conflict, such as seats already held or booked |
| `429` | Rate limit exceeded |
| `500` | Unexpected server error |

## Rate limiting

In `apps/api-gateway/src/app.ts`, the gateway enforces a per-IP rate limit of `100` requests per `60` seconds on `/api/v1/auth/*` and `/api/v1/travel/*`. When running behind a reverse proxy, set `TRUST_PROXY_HOPS` to the exact hop count (for example `1` on Render); never set it to `true`.

## Run the integration suite

Start the local stack and run the Newman collection from the repository root:

```bash
pnpm docker:up
pnpm dev:services
pnpm test:integration
```
