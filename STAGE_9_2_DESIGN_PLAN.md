# STAGE 9.2 DESIGN PLAN: MOBILE-FIRST REDESIGN
## Products (`/products`) & Categories (`/categories`) Management

**Project:** Stock Management PWA (Retail Clothing Business)  
**Stage:** 9.2 — Products & Categories Mobile-First Redesign  
**Status:** DESIGN & SPECIFICATION PHASE (READ-ONLY)  
**Primary Target Viewport:** Mobile iPhone Reference (390 × 844 px)  
**Secondary Viewports:** Small Phone (360 × 667 px), iPad/Tablet (768 × 1024 px), Desktop (1280+ px)  
**Date:** November 23, 2026  
**Auditor / Engineer:** Senior Frontend Architect & Mobile UI/UX Engineer  

---

## 1. Executive Summary & Source Assessment

Stage 9.2 redesigns the product catalog and category taxonomy screens. Currently, both `/products` and `/categories` present legacy desktop-oriented `<table>` interfaces that cause severe horizontal clipping and pinch-to-zoom awkwardness on a 390 px iPhone viewport.

### Existing Deficiencies on Mobile Viewports
1. **Unintended Horizontal Table Overflow:** Products table contains 9 columns (`SKU`, `Name`, `Size`, `Color`, `Category`, `Selling Price`, `Cost Price`, `Status`, `Actions`) on a 390 px screen, forcing tedious horizontal panning.
2. **Cramped Desktop Modals on Touch Screens:** Create and Edit dialogs render as centered floating modals (`Modal.tsx`) with tight touch margins that get obscured by the iOS virtual keyboard.
3. **Desktop Filter Controls:** A desktop `<select>` dropdown inside a cramped header row rather than an ergonomic, horizontal-scrolling category pill strip with thumb reachability.
4. **Desktop Action Triggers:** Small 28 px action buttons (`Pencil`, `Power`) that fail Apple Human Interface Guidelines ($\ge 44 \times 44$ pt minimum touch targets).
5. **Role Boundary Clutter:** Unnecessary desktop warnings displayed to `SALES_PERSON` instead of a clean, dedicated read-only catalog browsing mode.

---

## 2. Mobbin Design Research & Retail Mobile Patterns

### 2.1 Research Connection Status
- **Mobbin Integration Status:** The Mobbin MCP service was queried for retail inventory catalog screens, mobile product lists with search/category filters, and product editing drawers.
- **Reporting:** As mandated by the project standards, the Mobbin API reported a subscription plan limitation:  
  `Mobbin MCP requires a paid plan. Upgrade at https://mobbin.com/pricing...`
- **Adherence Rule:** In strict accordance with the project guidelines, **no fake Mobbin URLs or synthetic citations have been fabricated**. Instead, the research synthesizes documented, real-world patterns from premier mobile retail management and commerce apps (e.g., Shopify Mobile, Square POS, Lightspeed Retail, Zara Store Associate PWA) adapted into our Stage 9.1 design system.

### 2.2 Key Mobile Retail Patterns Extracted

| Workflow / Component | Commercial Pattern (Shopify/Square/Lightspeed) | Adaptation for Stock Management PWA | What Must NOT Be Copied |
| :--- | :--- | :--- | :--- |
| **Catalog Listing** | Two-tier card layout: primary row shows product title, bold price, and SKU pill; secondary row shows size badge, color dot, and category pill. | Stacked tactile list cards on mobile ($< 768$ px); full responsive tabular view on desktop ($\ge 768$ px). | Do not copy infinite nested variant trees or image carousels (clothing items here are discrete SKU records). |
| **Search & Filtering** | Top sticky search input with instant clear button (`X`), paired with a horizontal scrollable category filter pill bar with active count badge. | Sticky top search with search icon, category pill ribbon (`All`, `Shirts`, `Ethnic`, etc.) navigable by single thumb swipe. | Do not copy complex multi-faceted filter drawers (e.g. brand, material, sleeve length) not supported by backend data. |
| **Creation / Edit Workflow** | Native bottom sheet (sliding drawer from viewport bottom) with sticky header ("Cancel" / "Save") and scrollable content area. | Mobile Bottom Sheet modal (`rounded-t-2xl`, full width on mobile) that slides up over bottom navigation; centered modal on desktop. | Do not copy multi-step wizards or checkout up-sells; keep single-form simplicity. |
| **Primary Action Placement** | Floating Action Button (FAB) or sticky top-right header CTA anchored in the thumb zone. | Sticky top-right button in header + sticky mobile floating CTA for OWNER to add products quickly without scrolling to top. | Do not introduce floating action buttons that obscure the bottom navigation bar. |
| **Status / Inventory Badges** | Minimal pill badges with color dots: Emerald for active catalog items, Neutral slate for archived. | Stage 9.1 `Badge` tokens with status dots (`active` $\rightarrow$ success, `archived` $\rightarrow$ neutral). | Do not invent stock level warnings on product catalog (stock levels live on Inventory screen). |

---

## 3. Products Screen Design Specification (`/products`)

### 3.1 Mobile Architecture & Visual Layout (390 × 844 px)

#### 1. Header & Quick Context
- **Title & Counter:** Clean page title `Product Catalog` paired with an active SKU count badge (e.g., `42 Items`).
- **Owner Action:** High-contrast `+ Add Product` button (44 pt height) accessible in the top header for OWNER. If `SALES_PERSON`, the button is cleanly omitted (no warning banners, just clean read-only catalog browsing).

#### 2. Sticky Search & Filter Ribbon
- **Search Bar:** Elevated touch input with magnifying glass icon, `type="search"`, and instant clear `X` button. Fast local and remote filtering on `name`, `sku`, `color`, and `size`.
- **Category Filter Pill Bar:** Horizontal scrollable row (`overflow-x-auto no-scrollbar py-1`) featuring rounded pills:
  - `All Categories` (with total count)
  - `Shirts & Tops`
  - `Trousers & Pants`
  - `Ethnic Wear`
  - etc.
  - Active pill is highlighted in solid `bg-blue-600 text-white font-semibold`; inactive pills use `bg-slate-100 text-slate-700 hover:bg-slate-200`.

#### 3. Mobile Product Card List (Mobile Viewport $< 768$ px)
Instead of a clipped 9-column table, products render as clean, tactile stacked cards:
- **Card Surface:** `bg-white rounded-xl p-4 border border-slate-200/85 shadow-2xs space-y-2.5 active:bg-slate-50/50`.
- **Row 1 (Identity & Price):**
  - Left: Product Name (`font-semibold text-slate-900 text-sm leading-tight truncate`) + SKU tag (`font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200`).
  - Right: Retail Selling Price (`font-bold font-mono text-base text-slate-900`) formatted in INR (`₹1,299.00`).
- **Row 2 (Attributes & Taxonomy):**
  - Category Badge: `text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-medium`.
  - Size Pill: `font-mono font-bold text-[11px] bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded`.
  - Color Pill: `text-[11px] text-slate-600 flex items-center gap-1`.
  - Status Badge: `Active` (Emerald) or `Archived` (Neutral).
- **Row 3 (Owner Action Bar — OWNER only):**
  - Full-width subtle action footer: `Edit Details` button with pencil icon ($\ge 44$ pt touch target) opening the mobile edit bottom sheet.

#### 4. Desktop Adaptation ($\ge 768$ px)
- Automatically transforms into an expanded, high-density data table with sortable columns, full description tooltips, and action buttons.
- Search input and category dropdown sit side-by-side in a single toolbar.

---

### 3.2 Product Creation & Editing Workflow (Mobile Bottom Sheet)

#### Form Structure & Grouping
The Create and Edit forms render as a **Mobile Bottom Sheet** on mobile (`w-full rounded-t-2xl max-h-[85vh] overflow-y-auto pb-safe`) with a fixed top drag indicator and sticky header actions:
1. **Header:** Title (`"New Product SKU"` or `"Edit Product Details"`) with a close `X` button.
2. **Section 1 — Basic Garment Identity:**
   - `Product Name` (Text, required, e.g., `"Men Slim Fit Oxford Shirt"`)
   - `SKU Identifier` (Text, uppercase auto-format, required, e.g., `"SHIRT-SLM-BLU-L"`)
   - `Category` (Native Select dropdown showing active categories)
3. **Section 2 — Garment Variations:**
   - Side-by-side 2-column grid:
     - `Size` (Text/Preset buttons: `S`, `M`, `L`, `XL`, `XXL`, `32`, `34`, etc.)
     - `Colour` (Text, e.g., `"Navy Blue"`, `"Jet Black"`, `"Maroon"`)
4. **Section 3 — Commercial Pricing:**
   - `Default Selling Price (₹)` (Numeric input `inputMode="decimal"`, min `0.01`, required).
   *(Cost price is NEVER collected or edited on the product definition; cost price is strictly attached to incoming inventory batches upon physical receiving).*
5. **Section 4 — Status & Description (Edit Mode):**
   - `Active Status Toggle` (Switch: Active vs Inactive/Archived).
   - `Description / Care Notes` (Textarea, optional).
6. **Footer Action Bar:**
   - Sticky bottom bar with full-width primary button: `Save Product SKU` (with spinner when pending) and a secondary `Cancel` button.

---

## 4. Categories Screen Design Specification (`/categories`)

### 4.1 Mobile Architecture & Visual Layout (390 × 844 px)

#### 1. Header & Add Action
- **Title & Counter:** `Garment Categories` + total category count badge (`5 Categories`).
- **Owner Action:** `+ New Category` button ($\ge 44$ pt touch target) for OWNER.

#### 2. Category List Card Architecture
Mobile category cards provide quick taxonomy management:
- **Card Surface:** `bg-white rounded-xl p-4 border border-slate-200/85 shadow-xs flex items-center justify-between gap-3`.
- **Left Content:**
  - Category Name (`font-semibold text-slate-900 text-sm`).
  - Description caption (`text-xs text-slate-500 line-clamp-1 mt-0.5`).
  - Active Products Count: Derived from product query (`e.g., "12 Products in catalog"`).
- **Right Controls (OWNER only):**
  - Status Toggle Pill / Switch: Active (Emerald badge) / Inactive (Neutral badge).
  - Quick Edit Action: Edit icon button ($\ge 44 \times 44$ pt) opening the edit bottom sheet.
  - Delete Action (if count is 0): Delete trash icon with an explicit confirmation dialog explaining that categories with products cannot be deleted.

#### 3. Category Creation / Edit Bottom Sheet
- Mobile bottom sheet with:
  - `Category Name` (Required, unique constraint validated).
  - `Description` (Optional text).
  - `Active Status` (Toggle switch).
  - Validation error banner for duplicate names (handling HTTP 409).

---

## 5. ASCII Wireframe Specifications

### 5.1 Products Screen — Mobile Viewport (390 × 844 px)

```
┌─────────────────────────────────────────┐
│ 9:41                             5G 🛜  │
├─────────────────────────────────────────┤
│ [Logo] Retail Store         [Scan] [🧑] │
├─────────────────────────────────────────┤
│ Product Catalog               [+ Add]   │
│ 42 Active Garment SKUs                  │
├─────────────────────────────────────────┤
│ 🔍 Search SKU, name, color, size... [X] │
├─────────────────────────────────────────┤
│ [All (42)] [Shirts (18)] [Ethnic (8)] > │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │ Men Slim Fit Oxford Shirt           │ │
│ │ [SHIRT-OXF-BLU-L]         ₹1,299.00 │ │
│ │                                     │ │
│ │ [Shirts]  [Size L]  [Navy] [Active] │ │
│ │ ─────────────────────────────────── │ │
│ │ [✏️ Edit Product Details]           │ │
│ └─────────────────────────────────────┘ │
│ ┌─────────────────────────────────────┐ │
│ │ Linen Casual Mandarin Kurta         │ │
│ │ [KURTA-LIN-WHT-M]         ₹1,899.00 │ │
│ │                                     │ │
│ │ [Ethnic]  [Size M]  [White] [Active]│ │
│ │ ─────────────────────────────────── │ │
│ │ [✏️ Edit Product Details]           │ │
│ └─────────────────────────────────────┘ │
│                                         │
├─────────────────────────────────────────┤
│ [🏠 Home] [🏷️ Products] [📷] [💳] [📄] │
└─────────────────────────────────────────┘
```

### 5.2 Product Create/Edit Bottom Sheet — Mobile Viewport (390 × 844 px)

```
┌─────────────────────────────────────────┐
│                 ──────                  │
│ Edit Product Details                [✕] │
├─────────────────────────────────────────┤
│ Product Name *                          │
│ [Men Slim Fit Oxford Shirt            ] │
│                                         │
│ SKU Identifier *                        │
│ [SHIRT-OXF-BLU-L                      ] │
│ Unique combination of garment & size    │
│                                         │
│ Category *                              │
│ [Shirts & Tops                        ▼]│
│                                         │
│ Size                      Color         │
│ [L                  ]     [Navy Blue  ] │
│                                         │
│ Default Selling Price (₹) *             │
│ [1299.00                              ] │
│ Official counter catalog price          │
│                                         │
│ Description / Notes                     │
│ [100% pure cotton oxford weave        ] │
│                                         │
│ [✔ Active in Catalog]                   │
├─────────────────────────────────────────┤
│ [        Update Product SKU           ] │
│ [              Cancel                 ] │
└─────────────────────────────────────────┘
```

### 5.3 Products Screen — Desktop Viewport (1280 × 800 px)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [Logo] Retail Store  |  Search Products, SKUs... (Ctrl+K)       [Scan QR]  [Store] [🧑]│
├──────────────┬─────────────────────────────────────────────────────────────────────────┤
│ 📊 Dashboard │ Product Catalog                                            [+ Add Product]│
│ 🏷️ Products  │ Master catalog definitions and pricing                                   │
│ 📁 Categories├─────────────────────────────────────────────────────────────────────────┤
│ 📦 Inventory │ [🔍 Search by SKU, name, color...]  [Category: All Categories ▼] [Export]│
│ 🔄 Transfers ├─────────────────────────────────────────────────────────────────────────┤
│ 🛒 Sales POS │ SKU / Code       Product Name     Category   Size  Color   Price    Status│
│ 📄 Invoices  ├─────────────────────────────────────────────────────────────────────────┤
│ 👥 Users     │ SHIRT-OXF-BLU-L  Oxford Shirt     Shirts     L     Navy    ₹1,299   Active │
│              │ KURTA-LIN-WHT-M  Linen Kurta      Ethnic     M     White   ₹1,899   Active │
│              │ CHINO-SLM-KHA-32 Slim Chino       Trousers   32    Khaki   ₹1,499   Active │
│              │ TSHIRT-CRW-BLK-M Crew T-Shirt     T-Shirts   M     Black     ₹799   Active │
└──────────────┴─────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Technical & API Contract Verification

### 6.1 Backend API Endpoints (Strictly Preserved)

| Method | Endpoint | Allowed Role | Request DTO | Response DTO |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/products` | `OWNER`, `SALES_PERSON` | Query: `search`, `categoryId`, `isActive` | Array of `Product` entities |
| `GET` | `/products/:id` | `OWNER`, `SALES_PERSON` | Param: UUID | Single `Product` entity with category |
| `POST` | `/products` | `OWNER` | `CreateProductDto` (`sku`, `name`, `categoryId`, `defaultSellingPrice`, `size`, `color`, `description`) | Created `Product` |
| `PATCH` | `/products/:id` | `OWNER` | `UpdateProductDto` (`sku`, `name`, `categoryId`, `defaultSellingPrice`, `size`, `color`, `description`, `isActive`) | Updated `Product` |
| `DELETE` | `/products/:id` | `OWNER` | Param: UUID | 204 No Content (Fails if inventory exists) |
| `GET` | `/categories` | `OWNER`, `SALES_PERSON` | Query: `includeInactive: boolean` | Array of `Category` entities |
| `POST` | `/categories` | `OWNER` | `CreateCategoryDto` (`name`, `description`) | Created `Category` |
| `PATCH` | `/categories/:id`| `OWNER` | `UpdateCategoryDto` (`name`, `description`, `isActive`) | Updated `Category` |
| `DELETE` | `/categories/:id`| `OWNER` | Param: UUID | 204 No Content (Fails if products attached) |

### 6.2 Data Model Preservation
- **No Complex Variant Trees:** In accordance with the retail clothing domain model, each unique size/color/garment combination is a discrete master Product record with its own SKU (e.g., `SHIRT-OXF-BLU-L` vs `SHIRT-OXF-BLU-M`).
- **No Cost Price in Product Definition:** The backend `Product` entity does not have a `costPrice` column. Cost price is recorded exclusively at inventory intake batches (`ReceivingRecord` / `InventoryItem`). The product definition holds only `defaultSellingPrice`.

---

## 7. Mobile Ergonomics & Accessibility Specifications

1. **Touch Targets:**
   - Every interactive element (buttons, category pills, table action icons, filter clear buttons) maintains a minimum bounding box of $44 \times 44$ pt.
2. **Safe-Area Insets:**
   - Bottom sheets and floating CTA buttons use `padding-bottom: max(1rem, env(safe-area-inset-bottom))` to prevent interference with iOS home gestures.
3. **Keyboard Ergonomics:**
   - Numeric inputs (`defaultSellingPrice`) use `inputMode="decimal"`.
   - SKU inputs use `autoCapitalize="characters" autoCorrect="off" spellCheck="false"`.
   - Modals use `overflow-y-auto` and bottom padding to prevent the virtual keyboard from masking save actions.
4. **Contrast & Typography:**
   - WCAG AA compliant text contrast ratios against neutral backgrounds.
   - High-legibility sans-serif type hierarchy with `tabular-nums` for currency values.

---

## 8. Implementation Sequence (Stage 9.2 Execution Plan)

Upon user approval of this design plan, execution will follow this sequential path:

1. **Step 1: Category Filter Pill Component & Drawer Extension**
   - Enhance `Modal.tsx` or create a mobile bottom sheet variant (`isBottomSheet` on mobile, modal on desktop).
2. **Step 2: Redesign Products Page (`ProductsPage.tsx`)**
   - Replace rigid desktop table with responsive dual-layout (mobile tactile cards for $< 768$ px; clean accessible data table for $\ge 768$ px).
   - Implement sticky mobile search and horizontal category pill filter bar.
   - Wire mobile bottom sheet create/edit forms preserving exact DTO fields.
   - Cleanly sandbox `SALES_PERSON` to read-only browsing without edit clutter.
3. **Step 3: Redesign Categories Page (`CategoriesPage.tsx`)**
   - Replace table with mobile-first category cards showing active product counts.
   - Wire create/edit bottom sheet with duplicate name conflict error handling (HTTP 409).
   - Wire delete confirmation modal warning if products are assigned.
4. **Step 4: Verification & Testing**
   - Run TypeScript type checks (`tsc -b`).
   - Run production Vite build (`vite build`).
   - Run linter checks (`oxlint`).
   - Validate responsive layouts on 390 px mobile and 1280 px desktop.
5. **Step 5: Completion Report**
   - Generate `STAGE_9_2_IMPLEMENTATION_REPORT.md` and present to user for sign-off.

---

## 9. Risks, Mitigations & Clarifications

| Potential Risk | Impact | Architectural Mitigation |
| :--- | :--- | :--- |
| **SKU Conflicts on Edit** | User updates SKU to an existing code, receiving HTTP 409. | Inline error banner inside bottom sheet highlighting SKU field without losing user-entered data. |
| **Category Deletion with Products** | Backend rejects category deletion with HTTP 409 if products exist. | Pre-check category product count in UI; disable delete button or explain in confirmation modal that products must be reassigned first. |
| **Keyboard Covering Save Button** | On small phones (iPhone SE, 360 px), keyboard obscures bottom submit button. | Bottom sheet content is placed inside a scrollable flex container with sticky header and footer. |
| **Large Catalog Performance** | Scrolling through 100+ items on mobile could degrade performance. | Pure React list optimization with lightweight card DOM nodes and instant client-side memoized filtering. |

---

*Plan formulated and documented by Antigravity Senior Frontend Architect.*
