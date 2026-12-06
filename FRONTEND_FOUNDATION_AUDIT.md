# FRONTEND FOUNDATION AUDIT
## Full Architecture, Security & Technical Integrity Assessment

**Project:** Stock Management PWA (Retail Clothing Business)  
**Audit Scope:** Entire React Frontend Client (`client/src/`)  
**Status:** COMPLETE (READ-ONLY AUDIT)  
**Date:** November 23, 2026  
**Auditor:** Senior Frontend Architect & Security Reviewer  

---

## 1. Executive Summary

This audit assesses the entire frontend foundation of the Stock Management PWA against production enterprise standards, security requirements, and the authoritative NestJS backend.

While the design foundation and OWNER Dashboard (Stage 9.1) established a modern visual language and clean KPI reporting, **critical architectural defects remain in the core application foundation**—particularly around authentication, JWT lifecycle, route guards, and transactional sale idempotency.

---

## 2. Verification of Previously Reported Critical Issues

| Reported Issue | Audit Verification | Source Evidence & Severity |
| :--- | :--- | :--- |
| **1. `AuthContext.tsx` has `isDemoMode = true`** | **CONFIRMED DEFECT** | `client/src/context/AuthContext.tsx:20`:  <br>`const isDemoMode = true; // Backend auth endpoints pending`<br>**Severity: CRITICAL.** The comment claims backend auth endpoints are pending, but `server/src/auth/auth.controller.ts:31` (`POST /auth/login`) is fully operational. |
| **2. Login uses hardcoded demo users instead of `POST /auth/login`** | **CONFIRMED DEFECT** | `client/src/context/AuthContext.tsx:42-52` & `LoginPage.tsx:24-40`:  <br>`login()` matches against `DEMO_USERS` or creates in-memory mock user objects (`usr_${Date.now()}`). It **never** dispatches a network request to `POST /auth/login`.<br>**Severity: CRITICAL.** |
| **3. JWT is not stored in `sm_auth_token`** | **CONFIRMED DEFECT** | Because `login()` in `AuthContext.tsx` never calls `POST /auth/login`, no JWT is ever received. Consequently, `localStorage.setItem('sm_auth_token', token)` is **never executed** on login. `sm_auth_token` remains empty.<br>**Severity: CRITICAL.** |
| **4. `App.tsx` lacks `ProtectedRoute` and `RoleGuard`** | **CONFIRMED DEFECT** | `client/src/App.tsx:55-70`:  <br>All routes (`/products`, `/categories`, `/users`, `/inventory`, `/transfers`, `/sales`, `/invoices`) are open child routes under `AppLayout`. There is no `<ProtectedRoute>` or `<RoleGuard>`. An unauthenticated user can directly access any URL path.<br>**Severity: HIGH.** |
| **5. Sales does not send an `Idempotency-Key`** | **CONFIRMED DEFECT** | `client/src/services/saleService.ts:132-144`:  <br>`recordSale()` sends a `POST /sales` request without setting the `Idempotency-Key` header. While the backend controller supports `@Headers('idempotency-key')` (`sales.controller.ts:48`), the client fails to provide it, leaving retail checkouts vulnerable to duplicate charging on network retries.<br>**Severity: HIGH.** |

---

## 3. Deep-Dive Audit Across 15 Foundation Dimensions

### 3.1 Authentication & JWT Lifecycle
- **Status:** **BROKEN (MOCK-ONLY)**
- **Findings:**
  - The client maintains an in-memory session in `AuthContext.tsx`.
  - When the client connects to a real backend with `JwtAuthGuard` active, every backend request to a protected endpoint returns `401 Unauthorized` because no `Authorization: Bearer <token>` header is present.
  - In `apiClient.ts:54-63`, a 401 response attempts to redirect to `/login`, but because `AuthContext` immediately falls back to `DEMO_USERS[0]`, an infinite authentication loop or silent fallback occurs.

### 3.2 Hardcoded Demo Authentication & Demo Mode
- **Status:** **DEFECTIVE / RISK**
- **Findings:**
  - `client/src/services/mockData.ts:11-33` contains hardcoded `DEMO_USERS` with legacy role names (`'admin'`, `'employee'`).
  - `LoginPage.tsx:33-40` contains "Quick Login" buttons that log in as `admin@stockmgmt.local` or `vikram.store@stockmgmt.local` without credentials.
  - This bypasses backend credential hashing (`bcrypt`) and backend account deactivation checks (`user.isActive`).

### 3.3 Token Storage & Session Restoration
- **Status:** **PARTIAL / DIVERGENT**
- **Findings:**
  - Storage key `sm_current_user` is read at startup (`AuthContext.tsx:8`), falling back to `DEMO_USERS[0]`.
  - Storage key `sm_auth_token` is checked by `apiClient.ts:42`, but because no login flow populates it, it is permanently null unless manually injected into browser DevTools.
  - There is no silent token refresh or expiration check (`exp` claim in JWT).

### 3.4 Protected Routes
- **Status:** **MISSING**
- **Findings:**
  - `App.tsx` renders `<Route path="/" element={<AppLayout />}>` without checking whether `user` exists in `AuthContext`.
  - If a user clears `localStorage`, navigating to `/inventory` or `/sales` directly still mounts the application shell.

### 3.5 Role Guards (`OWNER` vs `SALES_PERSON`)
- **Status:** **INCONSISTENT (IN-PAGE GUARDS ONLY)**
- **Findings:**
  - There is no router-level `RoleGuard`.
  - Pages implement ad-hoc in-component checks:
    - `DashboardPage.tsx:149`: Checks `if (!owner) return <CounterView />`. (Clean).
    - `UsersPage.tsx:153`: Checks `if (!canManage) return <EmptyState title="Access Restricted" />`. (Page mounts, but content is gated).
    - `TransfersPage.tsx`: Lacks an early return for non-owners, though the backend rejects transfers with `403`.
    - `ProductsPage.tsx:194`: Shows a warning badge `"Catalog Edit Restricted to Owner"`, but allows viewing.

### 3.6 Navigation Visibility & Direct URL Access
- **Status:** **PARTIALLY ENFORCED**
- **Findings:**
  - Desktop `Sidebar.tsx:48` flags `adminOnly: true` on `/transfers`, hiding it from `employee` in the navigation menu.
  - However, in `types/index.ts:167`, the role enum mixes `'admin'` / `'employee'` with `'OWNER'` / `'SALES_PERSON'`.
  - Direct URL access to `/transfers` by a `SALES_PERSON` is not blocked by the router.

### 3.7 API Client & Authentication Headers
- **Status:** **ADEQUATE ARCHITECTURE, STARVED OF TOKEN**
- **Findings:**
  - `client/src/services/apiClient.ts` provides a clean `apiRequest<T>()` wrapper with `API_BASE_URL` from `VITE_API_URL || '/api'`.
  - Sets `Authorization: Bearer ${token}` when `token` exists in `localStorage`.
  - Parses JSON or text, extracts backend error messages, and throws a typed `ApiError`.
  - **Flaw:** Because `login()` never saves `sm_auth_token`, requests are sent without headers, triggering 401 on real backends.

### 3.8 TanStack Query Configuration & Cache Invalidation
- **Status:** **GOOD**
- **Findings:**
  - React Query is utilized effectively across `DashboardPage`, `ProductsPage`, `CategoriesPage`, and `UsersPage`.
  - Mutations properly call `queryClient.invalidateQueries({ queryKey: [...] })` on success.
  - Dashboard previously had synchronous `setState` in `useEffect`, which was resolved in Stage 9.1 by migrating to `useQuery`.

### 3.9 API Error Handling & Feedback States
- **Status:** **GOOD**
- **Findings:**
  - Reusable components `LoadingState`, `EmptyState`, and `ErrorState` exist in `client/src/components/ui/FeedbackStates.tsx`.
  - Inline error banners render caught `(err as Error).message`.
  - **Limitation:** In multiple services (`productService.ts:55`, `inventoryService.ts:102`, `userService.ts:39`), `catch` blocks silently fall back to mock data arrays instead of propagating backend errors, masking backend connectivity failures from the user.

### 3.10 Form Validation & Duplicate Submission Prevention
- **Status:** **MODERATE**
- **Findings:**
  - `Button` supports `loading` spinner and `disabled` states during mutations (`Button.tsx:28`).
  - Basic field presence checks exist before mutating (`name.trim()`, `sku.trim()`).
  - **Defect:** No idempotency key is generated for sales checkout (`saleService.ts:132`). Fast double-tapping checkout on mobile could submit duplicate sales.

### 3.11 Role-Based Data Isolation
- **Status:** **VERIFIED ON DASHBOARD, RISKY IN LEGACY PAGES**
- **Findings:**
  - **Dashboard:** Strict isolation verified. `DashboardPage.tsx` sets `enabled: owner` on all analytics queries. `SALES_PERSON` view contains zero financial queries and zero margin metrics.
  - **Products:** `ProductsPage.tsx:269` contains a legacy column header `{canEdit && <th>Cost Price</th>}`. The backend `Product` entity has no cost price, but showing cost price column to anyone in products contradicts the data model (cost price belongs to inventory intake batches).

### 3.12 PWA Service Worker & API Caching Rules
- **Status:** **EXCELLENT**
- **Findings:**
  - `client/vite.config.ts:11-49` configures `vite-plugin-pwa` with `autoUpdate`.
  - `workbox.runtimeCaching` explicitly marks `/\/api\/.*/` as **`NetworkOnly`**.
  - `navigateFallbackDenylist: [/^\/api\//]` prevents the service worker from intercepting API calls with HTML fallbacks.
  - Offline mutations are explicitly blocked via `checkOnlineStatus()` in `apiClient.ts:23`.

### 3.13 Offline & Network Failure Handling
- **Status:** **SAFE & COMPLIANT**
- **Findings:**
  - Mutations check `navigator.onLine` and reject with:  
    `"An active internet connection is required to perform stock-changing actions. Offline stock mutations are disabled."`
  - Complies with retail business rule: no offline inventory mutations allowed.

### 3.14 Mobile Navigation & Application Shell
- **Status:** **FUNCTIONAL, NEEDS POLISH**
- **Findings:**
  - `MobileNav.tsx` provides bottom navigation with iPhone home indicator safe-area support (`env(safe-area-inset-bottom)`).
  - Floating center QR scanner button is prominent and touch-accessible.
  - **Limitation:** Mobile bottom navigation links `/`, `/inventory`, `/transfers`, `/sales`. It provides no direct links to `/products` or `/categories`; mobile users must open the hamburger sidebar from the top header to access them.

### 3.15 Shared Component Consistency
- **Status:** **SOLID (STAGE 9.1 FOUNDATION)**
- **Findings:**
  - `Button.tsx`, `Badge.tsx`, `Card.tsx`, `Input.tsx`, `Modal.tsx`, `FeedbackStates.tsx` are fully modernized with consistent design tokens.
  - **Limitation:** `Modal.tsx` does not yet natively support a mobile bottom sheet sliding drawer presentation on mobile viewports.

---

## 4. Prioritized Architectural Remediation Roadmap

To ensure the application functions reliably against the real backend, the following prioritized fixes are recommended:

### Priority 1: Connect Real Authentication & JWT Storage (CRITICAL)
1. In `AuthContext.tsx`, implement real `login(email, password)` that dispatches `POST /api/auth/login`.
2. On success, store `res.accessToken` in `localStorage.setItem('sm_auth_token', token)` and `res.user` in `sm_current_user`.
3. Set `isDemoMode = false` when running against a live backend.
4. On logout, remove both `sm_auth_token` and `sm_current_user`.
5. Update `LoginPage.tsx` form to submit real credentials to `POST /auth/login` (defaulting to seeded owner credentials: `owner@clothingstore.com` / `OwnerPassword123!`).

### Priority 2: Implement Route Guards (`ProtectedRoute` & `RoleGuard`) (HIGH)
1. Create `client/src/components/auth/ProtectedRoute.tsx` to redirect unauthenticated sessions to `/login`.
2. Create `client/src/components/auth/RoleGuard.tsx` to redirect non-owners away from `/transfers` and `/users`.
3. Wrap protected routes in `App.tsx`.

### Priority 3: Add Idempotency-Key to Sales Transactions (HIGH)
1. In `saleService.ts:recordSale()`, generate a UUIDv4 client idempotency key:
   ```ts
   const idempotencyKey = crypto.randomUUID();
   headers.set('Idempotency-Key', idempotencyKey);
   ```
2. Prevents accidental duplicate charges on mobile connection blips or double-taps.

### Priority 4: Remove Silent Mock Fallbacks in Services (MEDIUM)
1. In `productService.ts`, `inventoryService.ts`, `categoryService.ts`, and `userService.ts`, remove silent catch-block fallbacks to `mockData.ts` when authenticated with the backend, allowing React Query to surface genuine backend network or validation errors.

### Priority 5: Add Bottom-Sheet Mode to `Modal.tsx` for Stage 9.2 (MEDIUM)
1. Add a responsive drawer style to `Modal.tsx` (`sm:rounded-2xl max-sm:rounded-t-2xl max-sm:bottom-0 max-sm:fixed`) so mobile forms render as native bottom sheets.

---
*Frontend Foundation Audit finalized and verified against current client source code.*
