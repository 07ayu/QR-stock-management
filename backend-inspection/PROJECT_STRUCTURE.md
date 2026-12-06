# Project Structure

> **Scope:** `server/` directory only. `node_modules/`, `dist/`, `.git/`, `coverage/` excluded.

---

## Complete Directory Tree

```
server/
├── .env                              # Environment variables (gitignored)
├── .gitignore                        # Standard NestJS gitignore
├── .prettierrc                       # Prettier config: singleQuote, trailingComma
├── nest-cli.json                     # NestJS CLI config: sourceRoot=src, deleteOutDir
├── oxlint.json                       # oxlint config: no-explicit-any off, no-floating-promises warn
├── package.json                      # Project manifest (ESM, NestJS 12)
├── package-lock.json                 # Lockfile
├── README.md                         # Blank NestJS scaffold README
├── tsconfig.json                     # TypeScript config (strict, ESM nodenext)
├── tsconfig.build.json               # Build config (excludes specs and tests)
├── tsconfig.build.tsbuildinfo        # Incremental build cache
├── vitest.config.ts                  # Unit test config (*.spec.ts)
├── vitest.config.e2e.ts              # E2E test config (*.e2e-spec.ts)
│
├── src/
│   ├── main.ts                       # Application bootstrap
│   ├── app.module.ts                 # Root module (TypeORM, ConfigModule)
│   ├── app.controller.ts             # GET / → "Hello World!" (scaffold only)
│   ├── app.controller.spec.ts        # Unit test for AppController
│   ├── app.service.ts                # AppService.getHello() (scaffold only)
│   │
│   ├── common/
│   │   └── enums.ts                  # UserRole, LocationType, InventoryItemStatus
│   │
│   ├── entities/                     # ⚠️ EMPTY DIRECTORY — no files inside
│   │
│   ├── users/
│   │   └── user.entity.ts            # User entity (id, email, passwordHash, role, fullName, isActive)
│   │
│   ├── categories/
│   │   └── category.entity.ts        # Category entity (id, name, description, isActive)
│   │
│   ├── products/
│   │   └── product.entity.ts         # Product entity (id, sku, name, description, category, defaultSellingPrice)
│   │
│   ├── locations/
│   │   └── location.entity.ts        # Location entity (id, code, name, type, address, isActive)
│   │
│   └── inventory/
│       └── inventory-item.entity.ts  # InventoryItem entity (id, itemCode, product, location, purchaseCost, etc.)
│
└── test/
    └── app.e2e-spec.ts               # Boilerplate e2e test: GET / → 200 "Hello World!"
```

---

## File-by-File Descriptions

### Configuration Files

| File | Description |
|------|-------------|
| `package.json` | NestJS 12 project, ESM (`"type":"module"`), Vitest test runner, oxlint linter. No auth or crypto packages. |
| `tsconfig.json` | Strict TypeScript, `module: nodenext`, `target: ES2023`, `emitDecoratorMetadata: true`, `strictPropertyInitialization: false` (required for TypeORM decorators). |
| `tsconfig.build.json` | Extends tsconfig.json, adds `rootDir: ./src`, excludes test/spec files. |
| `nest-cli.json` | Standard NestJS CLI config. `sourceRoot: src`, `deleteOutDir: true`. |
| `vitest.config.ts` | Vitest unit test config. Includes `vite-tsconfig-paths` for path aliasing. |
| `vitest.config.e2e.ts` | Vitest e2e test config. Targets `*.e2e-spec.ts`. |
| `.prettierrc` | `singleQuote: true`, `trailingComma: "all"`. |
| `oxlint.json` | Linting rules: `@typescript-eslint/no-explicit-any` off, `no-floating-promises` warning. |
| `.env` | Environment variable file. Contains: `NODE_ENV`, `PORT`, `CLIENT_URL`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE`. |
| `.gitignore` | Standard NestJS gitignore. Correctly excludes `.env` files and compiled output. |

### Source Files

| File | Status | Description |
|------|--------|-------------|
| `src/main.ts` | ✅ Implemented | Bootstrap: global `ValidationPipe`, Swagger setup at `/api/docs`, CORS with `CLIENT_URL` env var, listens on `PORT`. |
| `src/app.module.ts` | ✅ Implemented | Root module: `ConfigModule.forRoot()` global, `TypeOrmModule.forRootAsync()` with 5 entities registered, `synchronize: false`. |
| `src/app.controller.ts` | ⚠️ Scaffold | Single `GET /` → `getHello()`. No business logic. |
| `src/app.service.ts` | ⚠️ Scaffold | Returns `'Hello World!'`. No business logic. |
| `src/app.controller.spec.ts` | ⚠️ Scaffold | Tests `getHello()` returns `'Hello World!'`. |
| `src/common/enums.ts` | ✅ Implemented | Defines `UserRole`, `LocationType`, `InventoryItemStatus`. |
| `src/users/user.entity.ts` | ✅ Implemented | Full entity definition. |
| `src/categories/category.entity.ts` | ✅ Implemented | Full entity definition. |
| `src/products/product.entity.ts` | ✅ Implemented | Full entity definition. |
| `src/locations/location.entity.ts` | ✅ Implemented | Full entity definition. |
| `src/inventory/inventory-item.entity.ts` | ✅ Implemented | Full entity definition. |
| `test/app.e2e-spec.ts` | ⚠️ Scaffold | Tests `GET /` → 200. |

### Empty / Missing Directories

| Path | Status | Should Contain |
|------|--------|----------------|
| `src/entities/` | ⚠️ Empty | Unclear intent — entities are co-located with their domains (correct pattern) |
| `src/auth/` | ❌ Missing | Auth module, guard, JWT strategy, local strategy |
| `src/users/` | ⚠️ Entity only | Controller, service, module, DTOs |
| `src/categories/` | ⚠️ Entity only | Controller, service, module, DTOs |
| `src/products/` | ⚠️ Entity only | Controller, service, module, DTOs |
| `src/locations/` | ⚠️ Entity only | Controller, service, module, DTOs |
| `src/inventory/` | ⚠️ Entity only | Controller, service, module, DTOs |
| `src/sales/` | ❌ Missing | Sale entity, SaleItem entity, controller, service, module |
| `src/invoices/` | ❌ Missing | Invoice generation, WhatsApp delivery |
| `src/dashboard/` | ❌ Missing | Revenue and gross-profit analytics |
| `src/common/decorators/` | ❌ Missing | `@Roles()`, `@CurrentUser()` |
| `src/common/guards/` | ❌ Missing | `JwtAuthGuard`, `RolesGuard` |
| `src/common/filters/` | ❌ Missing | Global exception filter |
| `src/common/interceptors/` | ❌ Missing | Logging interceptor, transform interceptor |
| `src/migrations/` | ❌ Missing | All database migrations |
