# Security Audit

> All findings are based on actual source code. No feature is assumed unless confirmed by code.

---

## Summary

The application is in an **early scaffolding stage**. The vast majority of security features are **not yet implemented**. The existing code is largely safe by omission (there is little code to attack), but several issues exist in the current files and many critical features are entirely absent.

---

## 1. Authentication

### JWT Implementation
| Check | Status | Detail |
|-------|--------|--------|
| `@nestjs/jwt` installed | ❌ **Missing** | Not in `package.json` |
| `@nestjs/passport` installed | ❌ **Missing** | Not in `package.json` |
| `passport-jwt` installed | ❌ **Missing** | Not in `package.json` |
| Auth module exists | ❌ **Missing** | No `src/auth/` directory |
| JWT strategy exists | ❌ **Missing** | No strategy file |
| Login endpoint exists | ❌ **Missing** | No `POST /api/auth/login` |
| JWT secret configured | ❌ **Missing** | `JWT_SECRET` not in `.env` |
| Token expiration configured | ❌ **Missing** | No config exists |
| Refresh token implementation | ❌ **Missing** | No implementation |

**Verdict: Authentication is 0% implemented.** The `addBearerAuth()` call in Swagger is a placeholder only.

---

### Password Hashing
| Check | Status | Detail |
|-------|--------|--------|
| `bcrypt` installed | ❌ **Missing** | Not in `package.json` |
| `argon2` installed | ❌ **Missing** | Not in `package.json` |
| Hash function used anywhere | ❌ **Missing** | No password hashing code exists |
| `password_hash` column exists | ✅ Present | Defined in `User` entity with `select: false` |

**Verdict:** The database column is correctly named `password_hash` and correctly uses `select: false` to prevent accidental exposure. However, **no hashing library is installed or used**. Any code that writes to this column would store plain text unless a hashing library is added first.

> [!CAUTION]
> Do not write any password-writing code until `bcrypt` or `argon2` is installed and integrated. Plain-text passwords in the database would be a critical vulnerability.

---

## 2. Authorization

### Role-Based Access Control (RBAC)
| Check | Status | Detail |
|-------|--------|--------|
| `@Roles()` decorator exists | ❌ **Missing** | No `src/common/decorators/` directory |
| `RolesGuard` exists | ❌ **Missing** | No guard files anywhere |
| `JwtAuthGuard` exists | ❌ **Missing** | No guard files anywhere |
| Guards registered globally | ❌ **Missing** | Nothing in `AppModule` providers |
| Role enum defined | ✅ Present | `UserRole.OWNER` and `UserRole.SALES_PERSON` in enums.ts |

**Verdict:** RBAC is 0% implemented. Currently any request to any existing endpoint is unauthenticated.

---

## 3. Input Validation

### Global Validation Pipe
| Check | Status | Detail |
|-------|--------|--------|
| `ValidationPipe` applied globally | ✅ **Implemented** | In `src/main.ts` |
| `whitelist: true` | ✅ **Set** | Strips undeclared properties |
| `forbidNonWhitelisted: true` | ✅ **Set** | Returns 400 for extra properties |
| `transform: true` | ✅ **Set** | Auto-transforms DTOs |
| DTOs with class-validator decorators | ❌ **Missing** | No DTO files exist |

**Verdict:** The validation infrastructure is correctly configured. However, there are **no DTOs** to validate yet.

---

## 4. SQL Injection Risk

| Check | Status | Detail |
|-------|--------|--------|
| TypeORM used | ✅ | Parameterized queries by default |
| Raw query usage | ❌ N/A | No queries exist yet |
| QueryBuilder usage | ❌ N/A | No queries exist yet |

**Verdict:** No SQL injection risk in current code because no queries exist. TypeORM's default behavior (entity repositories) uses parameterized queries, which protects against SQL injection. Future raw queries must be reviewed carefully.

---

## 5. Sensitive Information Exposure

### Environment Variables
| Variable | Configured | Notes |
|----------|-----------|-------|
| `NODE_ENV` | ✅ | Present in `.env` |
| `PORT` | ✅ | Present in `.env` |
| `CLIENT_URL` | ✅ | Present in `.env` (note: code has typo `CLIENT_URl`) |
| `DB_HOST` | ✅ | Present in `.env` |
| `DB_PORT` | ✅ | Present in `.env` |
| `DB_USERNAME` | ✅ | Present in `.env` |
| `DB_PASSWORD` | ✅ | Present in `.env` |
| `DB_DATABASE` | ✅ | Present in `.env` |
| `JWT_SECRET` | ❌ | **Missing from `.env`** — needed for auth |
| `JWT_EXPIRES_IN` | ❌ | **Missing from `.env`** |
| `WHATSAPP_API_KEY` | ❌ | **Missing** — needed for invoice delivery |

**`.gitignore` correctly excludes `.env` files.** Values are not exposed.

### Swagger Exposure
| Check | Status |
|-------|--------|
| Swagger accessible without auth | 🔴 **Yes** — `/api/docs` is fully public |
| Swagger disabled in production | ❌ Not implemented |
| `NODE_ENV` guard on Swagger | ❌ Not implemented |

> [!WARNING]
> Swagger UI at `/api/docs` is exposed publicly with no authentication. When real endpoints exist, this will expose the full API schema to anyone. Add a production guard: `if (process.env.NODE_ENV !== 'production') { SwaggerModule.setup(...) }` or protect with HTTP basic auth.

### Error Responses
| Check | Status |
|-------|--------|
| Global exception filter | ❌ **Missing** |
| Stack traces in responses | ⚠️ NestJS default: stack traces omitted in production, included in dev |
| Sensitive data in error messages | N/A — no business logic yet |

---

## 6. Transport Security

| Check | Status | Detail |
|-------|--------|--------|
| HTTPS enforcement | ❌ Not in app | Should be handled by reverse proxy (nginx/caddy) |
| CORS configured | ✅ Present | But has two bugs (see below) |
| CORS `credentials: true` | 🔴 **Bug** | Typo `Credential: true` — credentials NOT actually enabled |
| CORS origin env var | 🔴 **Bug** | `CLIENT_URl` typo — always falls back to `localhost:5173` |
| HSTS headers | ❌ Not configured | Should be set at reverse proxy level |
| Helmet (security headers) | ❌ Not installed | `@nestjs/helmet` not in dependencies |

---

## 7. Rate Limiting

| Check | Status |
|-------|--------|
| `@nestjs/throttler` installed | ❌ **Missing** |
| Rate limiting on login endpoint | ❌ **Missing** (endpoint doesn't exist) |
| Rate limiting globally | ❌ **Missing** |

> [!CAUTION]
> Without rate limiting on the login endpoint, the system will be vulnerable to brute-force attacks once authentication is implemented.

---

## 8. Transaction Handling

| Check | Status | Detail |
|-------|--------|--------|
| Database transactions used | ❌ N/A | No business logic exists |
| Inventory receive transaction | ❌ **Future risk** | Batch inserts must be transactional |
| Sale creation transaction | ❌ **Future risk** | Sale + SaleItems + status update must be atomic |
| Race condition on item sale | ❌ **Future risk** | Two concurrent sales of same item must be handled with optimistic locking or SELECT FOR UPDATE |

---

## 9. Duplicate/Concurrency Risks

| Scenario | Risk | Mitigation Needed |
|----------|------|-------------------|
| Two sales of same `InventoryItem` | 🔴 High | `item_code` UNIQUE prevents duplicate rows, but status change must be atomic. Use DB transaction + status check in one query. |
| Duplicate `item_code` on receive | 🟡 Medium | UNIQUE constraint on `item_code` will reject at DB level — handle gracefully |
| Duplicate `sku` on product create | 🟡 Medium | UNIQUE constraint on `sku` will reject at DB level — handle gracefully |

---

## 10. Existing Bugs in Current Code

| File | Line | Bug | Severity |
|------|------|-----|----------|
| `src/main.ts` | 35 | `Credential: true` → should be `credentials: true` | 🔴 High |
| `src/main.ts` | 34 | `process.env.CLIENT_URl` → should be `CLIENT_URL` (uppercase L) | 🔴 High |
| `src/main.ts` | 7 | `instrument: ObserveInstrument` passed to `NestFactory.create()` — `ObserveModule` is commented out but `ObserveInstrument` is still imported and passed | 🟡 Medium |

---

## Security Checklist for Implementation

Before going to production, the following security items must be verified:

- [ ] Install and configure `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`
- [ ] Install `bcrypt` or `argon2` for password hashing
- [ ] Implement `JwtStrategy` with proper secret from env
- [ ] Set token expiration (`JWT_EXPIRES_IN`)
- [ ] Implement `JwtAuthGuard` and apply globally (or per-route)
- [ ] Implement `RolesGuard` and `@Roles()` decorator
- [ ] Add `@nestjs/throttler` with rate limits on auth endpoints
- [ ] Add `helmet` for security headers
- [ ] Fix CORS typos (`credentials`, `CLIENT_URL`)
- [ ] Guard Swagger UI behind `NODE_ENV` check or basic auth
- [ ] Add `JWT_SECRET` to `.env` (and use strong random value in production)
- [ ] Add global exception filter that sanitizes error responses
- [ ] Wrap sale creation in database transaction
- [ ] Handle optimistic locking or pessimistic locking for inventory item status changes
