# 🗄️ Database Visual Representation & Schema Architecture

Welcome to the **Database Visual Representation & Schema Architecture** documentation for the Stock Management System. This folder contains visual diagrams, entity relationship maps, interactive viewers, schema markup, and DDL scripts matching the application's TypeORM PostgreSQL database.

---

## 📁 Folder Contents

| File | Type | Description |
| :--- | :--- | :--- |
| **[`erd.svg`](./erd.svg)** | Scalable Vector Graphic | Crisp, high-resolution vector Entity-Relationship Diagram with dark theme, color-coded entities, and relationship paths. |
| **[`interactive-erd.html`](./interactive-erd.html)** | Standalone Web Viewer | Interactive single-page viewer with smooth pan/zoom, search filter, data dictionary tables, and status lifecycle visualizer. Double-click to open in any browser. |
| **[`schema.dbml`](./schema.dbml)** | Database Markup | Standard DBML format ready to paste into [dbdiagram.io](https://dbdiagram.io) or [dbdocs.io](https://dbdocs.io). |
| **[`schema.sql`](./schema.sql)** | PostgreSQL DDL | Complete SQL script containing `CREATE TYPE`, `CREATE TABLE`, `INDEX`, and foreign key constraints with `ON DELETE RESTRICT`. |
| **[`schema.puml`](./schema.puml)** | PlantUML | PlantUML ER diagram file for IDE previews and documentation generators. |

---

## 📊 Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users {
        uuid id PK "gen_random_uuid()"
        varchar email UK "Indexed, unique login email"
        varchar password_hash "Hidden in queries (select: false)"
        enum role "OWNER | SALES_PERSON (default: SALES_PERSON)"
        varchar full_name "User legal name"
        boolean is_active "Default true"
        timestamp created_at
        timestamp updated_at
    }

    categories {
        uuid id PK "gen_random_uuid()"
        varchar name UK "Indexed, unique category title"
        text description "Nullable"
        boolean is_active "Default true"
        timestamp created_at
        timestamp updated_at
    }

    products {
        uuid id PK "gen_random_uuid()"
        varchar sku UK "Indexed, unique Stock Keeping Unit"
        varchar name "Product title / name"
        text description "Nullable"
        uuid category_id FK "References categories(id) [RESTRICT]"
        numeric default_selling_price "Precision 12, Scale 2"
        boolean is_active "Default true"
        timestamp created_at
        timestamp updated_at
    }

    locations {
        uuid id PK "gen_random_uuid()"
        varchar code UK "Indexed, facility short code (e.g. WH-01)"
        varchar name "Facility name"
        enum type "STORE | GODOWN"
        text address "Nullable physical address"
        boolean is_active "Default true"
        timestamp created_at
        timestamp updated_at
    }

    inventory_items {
        uuid id PK "gen_random_uuid()"
        varchar item_code UK "Indexed, unique serial on QR label"
        uuid product_id FK "References products(id) [RESTRICT]"
        uuid location_id FK "References locations(id) [RESTRICT, Nullable]"
        numeric purchase_cost "Precision 12, Scale 2 (Historical cost)"
        numeric selling_price_at_receipt "Precision 12, Scale 2"
        enum status "AVAILABLE | SOLD | DAMAGED | RETURNED"
        timestamptz received_at "Default CURRENT_TIMESTAMP"
        timestamptz created_at
        timestamptz updated_at
    }

    categories ||--o{ products : "1 category has many products"
    products ||--o{ inventory_items : "1 product has many serialized units"
    locations ||--o{ inventory_items : "1 location houses many items (nullable)"
```

---

## 🔄 System Architecture & Domain Model

```mermaid
flowchart TD
    subgraph AuthModule["Authentication & Access Control"]
        U["👤 users<br/>(OWNER / SALES_PERSON)"]
    end

    subgraph CatalogModule["Product Catalog Hierarchy"]
        C["📁 categories<br/>(Groups & Classifications)"]
        P["📦 products<br/>(Master SKU & Base Price)"]
        C -->|1 : N| P
    end

    subgraph StorageModule["Storage Facilities"]
        L["🏬 locations<br/>(STORE / GODOWN)"]
    end

    subgraph InventoryModule["Serialized Unit Tracking"]
        I["🏷️ inventory_items<br/>(QR Item Code & Status)"]
        P -->|"1 : N (product_id)"| I
        L -.->|"0..1 : N (location_id)"| I
    end

    classDef auth fill:#0284c7,stroke:#0369a1,color:#fff;
    classDef cat fill:#d97706,stroke:#b45309,color:#fff;
    classDef prod fill:#2563eb,stroke:#1d4ed8,color:#fff;
    classDef loc fill:#059669,stroke:#047857,color:#fff;
    classDef inv fill:#7c3aed,stroke:#6d28d9,color:#fff;

    class U auth;
    class C cat;
    class P prod;
    class L loc;
    class I inv;
```

---

## 🏷️ Inventory Item Status Lifecycle

Each physical item has a unique QR sticker (`item_code`) and moves through strict lifecycle statuses:

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE : Checked-in at Location (received_at)
    AVAILABLE --> SOLD : Scanned at POS / Sold to Customer
    AVAILABLE --> DAMAGED : Damaged or Defective in Storage
    SOLD --> RETURNED : Customer Return Processed
    RETURNED --> AVAILABLE : Quality Inspection Passed (Restocked)
    RETURNED --> DAMAGED : Unit Unsellable / Written Off
```

- **`AVAILABLE`**: Unit is physically in stock at a `STORE` or `GODOWN`, ready for retail checkout or stock transfer.
- **`SOLD`**: Unit has been purchased by a customer.
- **`DAMAGED`**: Unit sustained breakage or defect; isolated from active sellable inventory.
- **`RETURNED`**: Unit returned by customer; quarantined pending inspection before restocking or write-off.

---

## 📋 Data Dictionary

### 1. `users`
Represents application accounts with role-based permissions.
*Entity file: `server/src/users/user.entity.ts`*

| Column | Type | Nullable | Default / Constraints | Description |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `uuid` | ❌ No | `gen_random_uuid()` | Primary Key |
| `email` | `varchar(255)` | ❌ No | `UNIQUE`, Indexed | Login email |
| `password_hash` | `varchar(255)` | ❌ No | Hidden on select (`select: false`) | Encrypted password |
| `role` | `enum (UserRole)` | ❌ No | `'SALES_PERSON'` | Roles: `OWNER`, `SALES_PERSON` |
| `full_name` | `varchar(150)` | ❌ No | — | Display / legal name |
| `is_active` | `boolean` | ❌ No | `true` | Active status |
| `created_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record creation time |
| `updated_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record last updated |

---

### 2. `categories`
Groups products into classifications (e.g. Beverages, Electronics, Garments).
*Entity file: `server/src/categories/category.entity.ts`*

| Column | Type | Nullable | Default / Constraints | Description |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `uuid` | ❌ No | `gen_random_uuid()` | Primary Key |
| `name` | `varchar(100)` | ❌ No | `UNIQUE`, Indexed | Category title |
| `description` | `text` | ⚠️ Yes | `null` | Optional description |
| `is_active` | `boolean` | ❌ No | `true` | Category active flag |
| `created_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record creation time |
| `updated_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record last updated |

---

### 3. `locations`
Physical buildings where items can be stored or sold (retail stores or bulk warehouses/godowns).
*Entity file: `server/src/locations/location.entity.ts`*

| Column | Type | Nullable | Default / Constraints | Description |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `uuid` | ❌ No | `gen_random_uuid()` | Primary Key |
| `code` | `varchar(50)` | ❌ No | `UNIQUE`, Indexed | Short code (e.g., `WH-01`, `STORE-01`) |
| `name` | `varchar(150)` | ❌ No | — | Location name |
| `type` | `enum (LocationType)` | ❌ No | — | `STORE` or `GODOWN` |
| `address` | `text` | ⚠️ Yes | `null` | Physical postal address |
| `is_active` | `boolean` | ❌ No | `true` | Operations active flag |
| `created_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record creation time |
| `updated_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record last updated |

---

### 4. `products`
Master catalog definition with universal SKU and default pricing.
*Entity file: `server/src/products/product.entity.ts`*

| Column | Type | Nullable | Default / Constraints | Description |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `uuid` | ❌ No | `gen_random_uuid()` | Primary Key |
| `sku` | `varchar(80)` | ❌ No | `UNIQUE`, Indexed | Stock Keeping Unit |
| `name` | `varchar(200)` | ❌ No | — | Product name |
| `description` | `text` | ⚠️ Yes | `null` | Detailed specification |
| `category_id` | `uuid` | ❌ No | FK -> `categories(id)` (`ON DELETE RESTRICT`) | Associated category |
| `default_selling_price` | `numeric(12,2)` | ❌ No | — | Base catalog price |
| `is_active` | `boolean` | ❌ No | `true` | Catalog listing flag |
| `created_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record creation time |
| `updated_at` | `timestamp` | ❌ No | `CURRENT_TIMESTAMP` | Record last updated |

---

### 5. `inventory_items`
Serialized individual unit tracking with QR code sticker and individual financial record.
*Entity file: `server/src/inventory/inventory-item.entity.ts`*

| Column | Type | Nullable | Default / Constraints | Description |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `uuid` | ❌ No | `gen_random_uuid()` | Primary Key |
| `item_code` | `varchar(80)` | ❌ No | `UNIQUE`, Indexed | Printed on QR sticker for barcode scanner |
| `product_id` | `uuid` | ❌ No | FK -> `products(id)` (`ON DELETE RESTRICT`) | Master product reference |
| `location_id` | `uuid` | ⚠️ Yes | FK -> `locations(id)` (`ON DELETE RESTRICT`) | Current store or godown (null if transit/sold) |
| `purchase_cost` | `numeric(12,2)` | ❌ No | — | Historical acquisition cost for this unit |
| `selling_price_at_receipt` | `numeric(12,2)` | ❌ No | — | Default price recorded at receipt |
| `status` | `enum (InventoryItemStatus)` | ❌ No | `'AVAILABLE'` | `AVAILABLE`, `SOLD`, `DAMAGED`, `RETURNED` |
| `received_at` | `timestamptz` | ❌ No | `CURRENT_TIMESTAMP` | Physical arrival timestamp |
| `created_at` | `timestamptz` | ❌ No | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `timestamptz` | ❌ No | `CURRENT_TIMESTAMP` | Record last updated |

---

## 🔐 Enumeration Definitions

### `UserRole`
*Defined in: `server/src/common/enums.ts`*
- `OWNER`: Full administrative privileges across all products, inventory adjustments, purchase costs, locations, and user accounts.
- `SALES_PERSON`: Point of sale operator; can search inventory, scan QR codes, process sales, and check location availability.

### `LocationType`
*Defined in: `server/src/common/enums.ts`*
- `STORE`: Retail storefront with direct customer checkout counter.
- `GODOWN`: Warehouse or bulk storage depot used for holding stock before transfer to stores.

### `InventoryItemStatus`
*Defined in: `server/src/common/enums.ts`*
- `AVAILABLE`: Active sellable inventory.
- `SOLD`: Checked out through point of sale.
- `DAMAGED`: Damaged during handling; quarantined.
- `RETURNED`: Customer return undergoing inspection.

---

## 🔗 Referential Integrity & Deletion Rules

All foreign keys in this database enforce **`ON DELETE RESTRICT`**:
1. **`products.category_id → categories.id`**: A category cannot be deleted if active products belong to it.
2. **`inventory_items.product_id → products.id`**: A product catalog definition cannot be deleted if physical inventory units are recorded for it.
3. **`inventory_items.location_id → locations.id`**: A location (store/godown) cannot be removed if units are currently assigned to it.

---

## 🚀 Quick Start / How to Open

1. **View Vector ERD**: Open [`erd.svg`](./erd.svg) directly in VS Code, your browser, or image preview tool.
2. **Launch Interactive Viewer**: Double-click [`interactive-erd.html`](./interactive-erd.html) to open in Chrome/Edge/Firefox for an interactive pan-zoom ERD diagram, data dictionary search, and status machine visualizer.
3. **Import to dbdiagram.io**: Copy the contents of [`schema.dbml`](./schema.dbml) into [dbdiagram.io](https://dbdiagram.io) for collaborative editing.
4. **Deploy to PostgreSQL**: Execute [`schema.sql`](./schema.sql) in `psql`, pgAdmin, or DBeaver.

