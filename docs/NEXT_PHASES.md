# 🚀 Project Roadmap & Implementation Phases

This document outlines the systematic, phased implementation roadmap for the **Stock Management System**, building upon the existing **Phase 0 Foundation** (completed React 19 PWA frontend and foundational TypeORM PostgreSQL schema documented in [`docs/database/`](./database/README.md)).

---

## 📍 Current Project State (Phase 0 Complete)

| Component | Current State | Details |
| :--- | :---: | :--- |
| **Frontend PWA** (`client/`) | ✅ **Completed** | Full application shell, responsive desktop/tablet/mobile layout, dark navy theme, role switcher (Admin / Employee), POS sales interface, stock transfer wizard, physical item QR camera scanner (`html5-qrcode`), and production PWA assets. |
| **Foundation Schema** (`docs/database/`) | ✅ **Documented & Modeled** | 5 core tables defined in DBML, SQL, ERD, and TypeORM entities: `users`, `categories`, `products`, `locations`, `inventory_items`. |
| **NestJS Backend** (`server/`) | ⏳ **Scaffolded** | NestJS 12, TypeORM configuration, Global Validation Pipe, CORS configured; builds cleanly with `nest build`. |

---

## 🗺️ High-Level Phase Overview

```mermaid
flowchart LR
    P0["Phase 0<br/>Frontend & Core Schema<br/>(COMPLETED)"]
    P1["Phase 1<br/>Database Expansion &<br/>Migrations"]
    P2["Phase 2<br/>Auth & Catalog<br/>APIs"]
    P3["Phase 3<br/>Inventory, QR Intake<br/>& Transfers"]
    P4["Phase 4<br/>POS Checkout &<br/>Sales Deductions"]
    P5["Phase 5<br/>Invoicing & WhatsApp<br/>Dispatch"]
    P6["Phase 6<br/>Client-Server<br/>Integration & E2E"]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

---

## 📦 Phase 1: Database Schema Expansion & Migrations

### Objective
Expand the existing PostgreSQL schema in [`docs/database/schema.sql`](./database/schema.sql) and `server/src/` to support the complete business lifecycle: transfers between facilities, point-of-sale customer transactions, line-item tracking, and digital tax invoices.

### 1.1 New Entities & Tables to Implement
Refer to existing schema naming conventions (`snake_case` in SQL, `camelCase` in TypeORM):

1. **`stock_transfers` & `stock_transfer_items`**:
   - `stock_transfers`: `id (uuid)`, `transfer_number (varchar UK)`, `source_location_id (FK locations)`, `destination_location_id (FK locations)`, `status (enum: PENDING, IN_TRANSIT, COMPLETED, CANCELLED)`, `initiated_by (FK users)`, `received_by (FK users, nullable)`, `notes (text)`, `created_at`, `completed_at`.
   - `stock_transfer_items`: `id (uuid)`, `transfer_id (FK stock_transfers)`, `item_id (FK inventory_items)`, `product_id (FK products)`.
2. **`sales` & `sale_items`**:
   - `sales`: `id (uuid)`, `sale_number (varchar UK)`, `location_id (FK locations)`, `customer_name (varchar)`, `customer_phone (varchar)`, `subtotal (numeric 12,2)`, `tax_amount (numeric 12,2)`, `discount_amount (numeric 12,2)`, `grand_total (numeric 12,2)`, `payment_method (enum: CASH, UPI, CARD)`, `sold_by (FK users)`, `created_at`.
   - `sale_items`: `id (uuid)`, `sale_id (FK sales)`, `item_id (FK inventory_items, unique unit)`, `product_id (FK products)`, `unit_price (numeric 12,2)`.
3. **`invoices`**:
   - `invoices`: `id (uuid)`, `invoice_number (varchar UK)`, `sale_id (FK sales UK)`, `customer_name (varchar)`, `customer_phone (varchar)`, `amount (numeric 12,2)`, `status (enum: ISSUED, PAID, CANCELLED)`, `whatsapp_status (enum: PENDING, SENT, DELIVERED, FAILED)`, `whatsapp_error (text, nullable)`, `issued_at`.

### 1.2 Database Seeding & Migrations
- Set up TypeORM CLI migration runner (`npm run migration:generate`, `npm run migration:run`).
- Fix `app.module.ts` configuration to align `DB_NAME` / `DB_DATABASE` from `.env`.
- Create seed script `server/src/database/seeds/init.seed.ts`:
  - 1 Default Store: `STR-01` (Main Retail Store)
  - 1 Default Godown: `GDN-01` (Central Warehouse)
  - 1 Owner User: `admin@stockmgmt.local` (Bcrypt hashed password)
  - 1 Salesperson User: `store@stockmgmt.local`
  - Initial product categories & sample SKUs.

### Deliverables & Acceptance Criteria
- [ ] Updated `docs/database/schema.sql`, `erd.svg`, and `interactive-erd.html` reflecting new tables.
- [ ] TypeORM entities created in `server/src/transfers/`, `server/src/sales/`, and `server/src/invoices/`.
- [ ] Database migration successfully generates tables with foreign keys and `RESTRICT` delete rules.
- [ ] Seeder populates initial locations and users without errors.

---

## 🔐 Phase 2: Authentication, Security & Catalog APIs

### Objective
Implement secure JWT authentication, role-based route guards, and master catalog CRUD operations in NestJS.

### 2.1 Modules to Build
1. **`AuthModule` (`server/src/auth/`)**:
   - Passwords hashed using `bcrypt` (minimum 10 salt rounds).
   - Passport JWT strategy: `POST /api/auth/login`, `GET /api/auth/me`.
   - `@Roles('OWNER', 'SALES_PERSON')` custom decorator and `RolesGuard`.
2. **`CategoriesModule` (`server/src/categories/`)**:
   - `GET /api/categories` (Public to authenticated staff)
   - `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id` (`OWNER` only).
3. **`ProductsModule` (`server/src/products/`)**:
   - `GET /api/products` (Searchable by SKU, name, or category).
   - `POST /api/products` (Create master SKU with validation for uniqueness).
   - `PUT /api/products/:id` (`OWNER` only).
4. **`LocationsModule` (`server/src/locations/`)**:
   - `GET /api/locations` (List Store and Godown facilities).

### Deliverables & Acceptance Criteria
- [ ] Login returns signed JWT with user role, name, and default location.
- [ ] Salesperson role blocked from mutating products or categories with HTTP 403 Forbidden.
- [ ] Validation pipes reject malformed SKUs or negative prices.

---

## 📦 Phase 3: Serialized Inventory Intake & Stock Transfers

### Objective
Enable physical item intake with individual QR codes and atomic stock transfers between the Godown and Retail Store.

### 3.1 Serialized Intake (`server/src/inventory/`)
- **Endpoints**:
  - `POST /api/inventory/receive`: Batch intake endpoint accepting `productId`, `locationId` (typically Godown), `purchaseCost`, and an array of unique `itemCodes` (QR identifiers).
  - `GET /api/inventory/lookup?qr=...`: Real-time camera scanner lookup returning product details, current location, and status.
  - `GET /api/inventory/summary`: Aggregated matrix of Store stock vs Godown stock per SKU.
  - `GET /api/inventory/items`: Paginated list of physical units filterable by location and status.
- **Constraints**:
  - Enforce item-level QR code uniqueness across the entire database.
  - Automatically set initial status to `AVAILABLE`.

### 3.2 Inter-Facility Stock Transfers (`server/src/transfers/`)
- **Endpoints**:
  - `POST /api/transfers`: Create transfer request (`sourceLocationId`, `destinationLocationId`, list of `itemCodes` or quantity).
  - `GET /api/transfers`: History and active movement logs.
  - `PATCH /api/transfers/:id/dispatch`: Move items from source location to in-transit (set `location_id = NULL` or track transit status).
  - `PATCH /api/transfers/:id/receive`: Atomic receipt at destination facility (updates each physical item's `location_id` to destination and marks transfer `COMPLETED`).
- **Validation**:
  - Prevent transfers where source equals destination.
  - Verify every transferred physical item is currently `AVAILABLE` at the source location.

### Deliverables & Acceptance Criteria
- [ ] Bulk QR intake inserts records inside a single database transaction.
- [ ] Items cannot be received or transferred when offline (guaranteed by backend validation).
- [ ] Item history and location transitions are 100% accurate under concurrency.

---

## 🛒 Phase 4: Point-of-Sale (POS) Checkout & Sales Deduction

### Objective
Process retail sales at the Store counter, atomically deduct physical inventory from `AVAILABLE` to `SOLD`, and prevent overselling or invalid item selection.

### 4.1 Sales Processing (`server/src/sales/`)
- **Endpoints**:
  - `POST /api/sales`: Process new sale with customer info, payment type, and sold item IDs.
  - `GET /api/sales`: Retrieve sales audit ledger.
  - `GET /api/sales/:id`: Single sale receipt with line items and linked invoice.
- **Transactional Atomic Deduction**:
  - Must run within a TypeORM database transaction (`queryRunner` / `EntityManager.transaction`).
  - Lock candidate `inventory_items` (`Pessimistic Write Lock`).
  - Verify all items are currently located at the selling store (`location_id = store.id`) and status is `AVAILABLE`.
  - Update `inventory_items.status = 'SOLD'`.
  - Automatically generate the corresponding `sales` and `sale_items` records.
  - Trigger invoice creation event.

### Deliverables & Acceptance Criteria
- [ ] Selling an item already marked `SOLD` or located in the `GODOWN` returns HTTP 400 with a descriptive error.
- [ ] If any item in the basket fails verification, the entire transaction rolls back cleanly.

---

## 📄 Phase 5: Invoicing & WhatsApp Messaging Pipeline

### Objective
Generate compliance-ready tax invoices and dispatch digital copies directly to customer WhatsApp numbers via backend messaging services.

### 5.1 Invoicing Service (`server/src/invoices/`)
- Auto-generate sequential invoice numbers (e.g. `INV-2026-0001`).
- Compute GST breakdown (CGST + SGST or IGST) based on product category.
- Render clean printable receipt / PDF.
- `GET /api/invoices`: Invoice listing with payment and delivery tracking.
- `POST /api/invoices/:id/send-whatsapp`: Retry WhatsApp dispatch.

### 5.2 WhatsApp Dispatch Pipeline
- **Security Boundary**: WhatsApp API tokens and webhook secrets are stored exclusively in backend environment variables (`server/.env`).
- **Provider Options**: Meta WhatsApp Cloud API or Twilio WhatsApp Messaging API.
- **Message Content**:
  - Customer personalized greeting.
  - Itemized receipt summary with total amount.
  - Secure PDF receipt link or media attachment.
- **Delivery Status Tracking**:
  - Status updates (`PENDING` $\rightarrow$ `SENT` $\rightarrow$ `DELIVERED` $\rightarrow$ `FAILED`).
  - Error capture on phone number formatting or network timeouts.

### Deliverables & Acceptance Criteria
- [ ] Completed sales immediately create an `invoices` entry with status `PAID`.
- [ ] WhatsApp message sent to valid customer mobile number with status reported to frontend.
- [ ] Failed messages expose a one-click retry button in the UI.

---

## 🔗 Phase 6: Frontend-Backend Integration & PWA Deployment

### Objective
Replace the frontend mock service layer with live HTTP calls, verify mobile camera QR workflows, and prepare production deployment.

### 6.1 Client API Integration (`client/src/services/`)
- Wire `client/src/services/apiClient.ts` to live NestJS endpoints.
- Update `productService`, `inventoryService`, `transferService`, `saleService`, and `invoiceService` to invoke real REST endpoints.
- Implement TanStack Query cache invalidation so stock changes refresh across pages instantly.
- Replace mock auth with real JWT session storage and HTTP 401 redirect handling.

### 6.2 Hardware QR Testing & Mobile Optimization
- Test camera barcode scanner on real iOS (Safari) and Android (Chrome) devices.
- Verify camera autofocus, flashlight toggle (if supported), and barcode/QR sticker recognition speed.
- Verify "Add to Home Screen" PWA install prompt.

### 6.3 Deployment & Containerization
- **Backend**: Multi-stage `Dockerfile` running NestJS in production mode behind PM2 or Docker Compose.
- **Database**: PostgreSQL 16 on managed cloud or Docker with daily backups.
- **Frontend**: Nginx container serving optimized static assets with gzip/brotli compression and HTTPS.

---

## 📅 Suggested Execution Timeline

| Milestone | Target Scope | Estimated Effort |
| :--- | :--- | :---: |
| **Phase 1** | Schema Expansion, Entities & Database Migrations | 2–3 Days |
| **Phase 2** | JWT Authentication, Roles Guard & Catalog CRUD | 2 Days |
| **Phase 3** | Inventory Receiving, QR Code Scanner Lookup & Transfers | 3–4 Days |
| **Phase 4** | POS Checkout Transaction & Atomic Inventory Deductions | 2–3 Days |
| **Phase 5** | Invoicing Engine & WhatsApp Business API Integration | 3 Days |
| **Phase 6** | End-to-End Client Wiring, Device Testing & Dockerization | 3–4 Days |
