# STAGE 9.2 VALIDATION REPORT
## Design Plan Validation: Products (`/products`) & Categories (`/categories`)

**Project:** Stock Management PWA (Retail Clothing Business)  
**Stage:** 9.2 — Products & Categories Mobile-First Redesign  
**Audit Type:** Static Source Code & API Contract Verification (READ-ONLY)  
**Date:** November 23, 2026  
**Auditor:** Senior Frontend Architect & Technical Reviewer  

---

## 1. Executive Summary

This report evaluates all assumptions, wireframes, and data requirements defined in `STAGE_9_2_DESIGN_PLAN.md` against the actual NestJS backend source code (`server/src/products/`, `server/src/categories/`), TypeORM database entities, DTO validation pipes, and End-to-End integration test suites (`server/test/stage3-stage4.e2e-spec.ts`).

### Key Verdicts
1. **Core CRUD Contracts Exist & Are Enforced:** All 9 claimed endpoints for Products and Categories exist in the backend controllers, with role-based access control strictly enforced by `RolesGuard` and `JwtAuthGuard`.
2. **Search Scope Limitation in Backend SQL:** The backend `GET /products?search=...` searches **only** `name` and `sku`. It does **not** search `size` or `color` at the database level.
3. **No Backend Pagination or Dynamic Sorting:** `GET /products` returns all matching products ordered alphabetically by `name ASC`. The backend DTO does not accept `limit`, `offset`, or `sortBy` parameters.
4. **Category Product Counts Are NOT Returned by Backend:** `GET /categories` returns category records without product counts. Product counts must be derived client-side from the `products` query.
5. **Product SKU Editing with Existing Inventory Is Permitted by Backend:** The backend allows updating a product's SKU even if physical inventory items reference it, but this creates a discrepancy between printed physical QR tag text and the database.

---

## 2. PART A — Products & Categories API Contracts Validation

### 2.1 Product Endpoints Audit

#### 1. `GET /products`
- **Exists in Backend:** YES — `server/src/products/products.controller.ts:44-49`.
- **Permitted Roles:** `OWNER`, `SALES_PERSON` (No `@Roles` restriction on route; authenticated via global `JwtAuthGuard`).
- **Request Parameters / DTO:** `ProductQueryDto` (`server/src/products/dto/product-query.dto.ts:5-31`):
  - `search?: string` (Optional search term).
  - `categoryId?: string` (Optional UUID).
  - `isActive?: boolean` (Optional boolean, transformed from `'true'/'false'/'1'/'0'`).
- **Response Structure:** Array of `Product` entities (`server/src/products/product.entity.ts:15-79`) with joined `category`:
  ```json
  [
    {
      "id": "uuid",
      "sku": "SHIRT-SLM-BLU-L",
      "name": "Men Slim Fit Oxford Shirt",
      "size": "L",
      "color": "Navy Blue",
      "description": "100% cotton",
      "defaultSellingPrice": "1299.00",
      "isActive": true,
      "createdAt": "2026-11-20T10:00:00.000Z",
      "updatedAt": "2026-11-20T10:00:00.000Z",
      "category": {
        "id": "uuid",
        "name": "Shirts & Tops",
        "description": "Men formal shirts",
        "isActive": true
      }
    }
  ]
  ```
- **Validation & Business Rules:**
  - SQL query checks `(LOWER(p.name) LIKE :searchTerm OR LOWER(p.sku) LIKE :searchTerm)`.
  - Ordered by `p.name ASC`.
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:267-278`.

---

#### 2. `GET /products/:id`
- **Exists in Backend:** YES — `server/src/products/products.controller.ts:51-57`.
- **Permitted Roles:** `OWNER`, `SALES_PERSON`.
- **Request Parameters:** Path param `id` validated via `ParseUUIDPipe`.
- **Response Structure:** Single `Product` entity with joined `category`. Returns `404 Not Found` if nonexistent (`server/src/products/products.service.ts:96-107`).
- **Test Coverage:** Covered via unit tests in `server/src/products/products.service.spec.ts`.

---

#### 3. `POST /products`
- **Exists in Backend:** YES — `server/src/products/products.controller.ts:33-42`.
- **Permitted Roles:** `OWNER` only (`@Roles(UserRole.OWNER)`). `SALES_PERSON` receives `403 Forbidden`.
- **Request Body DTO:** `CreateProductDto` (`server/src/products/dto/create-product.dto.ts:13-74`):
  - `sku: string` (Required, max 80 chars, uppercase auto-normalized).
  - `name: string` (Required, max 200 chars).
  - `categoryId: string` (Required, UUID).
  - `defaultSellingPrice: number` (Required, min 0.01, max 2 decimal places).
  - `size?: string` (Optional, max 50 chars).
  - `color?: string` (Optional, max 50 chars).
  - `description?: string` (Optional text).
  *(Note: `costPrice` and `minStockThreshold` are NOT accepted by this DTO).*
- **Response Structure:** Created `Product` entity with HTTP 201 Created.
- **Validation & Business Restrictions:**
  - SKU must be unique case-insensitively; duplicate returns `409 Conflict` (`products.service.ts:39`).
  - Category must exist; nonexistent returns `404 Not Found` (`products.service.ts:46`).
  - Category must be active; inactive category returns `400 Bad Request` (`products.service.ts:51`).
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:214-256`.

---

#### 4. `PATCH /products/:id`
- **Exists in Backend:** YES — `server/src/products/products.controller.ts:59-71`.
- **Permitted Roles:** `OWNER` only (`@Roles(UserRole.OWNER)`).
- **Request Parameters & Body DTO:** Path param `id` (UUID), body `UpdateProductDto` (`server/src/products/dto/update-product.dto.ts:13-83`):
  - All fields optional: `sku`, `name`, `categoryId`, `defaultSellingPrice`, `size`, `color`, `description`, `isActive`.
- **Response Structure:** Updated `Product` entity with HTTP 200 OK.
- **Validation & Business Restrictions:**
  - Updating to an existing SKU belonging to another product returns `409 Conflict` (`products.service.ts:130`).
  - Assigning an inactive category returns `400 Bad Request` (`products.service.ts:145`).
- **Test Coverage:** Covered in `server/src/products/products.service.spec.ts`.

---

#### 5. `DELETE /products/:id`
- **Exists in Backend:** YES — `server/src/products/products.controller.ts:73-82`.
- **Permitted Roles:** `OWNER` only (`@Roles(UserRole.OWNER)`).
- **Request Parameters:** Path param `id` (UUID).
- **Response Structure:** HTTP 204 No Content.
- **Validation & Business Restrictions:**
  - Rejects with `409 Conflict` if any physical inventory items exist for this product:  
    `"Cannot delete product with existing inventory items. Archive it instead by setting isActive = false."` (`products.service.ts:192-200`).
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:566-574`.

---

### 2.2 Category Endpoints Audit

#### 6. `GET /categories`
- **Exists in Backend:** YES — `server/src/categories/categories.controller.ts:42-54`.
- **Permitted Roles:** `OWNER`, `SALES_PERSON`.
- **Request Parameters:** Query param `includeInactive?: boolean` (defaults to `false` in service).
- **Response Structure:** Array of `Category` entities (`server/src/categories/category.entity.ts:10-40`):
  ```json
  [
    {
      "id": "uuid",
      "name": "Shirts & Tops",
      "description": "Formal and casual shirts for men",
      "isActive": true,
      "createdAt": "2026-11-20T10:00:00.000Z",
      "updatedAt": "2026-11-20T10:00:00.000Z"
    }
  ]
  ```
  *(Note: No `productCount` is returned in this response).*
- **Validation & Business Restrictions:** Ordered by `name ASC`.
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:186-196`.

---

#### 7. `POST /categories`
- **Exists in Backend:** YES — `server/src/categories/categories.controller.ts:33-40`.
- **Permitted Roles:** `OWNER` only (`@Roles(UserRole.OWNER)`). `SALES_PERSON` gets `403 Forbidden`.
- **Request Body DTO:** `CreateCategoryDto` (`server/src/categories/dto/create-category.dto.ts:4-21`):
  - `name: string` (Required, unique, max 100 chars).
  - `description?: string` (Optional text).
- **Response Structure:** Created `Category` entity with HTTP 201 Created.
- **Validation & Business Restrictions:**
  - Case-insensitive duplicate name check; returns `409 Conflict` (`categories.service.ts:30`).
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:151-184`.

---

#### 8. `PATCH /categories/:id`
- **Exists in Backend:** YES — `server/src/categories/categories.controller.ts:64-75`.
- **Permitted Roles:** `OWNER` only (`@Roles(UserRole.OWNER)`).
- **Request Parameters & Body DTO:** Path param `id` (UUID), body `UpdateCategoryDto` (`server/src/categories/dto/update-category.dto.ts:5-29`):
  - `name?: string`
  - `description?: string`
  - `isActive?: boolean`
- **Response Structure:** Updated `Category` entity with HTTP 200 OK.
- **Validation & Business Restrictions:** Duplicate name check against other categories; returns `409 Conflict`.
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:197-206`.

---

#### 9. `DELETE /categories/:id`
- **Exists in Backend:** YES — `server/src/categories/categories.controller.ts:77-86`.
- **Permitted Roles:** `OWNER` only (`@Roles(UserRole.OWNER)`).
- **Request Parameters:** Path param `id` (UUID).
- **Response Structure:** HTTP 204 No Content.
- **Validation & Business Restrictions:**
  - Rejects with `409 Conflict` if any products are associated with this category (`categories.service.ts:100-107`).
- **Test Coverage:** Verified in `server/test/stage3-stage4.e2e-spec.ts:575-583`.

---

## 3. PART B — UI Data Requirements Validation & Classification

| Requirement from Design Plan | Backend Support Classification | Exact Source Evidence / Mechanism |
| :--- | :--- | :--- |
| **Search by Name & SKU** | **Supported by existing backend** | `server/src/products/products.service.ts:77-80` executes SQL `(LOWER(p.name) LIKE :searchTerm OR LOWER(p.sku) LIKE :searchTerm)`. |
| **Search by Size and Colour** | **Derivable from existing responses (Client-Side Only)** | Backend SQL does NOT search size or color (`products.service.ts:75-81`). Client-side filter in `ProductsPage.tsx:160-161` performs substring matching on `p.size` and `p.color` from the loaded array. |
| **Category Filtering** | **Supported by existing backend** | `ProductQueryDto.categoryId` filters directly via `category.id = :categoryId` (`products.service.ts:83-85`). |
| **Active / Inactive Product Filtering** | **Supported by existing backend** | `ProductQueryDto.isActive` filters directly via `p.isActive = :isActive` (`products.service.ts:87-89`). |
| **Category Product Counts** | **Derivable from existing responses (Client-Side Only)** | `GET /categories` does NOT return product count (`category.entity.ts:10-40`). However, the frontend loads all products via `useQuery(['products'])` and derives `count = products.filter(p => p.categoryId === cat.id).length`. |
| **Category Deletion Restrictions** | **Supported by existing backend** | `CategoriesService.remove` (`categories.service.ts:100-107`) queries `productRepository.count` and throws `409 Conflict` if count > 0. |
| **Product Deletion Restrictions** | **Supported by existing backend** | `ProductsService.remove` (`products.service.ts:192-200`) queries `inventoryRepository.count` and throws `409 Conflict` if inventory items exist. |
| **Product SKU Changes When Inventory Exists** | **Supported by backend (Operational Risk)** | Backend permits SKU updates as long as no other product shares the SKU (`products.service.ts:119-135`). However, updating SKU will desynchronize physically printed QR tags already attached to physical stock. |
| **Product Sorting & Pagination** | **Not supported / Not approved** | Backend `ProductQueryDto` has no `limit`, `offset`, or `sortBy` fields. It hardcodes `orderBy('p.name', 'ASC')` and returns the complete product array (`products.service.ts:91-93`). |
| **Product Data Export (CSV / Excel)** | **Not supported / Not approved** | No export endpoint exists in backend controllers. Any client-side export would be an improvised feature not backed by an approved endpoint. |

---

## 4. Design Plan Discrepancies & Corrections Required

Before implementing Stage 9.2, the following discrepancies in `STAGE_9_2_DESIGN_PLAN.md` must be addressed:

1. **Remove Desktop Cost Price Column Reference:**
   - In `ProductsPage.tsx:269`, there was a legacy column header `{canEdit && <th>Cost Price</th>}`. The backend `Product` entity has no `costPrice` field (`product.entity.ts`). The design plan correctly omits cost price from the creation form, but must also ensure the desktop table view does not render an empty or confusing cost price column.
2. **Clarify Search Behavior:**
   - The design plan states: *"Search by SKU, name, color, size"*. The implementation must make clear that this search operates client-side across the loaded catalog, because `GET /products?search=...` on the backend only evaluates `name` and `sku`.
3. **Clarify Category Product Counts:**
   - The design plan includes a product count badge on category cards (e.g., `"12 Products in catalog"`). The implementation must derive this count from the client-side `products` query cache, as `GET /categories` does not return counts.
4. **Omit Export Button:**
   - The desktop ASCII wireframe in Section 5.3 showed an `[Export]` button. This must be removed, as no backend export endpoint is approved or implemented.
5. **Add SKU Modification Confirmation / Warning:**
   - Because changing a product SKU desynchronizes printed QR tags on existing physical stock, the product edit modal should display a cautionary helper text under the SKU field: *"Note: Changing the SKU identifier will cause previously printed physical barcode tags to reflect the legacy SKU."*

---
*Validation Report finalized and verified against NestJS backend source code.*
