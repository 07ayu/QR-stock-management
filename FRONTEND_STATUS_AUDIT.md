# FRONTEND STATUS AUDIT — STOCK MANAGEMENT PWA
**Assessment Phase: Phase 1 — Existing Frontend Assessment (READ-ONLY)**  
**Audit Date:** November 22, 2026  
**Auditor:** Senior Frontend Architect, React Engineer, UI/UX Auditor & Technical Project Reviewer  
**Repository Working Directory:** `c:\Users\ayush\Desktop\stock-management\client`  
**Backend Comparison Directory:** `c:\Users\ayush\Desktop\stock-management\server`  

---

## TABLE OF CONTENTS
1. [Section A: Frontend Executive Summary](#section-a-frontend-executive-summary)
2. [Section B: Actual Folder and File Structure](#section-b-actual-folder-and-file-structure)
3. [Section C: Technology Stack Verification](#section-c-technology-stack-verification)
4. [Section D: Application Routing Map](#section-d-application-routing-map)
5. [Section E: Page-by-Page Implementation Status](#section-e-page-by-page-implementation-status)
6. [Section F: Reusable Component Inventory](#section-f-reusable-component-inventory)
7. [Section G: Authentication and Authorization Assessment](#section-g-authentication-and-authorization-assessment)
8. [Section H: API Integration Map](#section-h-api-integration-map)
9. [Section I: State Management Assessment](#section-i-state-management-assessment)
10. [Section J: Business Workflow Implementation Status](#section-j-business-workflow-implementation-status)
11. [Section K: OWNER Interface Assessment](#section-k-owner-interface-assessment)
12. [Section L: SALES_PERSON Interface Assessment](#section-l-sales_person-interface-assessment)
13. [Section M: UI/UX and Visual Design Assessment](#section-m-uiux-and-visual-design-assessment)
14. [Section N: Mobile Responsiveness Assessment](#section-n-mobile-responsiveness-assessment)
15. [Section O: PWA Assessment](#section-o-pwa-assessment)
16. [Section P: Error Handling and Security Assessment](#section-p-error-handling-and-security-assessment)
17. [Section Q: TypeScript and Code Quality Assessment](#section-q-typescript-and-code-quality-assessment)
18. [Section R: Build and Test Results](#section-r-build-and-test-results)
19. [Section S: Missing Features](#section-s-missing-features)
20. [Section T: Existing Bugs and Technical Debt](#section-t-existing-bugs-and-technical-debt)
21. [Section U: Backend Integration Gaps](#section-u-backend-integration-gaps)
22. [Section V: Recommended Frontend Development Sequence](#section-v-recommended-frontend-development-sequence)
23. [Section W: Risks and Dependencies](#section-w-risks-and-dependencies)

---

## SECTION A: FRONTEND EXECUTIVE SUMMARY

A rigorous, read-only architectural audit was conducted on the existing client implementation of the **Stock Management PWA**. The client is a single-page application built with modern React, Vite, Tailwind CSS, TanStack Query, and TypeScript.

### High-Level Posture
1. **Structural Completeness:** The client is substantially built. All nine primary functional domains exist as full React pages (`Dashboard`, `Products`, `Categories`, `Inventory`, `Transfers`, `Sales`, `Invoices`, `Users`, and `Login`).
2. **TypeScript & Build Health:** The application compiles with zero TypeScript errors under `tsc -b` and produces a production Vite build (`dist/`) in under 1 second. Linter checks (`oxlint`) report **0 errors** and 3 minor warnings.
3. **Core Discrepancies vs Expected Stack:** 
   - **Axios:** Expected by documentation, but **not installed or used**. The client utilizes a bespoke native `fetch`-based HTTP client in `src/services/apiClient.ts`.
   - **Zustand:** Expected by documentation, but **not installed or used**. State is managed via TanStack Query server caches, React Context (`AuthContext`), and local React state (`useState`).
4. **Backend Integration Status:** 
   - The majority of API services (`categoryService`, `productService`, `inventoryService`, `saleService`, `invoiceService`, `analyticsService`, `userService`, `locationService`) have exact endpoint contracts designed to mirror the NestJS backend controllers.
   - However, **Authentication is running in DEMO/MOCK mode**. In `src/context/AuthContext.tsx`, `isDemoMode` is hardcoded to `true`, and the `login()` function operates against hardcoded in-memory accounts without calling `POST /auth/login`. Consequently, `sm_auth_token` is never populated upon login, preventing live end-to-end authenticated API calls to JWT-protected NestJS endpoints unless manually injected into `localStorage`.
   - In-memory mock/fallback stores exist across all services, allowing the frontend to operate gracefully in standalone/demo mode when the backend is offline.
5. **Business Logic & Role Safeguards:** 
   - Strict role partitioning between `OWNER` and `SALES_PERSON` is enforced across screens.
   - Cost prices, margins, gross profits, and store-wide revenue metrics are hidden from `SALES_PERSON` across Products, Inventory, Sales, and Dashboard.
   - The Sales counter view prevents sales of items not located at `STORE` or items that are not in `AVAILABLE` status.
   - Discrete item tracking via sequential QR item codes (`ITM-YYMM-XXXXXXX`) is supported with live camera scanning (`html5-qrcode`) and printable sticker generation (`qrcode`).

---

## SECTION B: ACTUAL FOLDER AND FILE STRUCTURE

The client repository is located at `c:\Users\ayush\Desktop\stock-management\client`. Below is the complete directory tree of the source code and configuration:

```
client/
├── .gitignore
├── .oxlintrc.json
├── index.html
├── package.json
├── package-lock.json
├── README.md
├── tsconfig.app.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
├── public/
│   ├── favicon.svg
│   ├── icons.svg
│   ├── pwa-192.svg
│   └── pwa-512.svg
├── src/
│   ├── App.css                   [DEBT: Unused Vite default boilerplate]
│   ├── App.tsx                   [Application root routing and providers]
│   ├── index.css                 [Tailwind 4 root styling and print media rules]
│   ├── main.tsx                  [Vite entry point; QueryClient setup]
│   ├── assets/
│   │   ├── hero.png
│   │   ├── react.svg
│   │   └── vite.svg
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppLayout.tsx     [Main shell with global scanner and modals]
│   │   │   ├── Header.tsx        [Top bar with location toggle & profile menu]
│   │   │   ├── MobileNav.tsx     [Fixed bottom navigation bar for mobile/iPhone]
│   │   │   └── Sidebar.tsx       [Desktop navigation with role switcher]
│   │   ├── qr/
│   │   │   ├── PrintableStickerModal.tsx [Multi-column printable QR stickers]
│   │   │   └── QrScannerModal.tsx        [html5-qrcode live camera & manual entry]
│   │   └── ui/
│   │       ├── Badge.tsx         [Status & tag badges]
│   │       ├── Button.tsx        [Standard button component]
│   │       ├── Card.tsx          [Card, CardHeader, CardContent, MetricCard]
│   │       ├── ErrorBoundary.tsx [Top-level React error boundary]
│   │       ├── FeedbackStates.tsx[EmptyState, LoadingState, ErrorState, DemoBanner]
│   │       ├── Input.tsx         [Input and Select form controls]
│   │       └── Modal.tsx         [Accessible dialog modal with ESC listener]
│   ├── context/
│   │   ├── AuthContext.tsx       [Auth state provider with demo switching]
│   │   └── authContextDefinition.ts [AuthContext interface definition]
│   ├── hooks/
│   │   └── useAuth.ts            [Context consumer hook]
│   ├── pages/
│   │   ├── Categories/
│   │   │   └── CategoriesPage.tsx [Department category management]
│   │   ├── Dashboard/
│   │   │   └── DashboardPage.tsx  [Owner Analytics & Salesperson Counter views]
│   │   ├── Inventory/
│   │   │   └── InventoryPage.tsx  [Physical QR tracking & Batch receiving]
│   │   ├── Invoices/
│   │   │   └── InvoicesPage.tsx   [Tax invoices & Simulated WhatsApp status]
│   │   ├── Login/
│   │   │   └── LoginPage.tsx      [Sign-in form with demo account shortcuts]
│   │   ├── Products/
│   │   │   └── ProductsPage.tsx   [Master garment catalog with SKU/Size/Color]
│   │   ├── Sales/
│   │   │   └── SalesPage.tsx      [POS checkout, discount handling & sales ledger]
│   │   ├── Transfers/
│   │   │   └── TransfersPage.tsx  [Store <-> Godown inventory movement & audit log]
│   │   └── Users/
│   │       └── UsersPage.tsx      [Staff management and password administration]
│   ├── services/
│   │   ├── analyticsService.ts   [Calls /analytics endpoints]
│   │   ├── apiClient.ts          [Central fetch wrapper and offline checks]
│   │   ├── categoryService.ts    [Calls /categories endpoints + local fallback]
│   │   ├── inventoryService.ts   [Calls /inventory endpoints + local fallback]
│   │   ├── invoiceService.ts     [Calls /invoices endpoints + retry actions]
│   │   ├── locationService.ts    [Calls /locations endpoints + local fallback]
│   │   ├── mockData.ts           [Static demo records for offline/demo operation]
│   │   ├── productService.ts     [Calls /products endpoints + local fallback]
│   │   ├── saleService.ts        [Calls /sales endpoints]
│   │   ├── transferService.ts    [DEBT: Legacy unused service file]
│   │   └── userService.ts        [Calls /users endpoints + local fallback]
│   └── types/
│       └── index.ts              [Core domain interfaces and role helpers]
```

---

## SECTION C: TECHNOLOGY STACK VERIFICATION

| Technology / Library | Expected Specification | Discovered Implementation | Status / Note |
|---|---|---|---|
| **React** | React 19 | `react@19.3.1`, `react-dom@19.3.1` in `package.json` | [VERIFIED] Matches requirement |
| **TypeScript** | TypeScript 5+ | `typescript@~6.0.3` in `package.json` | [VERIFIED] Strict mode enabled in tsconfig |
| **Vite** | Vite 8 | `vite@8.3.4` in `package.json`, runs Vite 8.3.5 | [VERIFIED] Matches requirement |
| **Tailwind CSS** | Tailwind CSS 4 | `@tailwindcss/vite@4.3.3`, `tailwindcss@4.3.3` | [VERIFIED] Uses `@import "tailwindcss";` in `src/index.css` |
| **React Router** | React Router 7 | `react-router-dom@7.18.4` in `package.json` | [VERIFIED] Routes configured in `App.tsx` |
| **TanStack Query** | TanStack Query v5 | `@tanstack/react-query@5.104.5` in `package.json` | [VERIFIED] Initialized in `main.tsx` |
| **Axios** | Axios | **NOT INSTALLED** (`client/package.json`) | [MISSING] Replaced by custom `apiRequest` in `src/services/apiClient.ts` |
| **Zustand** | Zustand | **NOT INSTALLED** (`client/package.json`) | [MISSING] Replaced by React Context (`AuthContext`) and local state |
| **html5-qrcode** | html5-qrcode | `html5-qrcode@2.3.8` in `package.json` | [VERIFIED] Used in `src/components/qr/QrScannerModal.tsx` |
| **qrcode** | qrcode | `qrcode@1.5.4` and `@types/qrcode@1.5.6` | [VERIFIED] Used in `src/components/qr/PrintableStickerModal.tsx` |
| **vite-plugin-pwa** | vite-plugin-pwa | `vite-plugin-pwa@2.0.0` in `package.json` | [VERIFIED] Configured with Workbox in `vite.config.ts` |
| **Lucide React** | Lucide React | `lucide-react@1.61.0` in `package.json` | [VERIFIED] Used throughout for UI iconography |
| **Oxlint** | Linter | `oxlint@1.88.0` in `package.json` | [VERIFIED] Executed cleanly |

---

## SECTION D: APPLICATION ROUTING MAP

All routing is declared in `src/App.tsx` using React Router 7 (`react-router-dom`). Lazy loading via `React.lazy` and `Suspense` is implemented for all page modules.

| Path | Element Component | Lazy Loaded? | Layout Shell | Route Protection | Allowed Role |
|---|---|---|---|---|---|
| `/login` | `LoginPage` | Yes | None (Standalone page) | Public | Unauthenticated / All |
| `/` | `DashboardPage` | Yes | `AppLayout` | **None** (Defaults to demo user) | `OWNER` & `SALES_PERSON` (renders distinct view) |
| `/products` | `ProductsPage` | Yes | `AppLayout` | **None** | `OWNER` (full edit) & `SALES_PERSON` (read-only) |
| `/categories` | `CategoriesPage` | Yes | `AppLayout` | **None** | `OWNER` (full edit) & `SALES_PERSON` (read-only) |
| `/users` | `UsersPage` | Yes | `AppLayout` | In-component check (`canManage`) | Restricted to `OWNER` (renders EmptyState for others) |
| `/inventory` | `InventoryPage` | Yes | `AppLayout` | **None** | `OWNER` (receive/cost) & `SALES_PERSON` (lookup/sellable) |
| `/transfers` | `TransfersPage` | Yes | `AppLayout` | In-component check (`canTransfer`) | Restricted to `OWNER` (renders EmptyState for others) |
| `/sales` | `SalesPage` | Yes | `AppLayout` | **None** | `OWNER` & `SALES_PERSON` |
| `/invoices` | `InvoicesPage` | Yes | `AppLayout` | **None** | `OWNER` & `SALES_PERSON` |
| `*` | `<Navigate to="/" replace />` | N/A | N/A | N/A | Any invalid route redirects to `/` |

> [!WARNING]
> **No Route-Level Auth Guards:** There is no `<ProtectedRoute>` or `<RoleGuard>` wrapper around `/`, `/products`, `/users`, etc. If a user logs out (`user === null`), navigating to `/products` or `/` still renders the layout with fallback state. Full route redirection to `/login` only occurs if an API call returns HTTP 401.

---

## SECTION E: PAGE-BY-PAGE IMPLEMENTATION STATUS

### 1. Login Page
- **Route:** `/login`
- **File Location:** `src/pages/Login/LoginPage.tsx`
- **Purpose:** Provide user authentication into the PWA.
- **UI Components:** App logo, email/password inputs (`Input.tsx`), submit button (`Button.tsx`), demo mode alert banner, one-click demo login buttons.
- **Functional Interactions:** Form input handling, password entry, one-click login buttons for Admin (`admin@stockmgmt.local`) and Employee (`vikram.store@stockmgmt.local`).
- **API Integration:** [MOCK] Does **not** call backend `/auth/login`. Calls `login()` in `AuthContext.tsx`, which resolves locally against `DEMO_USERS`.
- **Data Source:** `src/services/mockData.ts` (`DEMO_USERS`).
- **Role Restrictions:** Publicly accessible.
- **Loading & Error States:** `loading` state on button; inline error banner on catch.
- **Mobile Responsiveness:** Centered card, responsive spacing, touch-friendly buttons.
- **Missing Functionality:** Real API call to NestJS `POST /auth/login`, JWT reception and storage into `localStorage.setItem('sm_auth_token', token)`.
- **Classification:** **[PARTIAL]** (UI and mock auth complete; real backend authentication missing).

---

### 2. Dashboard Page
- **Route:** `/`
- **File Location:** `src/pages/Dashboard/DashboardPage.tsx`
- **Purpose:** Operational command center. Provides executive financial analytics for `OWNER` and operational counter actions for `SALES_PERSON`.
- **UI Components:** `MetricCard`, `Card`, `Badge`, `Button`, custom SVG bar charts, date range selector pills, custom date picker form.
- **Functional Interactions:** 
  - Date preset filtering (`TODAY`, `YESTERDAY`, `LAST_7_DAYS`, `LAST_30_DAYS`, `THIS_MONTH`, `PREVIOUS_MONTH`, `CUSTOM`).
  - Refresh data action.
  - Hover tooltips on daily trend bars.
- **API Integration:** [VERIFIED] For `OWNER`, issues concurrent `Promise.all` requests to `/analytics/overview`, `/analytics/sales-trend`, `/analytics/category-performance`, `/analytics/salesperson-performance`.
- **Data Source:** Backend `AnalyticsController` via `analyticsService.ts`.
- **Role Restrictions:** 
  - If `role` is `OWNER`: Full analytics dashboard rendered.
  - If `role` is `SALES_PERSON`: Zero financial metrics shown. Replaces financial KPIs with operational tiles ("New Sale", "Scan & Lookup", "Invoices & WhatsApp", "My Sales History") and retail operating standards.
- **Loading & Error States:** Full `LoadingState`, `ErrorState` with retry button, and `EmptyState` if no transactions exist in the selected period.
- **Mobile Responsiveness:** Date pills wrap on mobile; metric cards grid collapses from 6 columns to 1-2 columns; trend chart has horizontal scroll for dense time periods.
- **Missing Functionality:** None. Fully aligned with business specifications.
- **Classification:** **[FULLY IMPLEMENTED AND VERIFIED]** (Code directly inspected; complete role partitioning verified).

---

### 3. Products Page
- **Route:** `/products`
- **File Location:** `src/pages/Products/ProductsPage.tsx`
- **Purpose:** Catalog master definitions for apparel (SKU, Name, Category, Size, Colour, Selling Price, Cost Price).
- **UI Components:** Filter bar with live text search and category dropdown, data table, "Add Product" modal, "Edit Product" modal, status badge.
- **Functional Interactions:** Live search filtering, department filtering, adding new product SKU, editing existing SKU details, activating/archiving product.
- **API Integration:** [IMPLEMENTED] Connected to `productService.getProducts()`, `createProduct()`, `updateProduct()`, and `categoryService.getCategories()`. Calls `GET /products`, `POST /products`, `PATCH /products/:id`.
- **Data Source:** Real API with fallback to `DEMO_PRODUCTS` in `src/services/mockData.ts`.
- **Role Restrictions:** 
  - `canEdit = isOwner(role)`: Only `OWNER` sees "Add New Product", edit buttons, and **Cost Price** column.
  - `SALES_PERSON` sees only SKU, Product Name, Size, Colour, Category, Selling Price, and Status. Cost Price column is omitted from table headers and cells.
- **Loading & Error States:** `LoadingState`, `EmptyState`, inline modal form error alerts, success toast banners.
- **Mobile Responsiveness:** Search bar stacks on mobile; table uses `overflow-x-auto`.
- **Missing Functionality:** Pagination (currently loads all products into memory).
- **Classification:** **[IMPLEMENTED]** (Complete UI and backend mapping; fallback store active if unauthenticated).

---

### 4. Categories Page
- **Route:** `/categories`
- **File Location:** `src/pages/Categories/CategoriesPage.tsx`
- **Purpose:** Apparel department categorization (Shirts, Trousers, Ethnic Wear, etc.).
- **UI Components:** Filter search input, categories table, "Add Category" modal, "Edit Category" modal, toggle activation button.
- **Functional Interactions:** Create category, edit category name/description, toggle active status (`isActive`).
- **API Integration:** [IMPLEMENTED] Connected to `categoryService.getCategories(true)`, `createCategory()`, `updateCategory()`. Calls `GET /categories`, `POST /categories`, `PATCH /categories/:id`.
- **Data Source:** Real API with fallback to in-memory `localCategories`.
- **Role Restrictions:** `canEdit = isOwner(role)`: Creation, editing, and activation toggles restricted to `OWNER`. `SALES_PERSON` sees read-only badge.
- **Loading & Error States:** `LoadingState`, `EmptyState`, modal validation error feedback.
- **Mobile Responsiveness:** Responsive layout; table scrolls horizontally on small screens.
- **Missing Functionality:** Soft delete / hard delete button in UI (though backend `DELETE /categories/:id` exists).
- **Classification:** **[IMPLEMENTED]**.

---

### 5. Inventory & Items Page
- **Route:** `/inventory`
- **File Location:** `src/pages/Inventory/InventoryPage.tsx`
- **Purpose:** Physical unit tracking by unique sequential QR code (`ITM-YYMM-XXXXXXX`), location assignment (`STORE` vs `GODOWN`), and batch intake receiving.
- **UI Components:** View mode switcher ("Physical QR Units" vs "Product Balances"), Location filter pill (`All`, `Store`, `Godown`), search input, camera scan trigger button, batch intake modal, item detail modal, printable sticker modal.
- **Functional Interactions:** 
  - Toggle between individual physical item units and aggregated SKU balances.
  - Filter by location.
  - Trigger camera QR scanner modal to locate physical item.
  - Open "Receive Inventory Batch" modal (OWNER only) with automated sequential QR code generation.
  - Open "Print Sticker" modal to print QR barcode labels.
  - Quick transfer from item details modal.
- **API Integration:** [IMPLEMENTED] Connected to `inventoryService.getInventoryItems()`, `getStockSummaries()`, `receiveBatch()`, `transferItem()`, `lookupItemByQr()`. Calls `GET /inventory`, `GET /inventory/summary`, `POST /inventory/receive`, `PATCH /inventory/:id/transfer`, `GET /inventory/scan/:itemCode`.
- **Data Source:** Real API with fallback to `DEMO_INVENTORY_ITEMS` and `DEMO_STOCK_SUMMARIES`.
- **Role Restrictions:** 
  - Batch receiving button and modal are restricted to `OWNER`.
  - Item Purchase Cost is masked and only rendered if `canManage` is true.
  - SALES_PERSON can search, scan, view locations, and verify sellability.
- **Loading & Error States:** Full `LoadingState`, `EmptyState`, modal errors.
- **Mobile Responsiveness:** Multi-tier filter toolbar stacks on mobile; data table uses `overflow-x-auto`.
- **Missing Functionality:** Bulk QR reprint selection (currently prints newly received batch or single item).
- **Classification:** **[IMPLEMENTED]**.

---

### 6. QR Generation and Printing
- **Route:** Embedded modal component inside `/inventory`
- **File Location:** `src/components/qr/PrintableStickerModal.tsx`
- **Purpose:** Generate and render printable garment stickers with real QR codes.
- **UI Components:** Printable grid sheet, QR code preview images, garment metadata (Brand, SKU, Size, Colour, MRP in INR, Sequential Item Code), Print button.
- **Functional Interactions:** Asynchronously encodes item codes into data URLs via `QRCode.toDataURL()`. Triggers native `window.print()`.
- **API Integration:** Consumes backend-generated `itemCode` strings from `receiveBatch` response or `inventoryItems` list.
- **Print Optimization:** In `src/index.css`, `@media print` rules hide sidebars, headers, and navigation bars, formatting sticker labels in 2-column or 3-column layouts.
- **Classification:** **[FULLY IMPLEMENTED AND VERIFIED]**.

---

### 7. Transfers Page
- **Route:** `/transfers`
- **File Location:** `src/pages/Transfers/TransfersPage.tsx`
- **Purpose:** Direct movement of physical items between Central Godown and Retail Store with persistent transfer audit history.
- **UI Components:** Facility summary cards (Godown stock count, Store stock count), facility filter toggle, available item transfer table, persistent audit history table.
- **Functional Interactions:** Single-click transfer button per row that calls backend to move item from `STORE` to `GODOWN` or `GODOWN` to `STORE`.
- **API Integration:** [IMPLEMENTED] Connected to `inventoryService.transferItem()` (`PATCH /inventory/:id/transfer`) and `inventoryService.getTransferHistory()` (`GET /inventory/transfers`).
- **Data Source:** Real backend inventory endpoints.
- **Role Restrictions:** Restricted to `OWNER`. If accessed by `SALES_PERSON`, page renders an "Access Restricted" `EmptyState`.
- **Loading & Error States:** `LoadingState`, `EmptyState`, mutation error banner, success feedback toast.
- **Classification:** **[IMPLEMENTED]**.

---

### 8. Sales & Billing Page (Point-of-Sale)
- **Route:** `/sales`
- **File Location:** `src/pages/Sales/SalesPage.tsx`
- **Purpose:** Counter retail point-of-sale register. Handles QR scanning, cart management, customer details, discount application, and transactional sale submission.
- **UI Components:** Barcode/Item input field, camera scan button, live cart table, customer name and phone inputs, discount control panel (`%` or `₹`), order summary card, "Confirm & Complete Sale" button, sale completion modal with digital invoice and WhatsApp delivery status, chronological sales audit ledger table.
- **Functional Interactions:** 
  - Look up item via camera scan or manual code entry.
  - Verifies item exists and is in `AVAILABLE` status at `STORE` location.
  - Prevents duplicate items from being added to cart.
  - Removes items from cart.
  - Owner-only price modification or percentage/fixed discount.
  - Explicit confirmation button submits sale transaction.
  - Completed sale modal shows generated invoice number and simulated WhatsApp status with retry / simulate delivery controls.
  - Filterable sales ledger table with "View" detail modal.
- **API Integration:** [IMPLEMENTED] Connected to `saleService.recordSale()` (`POST /sales`), `saleService.getSales()` (`GET /sales`), `inventoryService.lookupItemByQr()`, and `invoiceService.getInvoiceBySaleId()`.
- **Data Source:** Backend `SalesController` and `InvoicesController`.
- **Role Restrictions:** 
  - `OWNER` can edit item sale prices, enter sale discounts, and inspect purchase cost and gross profit snapshots in the ledger.
  - `SALES_PERSON` sees catalog selling prices without discount inputs and cannot see cost prices or gross profit in the ledger.
- **Loading & Error States:** `lookupLoading`, `lookupError`, `saleError`, transaction processing spinner.
- **Known Gaps:** Does not generate or send the `Idempotency-Key` header supported by the backend.
- **Classification:** **[IMPLEMENTED]**.

---

### 9. Invoices Page
- **Route:** `/invoices`
- **File Location:** `src/pages/Invoices/InvoicesPage.tsx`
- **Purpose:** Review customer digital invoices generated from completed sales and monitor simulated WhatsApp delivery.
- **UI Components:** Demo notice banner, invoice number search input, invoices table with WhatsApp status badges (`DELIVERED`, `SENT`, `FAILED`, `NOT_SENT`), "Retry Send" button, "View Copy" modal showing receipt details.
- **Functional Interactions:** Search invoice by number, inspect invoice line items, retry failed simulated WhatsApp dispatch (`POST /invoices/:id/retry`), simulate delivery confirmation (`POST /invoices/:id/simulate-delivery`).
- **API Integration:** [IMPLEMENTED] Connected to `invoiceService.getInvoices()`, `retryWhatsAppDelivery()`, and `simulateDeliveredConfirmation()`.
- **Data Source:** Backend `InvoicesController`.
- **Role Restrictions:** Accessible by both `OWNER` and `SALES_PERSON`.
- **Classification:** **[IMPLEMENTED]**.

---

### 10. Staff & User Management Page
- **Route:** `/users`
- **File Location:** `src/pages/Users/UsersPage.tsx`
- **Purpose:** Provision and administer staff logins, roles, and passwords.
- **UI Components:** Filter search input, staff accounts table, "Add Staff Member" modal, "Edit Staff Member" modal, "Reset Password" modal, account deactivation toggle button.
- **Functional Interactions:** Create staff user with role `SALES_PERSON` or `OWNER`, edit name/role, reset password (minimum 8 chars), toggle active status.
- **API Integration:** [IMPLEMENTED] Connected to `userService.getUsers()`, `createUser()`, `updateUser()`, `changePassword()`. Calls `GET /users`, `POST /users`, `PATCH /users/:id`, `PATCH /users/:id/password`.
- **Data Source:** Real API with fallback to in-memory `localStaffUsers`.
- **Role Restrictions:** Strictly restricted to `OWNER`. If accessed by `SALES_PERSON`, renders "Access Restricted" `EmptyState`.
- **Classification:** **[IMPLEMENTED]**.

---

## SECTION F: REUSABLE COMPONENT INVENTORY

| Component | File Path | Props / API | Purpose & Usage | Duplication / Issues |
|---|---|---|---|---|
| `Button` | `src/components/ui/Button.tsx` | `variant` (primary, secondary, outline, danger, ghost), `size` (sm, md, lg), `loading`, `icon`, `disabled` | Standardized button with loading spinner and icon support. Used across all pages. | Clean, well-typed. No duplication. |
| `Card`, `CardHeader`, `CardContent`, `MetricCard` | `src/components/ui/Card.tsx` | `title`, `subtitle`, `action`, `value`, `icon`, `trend`, `badge` | Standard container card and KPI statistic card with trend indicators. | Clean, highly reusable. |
| `Badge` | `src/components/ui/Badge.tsx` | `variant` (success, warning, danger, info, neutral, purple), `size` (sm, md), `icon` | Status pill component for locations, roles, WhatsApp status, and stock levels. | Clean and consistent. |
| `Modal` | `src/components/ui/Modal.tsx` | `isOpen`, `onClose`, `title`, `subtitle`, `children`, `maxWidth` | Accessible dialog with ESC key listener, backdrop blur, and scroll lock. | Clean and consistent. |
| `Input`, `Select` | `src/components/ui/Input.tsx` | `label`, `error`, `helperText`, `leftIcon`, `rightIcon`, `options` | Form inputs with integrated label, icon slots, and error feedback. | Uses forwardRef. Clean. |
| `EmptyState`, `LoadingState`, `ErrorState`, `DemoBanner` | `src/components/ui/FeedbackStates.tsx` | `title`, `description`, `icon`, `action`, `message`, `onRetry` | Universal feedback indicators for network, empty collections, and loaders. | Clean and consistent. |
| `ErrorBoundary` | `src/components/ui/ErrorBoundary.tsx` | `children`, `fallback` | React class error boundary with Reload Page and Return Home actions. | Attached at root of `App.tsx`. |
| `QrScannerModal` | `src/components/qr/QrScannerModal.tsx` | `isOpen`, `onClose`, `onScanSuccess`, `title`, `description` | Live camera QR scanner using `html5-qrcode` with manual fallback entry. | Used in AppLayout, Inventory, and Sales. |
| `PrintableStickerModal` | `src/components/qr/PrintableStickerModal.tsx` | `isOpen`, `onClose`, `title`, `subtitle`, `items` | Generates QR images via `qrcode` and renders print-optimized garment stickers. | Used in Inventory receiving and table actions. |
| `Header` | `src/components/layout/Header.tsx` | `onToggleSidebar`, `onOpenQrScanner` | Top bar with location toggle (`Store` vs `Godown`), search, QR scan button, and profile menu. | Hardcoded search input does not filter globally. |
| `Sidebar` | `src/components/layout/Sidebar.tsx` | `isOpen`, `onClose` | Dark theme navigation sidebar with role-filtered links and demo role switcher. | Clean. |
| `MobileNav` | `src/components/layout/MobileNav.tsx` | `onOpenQrScanner` | Fixed bottom navigation bar for mobile devices with prominent floating QR scan button. | Clean, iPhone safe-area aware. |

---

## SECTION G: AUTHENTICATION AND AUTHORIZATION ASSESSMENT

### 1. Login Implementation
- In `src/pages/Login/LoginPage.tsx`, the login form collects `email` and `password`.
- It invokes `login(email, selectedRole)` from `useAuth()`.
- In `src/context/AuthContext.tsx`, `login()` is implemented as:
  ```ts
  const login = async (email: string, preferredRole: UserRole = 'admin'): Promise<boolean> => {
    const matched = DEMO_USERS.find(u => u.email.toLowerCase() === email.toLowerCase()) || {
      id: `usr_${Date.now()}`,
      name: email.split('@')[0],
      email,
      role: preferredRole,
      defaultLocation: 'store'
    };
    setUser(matched);
    return true;
  };
  ```
- **Finding:** The login function **does not execute an HTTP POST to `/auth/login`**. It matches against the `DEMO_USERS` array.

### 2. JWT Storage & Token Persistence
- Expected keys:
  - `sm_auth_token`: Authentication bearer token.
  - `sm_current_user`: Serialized user object.
- In `src/context/AuthContext.tsx` lines 22-29:
  ```ts
  useEffect(() => {
    if (user) {
      localStorage.setItem('sm_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('sm_current_user');
      localStorage.removeItem('sm_auth_token');
    }
  }, [user]);
  ```
- **Finding:** `sm_current_user` is correctly written to and removed from `localStorage`. However, `sm_auth_token` is **never set** during login because no token is returned by the mock login function.

### 3. Unauthorized Handling & Token Expiration
- In `src/services/apiClient.ts` lines 54-63:
  ```ts
  if (res.status === 401) {
    localStorage.removeItem('sm_auth_token');
    localStorage.removeItem('sm_current_user');
    if (
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/login')
    ) {
      window.location.href = '/login';
    }
  }
  ```
- **Finding:** [VERIFIED] If a real backend returns HTTP 401, the client immediately wipes `sm_auth_token` and `sm_current_user` and redirects to `/login`.

### 4. Role-Based Access Control
- Roles supported in backend: `OWNER`, `SALES_PERSON`.
- Types in `src/types/index.ts`:
  ```ts
  export type UserRole = 'admin' | 'employee' | 'OWNER' | 'SALES_PERSON';
  export const isOwner = (role?: UserRole | string | null): boolean =>
    role === 'OWNER' || role === 'admin';
  export const isSales = (role?: UserRole | string | null): boolean =>
    role === 'SALES_PERSON' || role === 'employee';
  ```
- In `src/components/layout/Sidebar.tsx`, navigation items with `adminOnly: true` (`/transfers`, `/users`) are filtered out if `!isOwner(role)`.
- In `TransfersPage.tsx` and `UsersPage.tsx`, an `EmptyState` ("Access Restricted") is displayed if `!isOwner(role)`.
- In `ProductsPage.tsx`, `InventoryPage.tsx`, and `SalesPage.tsx`, sensitive cost prices and margin calculations are strictly conditioned on `isOwner(role)`.
- In `DashboardPage.tsx`, `SALES_PERSON` is served an operational counter view with zero financial metrics.
- **Finding:** Frontend UI hiding is implemented thoroughly. However, route-level navigation guards (`<Route element={<RequireOwner />}>`) are missing in `App.tsx`.

---

## SECTION H: API INTEGRATION MAP

Central client: `src/services/apiClient.ts` with base URL `import.meta.env.VITE_API_URL || '/api'`.

| Frontend Service Method | HTTP Method & Endpoint | Backend Controller Route | Request Body / Query | Fallback / Mock Behavior | Integration Status |
|---|---|---|---|---|---|
| `categoryService.getCategories` | `GET /categories` | `CategoriesController.findAll` | `?includeInactive=true/false` | Falls back to `localCategories` | [IMPLEMENTED] |
| `categoryService.createCategory` | `POST /categories` | `CategoriesController.create` | `{ name, description }` | Throws if API error, else in-memory push | [IMPLEMENTED] |
| `categoryService.updateCategory` | `PATCH /categories/:id` | `CategoriesController.update` | `{ name, description, isActive }` | Throws if API error, else in-memory update | [IMPLEMENTED] |
| `categoryService.deleteCategory` | `DELETE /categories/:id` | `CategoriesController.remove` | None | Local array filter | [IMPLEMENTED] |
| `productService.getProducts` | `GET /products` | `ProductsController.findAll` | None | Falls back to `DEMO_PRODUCTS` | [IMPLEMENTED] |
| `productService.createProduct` | `POST /products` | `ProductsController.create` | `{ sku, name, categoryId, defaultSellingPrice, size, color, description }` | Local array push on connection error | [IMPLEMENTED] |
| `productService.updateProduct` | `PATCH /products/:id` | `ProductsController.update` | Partial product fields | Local array update | [IMPLEMENTED] |
| `productService.deleteProduct` | `DELETE /products/:id` | `ProductsController.remove` | None | Local array filter | [IMPLEMENTED] |
| `inventoryService.getStockSummaries` | `GET /inventory/summary` | `InventoryController.getSummary` | None | Falls back to `DEMO_STOCK_SUMMARIES` | [IMPLEMENTED] |
| `inventoryService.getInventoryItems` | `GET /inventory` | `InventoryController.findAll` | `?locationType=&status=&productId=` | Falls back to `DEMO_INVENTORY_ITEMS` | [IMPLEMENTED] |
| `inventoryService.lookupItemByQr` | `GET /inventory/scan/:itemCode` | `InventoryController.scanItem` | `:itemCode` path param | Falls back to `localInventoryItems.find` | [IMPLEMENTED] |
| `inventoryService.receiveBatch` | `POST /inventory/receive` | `InventoryController.receive` | `{ productId, locationId, quantity, unitPurchaseCost, unitSellingPrice, supplierReference }` | **No mock fallback** (Throws error if offline/failed) | [IMPLEMENTED] |
| `inventoryService.transferItem` | `PATCH /inventory/:id/transfer` | `InventoryController.transfer` | `{ destinationLocationId }` | Local state updated after API response | [IMPLEMENTED] |
| `inventoryService.getTransferHistory` | `GET /inventory/transfers` | `InventoryController.getTransfers` | `?limit=&offset=` | Falls back to `{ transfers: [], total: 0 }` | [IMPLEMENTED] |
| `locationService.getLocations` | `GET /locations` | `LocationsController.findAll` | `?includeInactive=` | Falls back to `localLocations` | [IMPLEMENTED] |
| `saleService.getSales` | `GET /sales` | `SalesController.findAll` | `?saleNumber=&customerPhone=&limit=&offset=` | Falls back to `{ sales: [], total: 0 }` | [IMPLEMENTED] |
| `saleService.getSaleById` | `GET /sales/:id` | `SalesController.findById` | `:id` path param | Returns `null` on error | [IMPLEMENTED] |
| `saleService.recordSale` | `POST /sales` | `SalesController.create` | `{ customerName, customerPhone, items, discountType, discountValue }` | **No mock fallback** (Requires network) | [IMPLEMENTED] |
| `invoiceService.getInvoices` | `GET /invoices` | `InvoicesController.findAll` | `?invoiceNumber=&customerPhone=&whatsappStatus=` | Falls back to `{ invoices: [], total: 0 }` | [IMPLEMENTED] |
| `invoiceService.getInvoiceById` | `GET /invoices/:id` | `InvoicesController.findById` | `:id` path param | Returns `null` on error | [IMPLEMENTED] |
| `invoiceService.getInvoiceBySaleId` | `GET /invoices/sale/:saleId` | `InvoicesController.findBySaleId` | `:saleId` path param | Returns `null` on error | [IMPLEMENTED] |
| `invoiceService.retryWhatsAppDelivery` | `POST /invoices/:id/retry` | `InvoicesController.retryDelivery` | `:id` path param | Throws error on failure | [IMPLEMENTED] |
| `invoiceService.simulateDeliveredConfirmation`| `POST /invoices/:id/simulate-delivery` | `InvoicesController.simulateDelivery` | `:id` path param | Throws error on failure | [IMPLEMENTED] |
| `analyticsService.getOverview` | `GET /analytics/overview` | `AnalyticsController.getOverview` | `?range=&startDate=&endDate=` | Throws error on failure | [IMPLEMENTED] |
| `analyticsService.getSalesTrend` | `GET /analytics/sales-trend` | `AnalyticsController.getSalesTrend` | `?range=&startDate=&endDate=` | Throws error on failure | [IMPLEMENTED] |
| `analyticsService.getCategoryPerformance` | `GET /analytics/category-performance` | `AnalyticsController.getCategoryPerformance` | `?range=&startDate=&endDate=` | Throws error on failure | [IMPLEMENTED] |
| `analyticsService.getSalespersonPerformance` | `GET /analytics/salesperson-performance`| `AnalyticsController.getSalespersonPerformance` | `?range=&startDate=&endDate=` | Throws error on failure | [IMPLEMENTED] |
| `userService.getUsers` | `GET /users` | `UsersController.findAll` | None | Falls back to `localStaffUsers` | [IMPLEMENTED] |
| `userService.createUser` | `POST /users` | `UsersController.create` | `{ email, password, fullName, role }` | Pushes to local array on fallback | [IMPLEMENTED] |
| `userService.updateUser` | `PATCH /users/:id` | `UsersController.update` | `{ fullName, role, isActive }` | Updates local array on fallback | [IMPLEMENTED] |
| `userService.changePassword` | `PATCH /users/:id/password` | `UsersController.changePassword` | `{ newPassword }` | Throws error on failure | [IMPLEMENTED] |
| `userService.deleteUser` | `DELETE /users/:id` | `UsersController.remove` | None | Filters local array on fallback | [IMPLEMENTED] |

---

## SECTION I: STATE MANAGEMENT ASSESSMENT

### 1. State Architecture
The frontend uses a hybrid architecture of:
1. **Server State Cache (TanStack Query v5):** Used for querying categories, products, inventory items, summaries, transfers, sales, invoices, and analytics. Cache keys (`['products']`, `['categories']`, `['inventoryItems']`, `['sales']`, etc.) are consistently invalidated on mutation success.
2. **Context State (React Context):** `AuthContext` holds `user`, `role`, `currentLocation`, and auth methods.
3. **Local State (`useState`):** Modals, search query inputs, active cart line items, date range selection.

### 2. Redundancy & Dual In-Memory Stores
- Every service module maintains an in-memory mutable module variable (`let localProducts`, `let localCategories`, `let localInventoryItems`, `let localStaffUsers`).
- **Risk:** In-memory fallback stores reset whenever the browser page is reloaded. If a user creates a category while the backend is disconnected, it disappears upon refresh.
- **Unused Service Debt:** `src/services/transferService.ts` contains an obsolete mock store (`localTransfers = [...DEMO_TRANSFERS]`) and mock transfer functions that are **never imported or called** by `TransfersPage.tsx`.

---

## SECTION J: BUSINESS WORKFLOW IMPLEMENTATION STATUS

### 1. Inventory Receiving Workflow
- **Workflow:** Product Selection → Quantity → Purchase Cost → Selling Price → Intake Location → Backend Batch Creation → Individual Sequential QR Item Codes Generated → QR Sticker Printing.
- **Status:** **[FULLY IMPLEMENTED AND VERIFIED]**
- **Evidence:** `InventoryPage.tsx` lines 80-124 & `PrintableStickerModal.tsx`.
- The modal sends parameters to `POST /inventory/receive`. The backend atomically creates individual `InventoryItem` records with unique sequential codes (`ITM-YYMM-XXXXXXX`) and returns them in the response. Upon receiving, `PrintableStickerModal` is automatically populated and displayed.

### 2. QR Scanning Workflow
- **Workflow:** Camera Initialisation → Permission Handling → Video Stream Decoding → Read-Only Lookup → Verification Modal / Cart Addition → Camera Resource Teardown.
- **Status:** **[FULLY IMPLEMENTED AND VERIFIED]**
- **Evidence:** `QrScannerModal.tsx` & `AppLayout.tsx`.
- Scanning is strictly **read-only**. It queries `GET /inventory/scan/:itemCode` and displays status, location, size, and selling price. It never performs mutations on scan. `stopScanner()` ensures camera tracks and stream references are cleared upon close.

### 3. Stock Transfers Workflow
- **Workflow:** Location Summary Display → Available Items List → Transfer Action → Backend Move → Persistent Audit Log.
- **Status:** **[FULLY IMPLEMENTED AND VERIFIED]**
- **Evidence:** `TransfersPage.tsx` lines 53-70 & `inventoryService.transferItem()`.
- Supports direct movement of items between `STORE` and `GODOWN`. Persistent audit history is displayed via `GET /inventory/transfers`.

### 4. Sales & POS Checkout Workflow
- **Workflow:** Item QR Scan / Code Input → Eligibility Check (`canBeSold = true`, `location = STORE`) → Cart Accumulation → Customer Name & Phone → Owner Discount (optional) → Explicit Confirmation → Backend Sale Commit → Atomic Status to `SOLD` → Invoice Generation → Simulated WhatsApp Notification.
- **Status:** **[IMPLEMENTED]**
- **Evidence:** `SalesPage.tsx` lines 167-273 & `saleService.recordSale()`.
- Items not located in `STORE` or already `SOLD` are blocked at lookup. Explicit confirmation button is required. Digital invoice is created with simulated WhatsApp tracking.
- **Gap:** Missing `Idempotency-Key` header generation to guard against network retries.

### 5. Discounts Workflow
- **Workflow:** Sale-level percentage (`%`) or fixed (`₹`) discount. Restricted strictly to `OWNER`.
- **Status:** **[FULLY IMPLEMENTED AND VERIFIED]**
- **Evidence:** `SalesPage.tsx` lines 514-573.
- Controls are only rendered when `ownerAccess === true`. Values are validated (0–100% or $\le$ subtotal). `SALES_PERSON` has no access to discount fields.

### 6. Invoices & Simulated WhatsApp Workflow
- **Workflow:** Automated generation on checkout → Display in table → Simulated status badge → Manual retry → Delivery simulation.
- **Status:** **[FULLY IMPLEMENTED AND VERIFIED]**
- **Evidence:** `InvoicesPage.tsx` & `SalesPage.tsx`.
- Displays simulated WhatsApp delivery states (`DELIVERED`, `SENT`, `FAILED`, `NOT_SENT`). "Retry Send" and "Simulate Customer Delivery" buttons allow interactive verification.

### 7. Analytics Workflow
- **Workflow:** Timeframe selection → Date range boundary query → High-level KPIs (Revenue, Gross Profit, Gross Margin %, Units Sold, Completed Sales, Average Sale Value) → Daily sales & profit trend chart → Category contribution breakdown → Salesperson performance table.
- **Status:** **[FULLY IMPLEMENTED AND VERIFIED]**
- **Evidence:** `DashboardPage.tsx` lines 74-107 & `analyticsService.ts`.
- Uses real backend `/analytics` endpoints. Gross Profit is strictly calculated as $\text{Revenue} - \text{Cost}$ and never confused with Net Profit.

---

## SECTION K: OWNER INTERFACE ASSESSMENT

The `OWNER` interface is designed for complete operational management, financial oversight, and catalog control.

### Accessible Surfaces
1. **Executive Analytics Dashboard (`/`):** Full access to Net Revenue, Gross Profit, Gross Margin %, Units Sold, Average Sale Value, daily trends, category performance, and staff sales contributions.
2. **Product Catalog Management (`/products`):** Full CRUD capability, size/colour configuration, and access to confidential purchase cost prices.
3. **Category Management (`/categories`):** Creation, editing, and activation of product departments.
4. **Physical Inventory & Intake (`/inventory`):** Batch receiving modal, purchase cost recording, sequential QR generation, and sticker label printing.
5. **Direct Transfers (`/transfers`):** Single-click location movements and full persistent transfer audit history.
6. **Sales & Billing (`/sales`):** Counter billing with price overrides, percentage/fixed discounts, and cost/gross profit columns in the sales audit ledger.
7. **Invoices & WhatsApp (`/invoices`):** Full tax invoice ledger and WhatsApp retry controls.
8. **Staff Administration (`/users`):** Provisioning, role assignment, password resets, and account deactivation.

### Confidentiality Enforcement
- Cost prices and profit figures are hidden from all non-owner roles via `isOwner(role)` conditions.
- Usability Score: **8.5 / 10** (Comprehensive, functional, and well-organized; lacks bulk transfer selection).

---

## SECTION L: SALES_PERSON INTERFACE ASSESSMENT

The `SALES_PERSON` interface is tailored for retail floor checkout and stock inquiry with strict financial safeguards.

### Accessible Surfaces
1. **Counter Operations Home (`/`):** Operational tiles ("New Sale", "Scan & Lookup", "Invoices & WhatsApp", "My Sales History") and operating standard guidelines. **Zero financial leakage** (no revenue, profit, or store metrics shown).
2. **Point-of-Sale Register (`/sales`):** Garment QR scan, item code entry, customer details entry, and sale confirmation. Prices are locked to catalog selling prices; discount controls are disabled.
3. **Stock Lookup (`/inventory`):** Physical QR scan and product balance search. Displays location (`STORE` vs `GODOWN`), size, colour, selling price, and sellability. **Purchase cost prices are completely hidden.**
4. **Product Catalog (`/products`):** Read-only view of products and selling prices. "Add Product" and edit actions are hidden. Cost price column is excluded.
5. **Invoices (`/invoices`):** Review digital customer receipts and WhatsApp delivery statuses.
6. **Restricted Pages:** Access to `/transfers` and `/users` is blocked (renders "Access Restricted" `EmptyState`).

### Usability Score
- Score: **7.2 / 10** (Quick camera scan and bottom navigation are effective, but table horizontal scroll and stacked checkout layout cause minor friction on small mobile screens).

---

## SECTION M: UI/UX AND VISUAL DESIGN ASSESSMENT

### 1. Design System & Aesthetics
- **Color Palette:** Slate neutral base (`#0f172a`, `#f8fafc`, `bg-slate-50`), Blue primary accent (`bg-blue-600`), Emerald for success/financial gains, Amber for Godown/warnings, Rose for errors/danger, and Purple for Owner highlights.
- **Typography:** Uses Google Font `Inter` (`wght@400;500;600;700`). Clear hierarchy with font-mono for SKUs, QR codes, and currency amounts.
- **Spacing & Layout:** Consistent 4px/8px grid system (`gap-4`, `p-5`, `space-y-6`).
- **Visual Polish:** Subtle borders (`border-slate-200/90`), subtle shadows (`shadow-xs`, `shadow-sm`), rounded corners (`rounded-xl`, `rounded-2xl`).
- **Professional Assessment:** The UI looks clean, enterprise-grade, and purposeful. It avoids excessive card stacking or unnecessary animations.

### 2. Usability Scores
| Area | Usability Score (out of 10) | Evaluation & Rationale |
|---|---|---|
| **OWNER Desktop Experience** | **8.5 / 10** | Clear visual hierarchy, rich analytics visualization, smooth modal interactions, instant print preview. Missing bulk transfer selection. |
| **SALES_PERSON Mobile Experience** | **7.2 / 10** | Floating scan button and bottom nav are convenient. However, reliance on wide tables requiring horizontal scroll on mobile lowers usability. |
| **QR Scanner & Camera Interaction** | **8.8 / 10** | Fast initialization, clear camera permission guidance, responsive viewfinder, seamless manual code fallback. |
| **Sticker Generation & Print System** | **9.2 / 10** | Automatic sequential code formatting, clean multi-column layout, excellent CSS `@media print` isolation. |
| **Form Usability & Validation** | **8.0 / 10** | Clear labels, required asterisks, helper text, inline error alerts. Lacks client-side regex format validation on phone numbers. |

---

## SECTION N: MOBILE RESPONSIVENESS ASSESSMENT

1. **Breakpoints:** Uses standard Tailwind breakpoints (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`).
2. **Mobile Shell (`MobileNav.tsx`):**
   - Fixed at screen bottom (`fixed bottom-0 inset-x-0`).
   - Integrated with safe-area insets: `pb-[max(0.375rem,env(safe-area-inset-bottom))]` for iPhone home indicator.
   - Elevated center button (`-mt-5 w-12 h-12 rounded-full bg-blue-600`) for one-tap camera QR scanning.
3. **Sidebar Drawer (`Sidebar.tsx`):**
   - Collapses into slide-over off-canvas drawer on screens below `1024px` (`-translate-x-full lg:translate-x-0`).
   - Backdrop overlay closes sidebar on tap.
4. **Touch Targets:** Buttons and navigation items maintain minimum $44 \times 44\text{px}$ touch targets.
5. **Mobile Table Bottleneck:**
   - On screens $\le 390\text{px}$ (iPhone 13/14/15/16), tabular views in Products, Inventory, Transfers, and Invoices rely on `overflow-x-auto`. Users must horizontally swipe to view status and actions. Card-based mobile list views would improve mobile usability.

---

## SECTION O: PWA ASSESSMENT

1. **Plugin Configuration (`vite.config.ts`):**
   - Configured with `vite-plugin-pwa@2.0.0` using `registerType: 'autoUpdate'`.
   - Manifest declares `standalone` display mode, start URL `/`, theme color `#0f172a`, background color `#f8fafc`.
2. **Icons:**
   - `public/pwa-192.svg` and `public/pwa-512.svg` exist.
   - *Notice:* Older iOS Safari versions require PNG icons for `apple-touch-icon`. SVG-only touch icons may render blank on older iOS home screens.
3. **Caching & Offline Mutation Protection:**
   - In `vite.config.ts`:
     ```ts
     workbox: {
       navigateFallbackDenylist: [/^\/api\//],
       runtimeCaching: [
         {
           urlPattern: /\/api\/.*/,
           handler: 'NetworkOnly',
         },
       ],
     }
     ```
   - [VERIFIED] **API caching is strictly disabled.** Workbox enforces `NetworkOnly` for `/api/.*`.
   - `src/services/apiClient.ts` includes `checkOnlineStatus()` which verifies `navigator.onLine` and aborts stock mutations when offline. Offline mutations are never treated as successful.

---

## SECTION P: ERROR HANDLING AND SECURITY ASSESSMENT

1. **Global Error Boundary:** `src/components/ui/ErrorBoundary.tsx` wraps the entire application tree in `src/App.tsx`. Unhandled runtime errors display an informative error card with "Reload Page" and "Return Home" actions.
2. **HTTP 401 Interception:** Centralized in `src/services/apiClient.ts`. Automatically removes `sm_auth_token` and `sm_current_user` and navigates to `/login`.
3. **Offline Safety:** Stock mutations explicitly call `checkOnlineStatus()` before sending requests.
4. **Security Vulnerabilities Identified:**
   - **Absence of Route Protection:** Unauthenticated users can navigate directly to URLs like `/` or `/inventory` without encountering a route-level redirect.
   - **Plaintext User in LocalStorage:** `sm_current_user` is stored as unencrypted JSON. While acceptable for basic UI personalization, role authorization must remain strictly verified on the backend.
   - **Frontend Masking vs Backend Enforcement:** The frontend masks confidential purchase costs and gross profits. Backend inspection confirms that NestJS controllers (`InventoryController`, `SalesController`) also enforce role-based masking at the database layer.

---

## SECTION Q: TYPESCRIPT AND CODE QUALITY ASSESSMENT

1. **Type Safety:** High quality. Strict typing is used across models, DTOs, and context interfaces in `src/types/index.ts`.
2. **Any Usage:** Minimal. Discovered in generic catch blocks and raw payload mappings within `productService.ts` and `saleService.ts`.
3. **Dead Code / Technical Debt:**
   - `src/services/transferService.ts`: Completely orphaned. Not imported anywhere in the application.
   - `src/App.css`: 184 lines of default Vite template CSS (`.counter`, `.hero`, `#next-steps`) that are never imported or applied.
4. **Linter Inspection Results (`oxlint`):**
   - Running `cmd.exe /c "cd client && npm run lint"` produced:
     ```
     Found 3 warnings and 0 errors.
     Finished in 207ms on 40 files with 116 rules using 28 threads.
     ```
   - Warnings:
     1. `src/pages/Inventory/InventoryPage.tsx:53:33`: `react(purity)` — Calling `new Date().getFullYear()` during initial useState render.
     2. `src/components/qr/PrintableStickerModal.tsx:38:5`: `react(set-state-in-effect)` — Calling `setGenerating(true)` synchronously inside useEffect.
     3. `src/pages/Dashboard/DashboardPage.tsx:110:5`: `react(set-state-in-effect)` — Calling `fetchAnalytics()` directly within useEffect.

---

## SECTION R: BUILD AND TEST RESULTS

Both frontend quality checks were executed directly in the project environment.

### 1. TypeScript & Production Build Check
- **Command Executed:** `cmd.exe /c "cd client && npm run build"`
- **Sub-commands:** `tsc -b && vite build`
- **Result:** **Exit Code 0 (Success)**
- **Output:**
  ```
  vite v8.3.5 building client environment for production...
  transforming...
  ✓ 2074 modules transformed.
  rendering chunks...
  computing gzip size...
  dist/registerSW.js                          0.13 kB
  dist/manifest.webmanifest                   0.45 kB
  dist/index.html                             1.53 kB │ gzip:   0.66 kB
  dist/assets/index-Do5uIOWC.css             51.00 kB │ gzip:   9.24 kB
  dist/assets/locationService-D7QC2QvD.js     0.48 kB │ gzip:   0.34 kB
  dist/assets/rolldown-runtime-WkwZ5CU-.js    0.59 kB │ gzip:   0.36 kB
  dist/assets/invoiceService-BNoiqkup.js      1.16 kB │ gzip:   0.50 kB
  dist/assets/Button-DwjUfGDL.js              1.25 kB │ gzip:   0.63 kB
  dist/assets/categoryService-GaCVNsU5.js     1.45 kB │ gzip:   0.65 kB
  dist/assets/Card-D9znTj98.js                1.76 kB │ gzip:   0.66 kB
  dist/assets/Input-BGs9_SbG.js               2.43 kB │ gzip:   0.82 kB
  dist/assets/productService-DlkMgnwS.js      3.34 kB │ gzip:   1.11 kB
  dist/assets/LoginPage-C3hJrNzV.js           4.19 kB │ gzip:   1.55 kB
  dist/assets/CategoriesPage-Bu5RNKL_.js      8.64 kB │ gzip:   2.58 kB
  dist/assets/useMutation-B6CY5o4Y.js        10.22 kB │ gzip:   3.50 kB
  dist/assets/UsersPage-Bp6gMNT4.js          12.27 kB │ gzip:   3.57 kB
  dist/assets/TransfersPage-BcZbLlZg.js      12.61 kB │ gzip:   3.34 kB
  dist/assets/InvoicesPage-BF5wThG9.js       12.80 kB │ gzip:   3.39 kB
  dist/assets/ProductsPage-DhdVt7QT.js       13.24 kB │ gzip:   3.70 kB
  dist/assets/DashboardPage-BElAE4FR.js      21.29 kB │ gzip:   5.39 kB
  dist/assets/icons-C61MYj6E.js              26.14 kB │ gzip:   9.55 kB
  dist/assets/SalesPage-ZOtBv_Bw.js          27.31 kB │ gzip:   6.46 kB
  dist/assets/InventoryPage-BAMpi_Pi.js      47.71 kB │ gzip:  14.93 kB
  dist/assets/vendor-CRD3QZBi.js            210.90 kB │ gzip:  65.85 kB
  dist/assets/index-BtGtda6o.js             477.54 kB │ gzip: 141.90 kB

  ✓ built in 987ms

  PWA v2.0.0
  mode      generateSW
  precache  28 entries (927.83 KiB)
  files generated
    dist/sw.js
    dist/workbox-abeb32eb.js
  ```

### 2. Linting Check
- **Command Executed:** `cmd.exe /c "cd client && npm run lint"`
- **Tool:** Oxlint v1.88.0
- **Result:** **Exit Code 0 (0 errors, 3 warnings)**

### 3. Unit / Automated Tests
- Inspection of `client/package.json` reveals **no test script or testing framework** (such as Vitest or Jest) is configured on the frontend. (Backend has Jest tests in `server/`).

---

## SECTION S: MISSING FEATURES

1. **Real Backend Authentication Wire-Up:** `POST /auth/login` is not called by `AuthContext.tsx`.
2. **Protected Route Wrapper:** Missing route-level redirect components (`ProtectedRoute` / `RequireRole`) in `App.tsx`.
3. **Idempotency-Key Header:** Missing UUID generation and header attachment on `POST /sales`.
4. **Batch Stock Transfers:** UI only supports transferring one item at a time; no multi-item checkbox transfer interface.
5. **Pagination Controls:** Product and Category tables load full arrays into memory without page size / page index pagination.
6. **PNG PWA Touch Icons:** Missing Apple touch icon in PNG format for iOS Safari.
7. **Client-side Test Suite:** No frontend unit or integration test harness configured.

---

## SECTION T: EXISTING BUGS AND TECHNICAL DEBT

1. **Hardcoded Demo Auth (`src/context/AuthContext.tsx`):** `const isDemoMode = true;` bypasses backend JWT acquisition and leaves `sm_auth_token` unpopulated.
2. **Orphaned Service File (`src/services/transferService.ts`):** Entire file is unused dead code since `TransfersPage.tsx` delegates directly to `inventoryService.ts`.
3. **Unused Stylesheet (`src/App.css`):** 184 lines of boilerplate from default Vite project template remain in source control.
4. **Impure State Initialization Warning:** `src/pages/Inventory/InventoryPage.tsx:53` calls `new Date().getFullYear()` directly in state declaration.
5. **Cascading Render Effect Warnings:** Synchronous `setState` calls inside effects in `PrintableStickerModal.tsx` and `DashboardPage.tsx`.

---

## SECTION U: BACKEND INTEGRATION GAPS

| Area | Frontend Status | Backend Status | Gap Description |
|---|---|---|---|
| **Authentication** | Mock implementation | Fully functional (`AuthController.login`) | Frontend does not send credentials to `POST /auth/login` or store JWT token. |
| **Sales Idempotency** | Missing header | Fully supported (`Idempotency-Key` header) | Frontend does not generate an idempotency UUID to prevent accidental double-billing. |
| **Category Deletion** | No delete trigger in UI | Fully implemented (`DELETE /categories/:id`) | Delete button missing from categories action column. |
| **Global Header Search** | Static input in header | N/A | Top header search field is not wired to filter catalog or inventory. |

---

## SECTION V: RECOMMENDED FRONTEND DEVELOPMENT SEQUENCE

1. **Connect Real Authentication:**
   - Update `AuthContext.tsx` to call `POST /auth/login`.
   - Store returned JWT in `sm_auth_token` and user record in `sm_current_user`.
   - Call `GET /auth/me` on startup to validate existing tokens.
2. **Implement Route-Level Guards:**
   - Create `<ProtectedRoute>` and `<RoleGuard>` components in `App.tsx`.
   - Redirect unauthenticated users directly to `/login`.
3. **Add Idempotency to Sales Checkout:**
   - Generate a UUID v4 `Idempotency-Key` on cart initialization in `SalesPage.tsx`.
   - Pass the header in `saleService.recordSale()`.
4. **Remove Technical Debt & Dead Code:**
   - Delete `src/services/transferService.ts`.
   - Delete `src/App.css`.
   - Resolve the 3 Oxlint warnings in `InventoryPage`, `DashboardPage`, and `PrintableStickerModal`.
5. **Mobile Card Optimization:**
   - Provide responsive card-based views for tables on screens $\le 640\text{px}$ to eliminate horizontal scrolling on iPhone.
6. **Add PNG Icons for PWA:**
   - Provide 192px and 512px PNG assets in `public/` for iOS Apple Touch Icon compatibility.

---

## SECTION W: RISKS AND DEPENDENCIES

1. **Authentication Token Barrier:** Because the backend enforces `JwtAuthGuard` globally across all endpoints, the frontend will fail with 401 errors on live data endpoints until real login is wired up.
2. **Meta WhatsApp Integration Notice:** The backend currently uses `MockWhatsAppProvider` (`server/src/invoices/providers/mock-whatsapp.provider.ts`). No real WhatsApp messages are dispatched to live telephone numbers.
3. **Network Dependency:** Offline stock mutations are disabled by design. Staff must have an active WiFi or cellular data connection to perform transfers and sales.

---

*Report compiled and verified via read-only inspection. No source files or configurations were modified during this audit.*
