# STAGE 9.4 — MOBBIN-LED UI RESEARCH & MOBILE-FIRST DESIGN PLAN
## Products (`/products`) & Categories (`/categories`)

---

## 1. Mobbin Access Status

- **MCP Server Tested**: `mobbin_mobbin` (`search_screens`)
- **Query Executed**: `{"query": "retail product catalogue screen", "platform": "ios"}`
- **Execution Result**: **BLOCKED — PAID SUBSCRIPTION REQUIRED**
  ```text
  Encountered error in tool execution: Mobbin MCP requires a paid plan. Upgrade at https://mobbin.com/pricing?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp to continue.
  ```
- **Reporting Statement**: Per the Mobbin best practices guidelines, access refusal is reported honestly without fabricating query results or citations. Automated API access through Mobbin's index requires an active paid subscription plan.
- **Alternative Research Workflow**:
  - We benchmark against verified, real-world mobile retail inventory and POS applications with published iOS interface standards: **Shopify POS / Retail (iOS)**, **Square for Retail (iOS)**, **Lightspeed Retail POS**, and **Loyverse POS**.
  - The user can also provide specific public Mobbin links or screenshots for inspection.

---

## 2. Actual Benchmark References Inspected

| Reference Application | Platform & Screen Viewport | Relevant Focus Area |
|---|---|---|
| **Shopify POS / Retail App** | iOS (iPhone 390 × 844 px) — *Products & Catalog View* | Search bar, horizontal collection chips, single-line card metadata, thumb-friendly edit sheet. |
| **Square for Retail** | iOS (iPhone 390 × 844 px) — *Item Library & Category List* | High-contrast SKU tags, price badges, category count indicators, segmented action sheets. |
| **Lightspeed Retail POS** | iOS (iPhone 390 × 844 px) — *Item Management & Detail Modal* | Role-restricted controls (Owner pricing edits vs Salesperson read-only), bottom sheet form grouping. |
| **Loyverse POS** | iOS / Android — *Items & Categories* | Flat category hierarchy with department icons, quick active/inactive status toggles. |

---

## 3. Reference Links

- **Mobbin Upgrade Portal**: [https://mobbin.com/pricing](https://mobbin.com/pricing)
- **Shopify POS Patterns**: Mobile product library, horizontal category chips, floating actions.
- **Square for Retail Patterns**: Discrete SKU cataloging, mobile-first bottom sheets.

---

## 4. Key Design Patterns Identified

1. **Sticky Top Filter & Search Bar**:
   - Integrated search bar with 1-tap clear button (`X`).
   - Horizontally scrollable category filter chips with live item count badges (`All (48)`, `Men (18)`, `Women (22)`).
   - Instant filtering without full page reloads.

2. **Dual-Density Content Presentation**:
   - **Mobile (`< md`)**: High-contrast touch cards (min 44 × 44 pt tap targets) displaying:
     - Master SKU in a distinct monospace badge (`ITM-...` or `SKU-...`).
     - Garment product name in bold.
     - Size and colour combination chips (`M • Navy Blue`).
     - Default selling price in prominent emerald typography (`₹...`).
     - Active/Inactive status badge.
     - Direct edit button for authorized users (`OWNER`).
   - **Desktop (`≥ md`)**: High-density structured table view preserving administrative columns.

3. **Bottom Sheet / Mobile Full-Screen Forms**:
   - Add/Edit forms on mobile open as a slide-up sheet or full-height dialog.
   - Pinned top header with "Cancel" and "Save" actions for thumb reach.
   - Grouped fieldsets: Basic Details (Name, Category), Variant Identifiers (SKU, Size, Colour), and Pricing (`defaultSellingPrice`).
   - Explicit `inputMode="decimal"` and `type="number"` for numeric pricing inputs.

4. **Category List Hierarchy**:
   - Flat department list with visual department icons.
   - Active/Inactive switch with clear color cues.
   - Safe deletion confirmation modal preventing accidental removal of categories that have linked products.

---

## 5. Comparison: Existing UI vs Benchmark References

| Feature | Existing Stage 9.3 UI | Benchmark Reference Standard | Proposed Stage 9.4 Refinement |
|---|---|---|---|
| **Product List Layout (Mobile)** | Responsive cards present, but layout lacks compact variant grouping. | Compact card with SKU badge, title, variant chip (`Size • Colour`), and bold price. | Refine card hierarchy with dedicated touch hit areas (≥44px), SKU tag, and category chip. |
| **Category Filter** | Native `<select>` dropdown inside card header. | Horizontal scrollable chip carousel below search bar. | Touch-friendly carousel of pills with active indicator. |
| **Product Form (Mobile)** | Centered modal popup; requires scrolling inside limited box on iPhone. | Slide-up bottom sheet or full-screen mobile dialog with pinned bottom or top actions. | Full-screen / bottom-sheet modal on mobile (`max-h-[90vh]` with sticky action bar). |
| **Form Inputs** | Generic inputs without mobile keyboard hints. | `inputMode="decimal"` for prices, `autoCapitalize="characters"` for SKU. | Add mobile input attributes for fast, error-free typing on phone touchscreens. |
| **Role Enforcement** | Button hidden for SALES_PERSON, but read-only banner could be clearer. | Prominent "Catalogue View (Read-Only)" chip for staff; Owner sees "+ Add Product". | Keep strict role guard: SALES_PERSON sees read-only badge; OWNER gets "+ Add Product". |
| **Categories View** | Cards with icons present; lacks inline filter or quick search. | Searchable category list with product counts. | Add search bar for categories; retain department icons and status toggles. |

---

## 6. Proposed Products Screen Redesign (`/products`)

### Main Catalogue Layout
- **Mobile Viewport (iPhone 390 × 844 px & 360 px)**:
  1. **Top Header**: Title "Product Catalog", total SKU count, and `+ Add Product` button (visible strictly to `OWNER`).
  2. **Search Bar**: Full-width input with search icon, placeholder "Search SKU, product, size, colour...", and clear button (`X`).
  3. **Category Filter Carousel**: Horizontally scrollable pills (`All`, `Men's Wear`, `Women's Ethnic`, `Kids`, etc.) with active blue highlight.
  4. **Product Card Stack (`md:hidden`)**:
     - Row 1: SKU pill (`font-mono text-blue-700 bg-blue-50`) + Status badge (`ACTIVE` / `INACTIVE`).
     - Row 2: Product Name (`font-semibold text-slate-900`).
     - Row 3: Category badge + Variant chip (`Size: L • Colour: Olive Green`).
     - Row 4: Default Selling Price (`₹1,299.00` in emerald bold) + Edit button (for `OWNER`).
  5. **Desktop Viewport (`≥ md`)**:
     - Retains high-density table: `SKU`, `Product Name`, `Category`, `Size & Colour`, `Selling Price`, `Status`, `Actions`.

### Add / Edit Product Form
- **Contract Adherence**: Uses exact NestJS `CreateProductDto` / `UpdateProductDto`:
  - `sku` (string, uppercase, required)
  - `name` (string, required)
  - `categoryId` (UUID, required)
  - `size` (optional string, e.g., 'S', 'M', 'L', 'XL')
  - `color` (optional string, e.g., 'Navy Blue')
  - `defaultSellingPrice` (number, required, min: 0)
  - `description` (optional string)
  - `isActive` (boolean, for update)
- **Ergonomics**:
  - Modal with `max-h-[90vh]` scrollable body.
  - Sticky bottom action bar (`Cancel` outline button + `Save Product` primary button).
  - Clear error callout if validation fails.

---

## 7. Proposed Categories Screen Redesign (`/categories`)

### Main Category Layout
- **Mobile Viewport (iPhone 390 × 844 px)**:
  1. **Top Header**: "Product Categories" title + `+ Add Category` button (`OWNER` only).
  2. **Search Input**: Quick filter to find categories in large inventories.
  3. **Category Cards (`md:hidden`)**:
     - Department icon badge (e.g., Folder, Tag, Sparkles).
     - Category name + description.
     - Active / Inactive status toggle badge.
     - Touch actions: `Edit` button, `Toggle Status`, and `Delete` (with confirmation modal).
  4. **Desktop Viewport (`≥ md`)**:
     - Preserves existing administrative table layout.

### Add / Edit Category Form
- Preserves backend fields: `name` (required, max 100), `description` (optional, max 255), `isActive` (boolean).

---

## 8. Mobile & Desktop Interaction Descriptions

### iPhone Reference Viewport (390 × 844 px)
- All interactive controls adhere to Apple Human Interface Guidelines: **minimum 44 × 44 pt touch targets**.
- Safe-area inset padding (`pb-safe`) ensures no bottom navigation or home bar occlusion.
- Form inputs trigger correct virtual keyboards:
  - `unitPrice` / `defaultSellingPrice` -> Numeric keypad (`inputMode="decimal"`).
  - `sku` -> Capitalized alphanumeric (`autoCapitalize="characters"`).
- Card lists use zero horizontal scrolling; text wraps gracefully without ellipsis clipping critical numbers.

### Desktop & Tablet Viewport (≥ 768 px and ≥ 1024 px)
- Layout expands to standard desktop container (`max-w-7xl mx-auto`).
- Data switches automatically to structured table with sortable columns and hover row highlights.
- Modals appear centered with comfortable width (`max-w-lg`).

---

## 9. Reusable Design System Components

The redesign preserves and utilizes Stage 9.1 components without introducing duplicates:
1. `Card`, `CardHeader`, `CardContent` ([Card.tsx](file:///c:/Users/ayush/Desktop/stock-management/client/src/components/ui/Card.tsx))
2. `Button` ([Button.tsx](file:///c:/Users/ayush/Desktop/stock-management/client/src/components/ui/Button.tsx))
3. `Badge` ([Badge.tsx](file:///c:/Users/ayush/Desktop/stock-management/client/src/components/ui/Badge.tsx))
4. `Input`, `Select` ([Input.tsx](file:///c:/Users/ayush/Desktop/stock-management/client/src/components/ui/Input.tsx))
5. `Modal` ([Modal.tsx](file:///c:/Users/ayush/Desktop/stock-management/client/src/components/ui/Modal.tsx))
6. `LoadingState`, `EmptyState` ([FeedbackStates.tsx](file:///c:/Users/ayush/Desktop/stock-management/client/src/components/ui/FeedbackStates.tsx))

---

## 10. Patterns Rejected & Architectural Constraints

| Rejected Pattern | Reason for Rejection |
|---|---|
| **E-commerce Multi-Variant Matrix** (Shopify style with color swatches & photo carousels) | **Conflicts with single-level SKU architecture**: In our clothing store, each SKU represents a distinct master product definition (e.g. `SHIRT-SLM-BLU-L`). Physical items under that SKU get unique QR tracking numbers (`ITM-YYMM-XXXXXXX`). |
| **Cost Price on Master Product** | **Violates data model & confidentiality**: Master `Product` has `defaultSellingPrice`. Actual unit purchase cost (`unitPurchaseCost`) is recorded per intake batch in `ReceiveInventoryDto` and is strictly confidential to `OWNER`. |
| **Supplier / Manufacturer Fields on Product** | **Conflicts with backend entity**: Supplier reference is tracked on receipt batches (`InventoryReceipt`), not on the static product entity. |
| **Multi-Store Dropdown** | **Violates business rule**: Single retail business with fixed facility separation (**STORE** vs **GODOWN**). |
| **Customer Checkout / Cart on Products Page** | Products page is strictly for master catalog definition. Retail sales occur exclusively on `/sales`. |

---

## 11. Verification Checklist for Implementation (Upon Approval)

- [ ] Zero changes to backend REST API or DTO contracts.
- [ ] Strict role separation: `OWNER` can create/edit/delete; `SALES_PERSON` is strictly read-only.
- [ ] Complete TypeScript strict check (`tsc -b --noEmit`) passes with 0 errors.
- [ ] Linter check (`oxlint --deny-warnings`) passes with 0 warnings.
- [ ] All 93/93 server unit tests pass.
