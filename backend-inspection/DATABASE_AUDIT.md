# Database Audit

> All findings based on actual TypeORM entity source code. No assumptions made.

---

## Registered Entities (AppModule)

The following entities are registered in `TypeOrmModule.forRootAsync()` in `src/app.module.ts`:

1. `User` — `src/users/user.entity.ts`
2. `Location` — `src/locations/location.entity.ts`
3. `Category` — `src/categories/category.entity.ts`
4. `Product` — `src/products/product.entity.ts`
5. `InventoryItem` — `src/inventory/inventory-item.entity.ts`

**`synchronize: false`** — TypeORM will NOT auto-sync schema to the database. Manual migrations are required. ⚠️ No migration files exist yet.

---

## Enum Definitions

Defined in `src/common/enums.ts`:

### `UserRole`
```typescript
OWNER = 'OWNER'
SALES_PERSON = 'SALES_PERSON'
```
Stored as PostgreSQL `enum` type on the `users` table. Matches business requirement (2 roles, no MANAGER or STORE_KEEPER).

### `LocationType`
```typescript
STORE = 'STORE'
GODOWN = 'GODOWN'
```
Stored as PostgreSQL `enum` type on the `locations` table. Matches business requirement (one STORE, one GODOWN).

### `InventoryItemStatus`
```typescript
AVAILABLE = 'AVAILABLE'
SOLD = 'SOLD'
DAMAGED = 'DAMAGED'
RETURNED = 'RETURNED'
```
Stored as PostgreSQL `enum` type on the `inventory_items` table.

---

## Entity Definitions

### 1. `users` table

**File:** `src/users/user.entity.ts`

| Column | TypeORM Type | PG Type | Nullable | Default | Constraints |
|--------|-------------|---------|----------|---------|-------------|
| `id` | `PrimaryGeneratedColumn('uuid')` | `uuid` | No | gen_random_uuid() | PK |
| `email` | `varchar(255)` | `varchar(255)` | No | — | UNIQUE INDEX |
| `password_hash` | `varchar(255)` | `varchar(255)` | No | — | `select: false` (never returned in queries) |
| `role` | `enum(UserRole)` | `enum` | No | `SALES_PERSON` | — |
| `full_name` | `varchar(150)` | `varchar(150)` | No | — | — |
| `is_active` | `boolean` | `boolean` | No | `true` | — |
| `created_at` | `CreateDateColumn` | `timestamptz` | No | NOW() | — |
| `updated_at` | `UpdateDateColumn` | `timestamptz` | No | NOW() | — |

**Notable:** `passwordHash` uses `select: false` — will not appear in `SELECT *` queries unless explicitly selected. This is correct security practice.

**Missing column:** No `phone_number` column, though WhatsApp invoice delivery is a requirement. Phone number will be needed for WhatsApp messaging.

---

### 2. `locations` table

**File:** `src/locations/location.entity.ts`

| Column | TypeORM Type | PG Type | Nullable | Default | Constraints |
|--------|-------------|---------|----------|---------|-------------|
| `id` | `PrimaryGeneratedColumn('uuid')` | `uuid` | No | gen_random_uuid() | PK |
| `code` | `varchar(50)` | `varchar(50)` | No | — | UNIQUE INDEX |
| `name` | `varchar(150)` | `varchar(150)` | No | — | — |
| `type` | `enum(LocationType)` | `enum` | No | — | — |
| `address` | `text` | `text` | Yes | NULL | — |
| `is_active` | `boolean` | `boolean` | No | `true` | — |
| `created_at` | `CreateDateColumn` | `timestamptz` | No | NOW() | — |
| `updated_at` | `UpdateDateColumn` | `timestamptz` | No | NOW() | — |

**Design note:** No uniqueness constraint on `type`. Nothing prevents creating two `STORE` or two `GODOWN` locations at the database level. The business requirement calls for exactly one of each.

---

### 3. `categories` table

**File:** `src/categories/category.entity.ts`

| Column | TypeORM Type | PG Type | Nullable | Default | Constraints |
|--------|-------------|---------|----------|---------|-------------|
| `id` | `PrimaryGeneratedColumn('uuid')` | `uuid` | No | gen_random_uuid() | PK |
| `name` | `varchar(100)` | `varchar(100)` | No | — | UNIQUE INDEX |
| `description` | `text` | `text` | Yes | NULL | — |
| `is_active` | `boolean` | `boolean` | No | `true` | — |
| `created_at` | `CreateDateColumn` | `timestamptz` | No | NOW() | — |
| `updated_at` | `UpdateDateColumn` | `timestamptz` | No | NOW() | — |

---

### 4. `products` table

**File:** `src/products/product.entity.ts`

| Column | TypeORM Type | PG Type | Nullable | Default | Constraints |
|--------|-------------|---------|----------|---------|-------------|
| `id` | `PrimaryGeneratedColumn('uuid')` | `uuid` | No | gen_random_uuid() | PK |
| `sku` | `varchar(80)` | `varchar(80)` | No | — | UNIQUE INDEX |
| `name` | `varchar(200)` | `varchar(200)` | No | — | — |
| `description` | `text` | `text` | Yes | NULL | — |
| `category_id` | FK → `categories.id` | `uuid` | No | — | FK, RESTRICT on delete |
| `default_selling_price` | `numeric(12,2)` | `numeric` | No | — | — |
| `is_active` | `boolean` | `boolean` | No | `true` | — |
| `created_at` | `CreateDateColumn` | `timestamptz` | No | NOW() | — |
| `updated_at` | `UpdateDateColumn` | `timestamptz` | No | NOW() | — |

**Type issue:** `defaultSellingPrice` is typed as `string` in TypeScript (TypeORM returns `numeric` as string). Downstream code will need explicit `parseFloat()` or `Decimal` handling for arithmetic.

---

### 5. `inventory_items` table

**File:** `src/inventory/inventory-item.entity.ts`

| Column | TypeORM Type | PG Type | Nullable | Default | Constraints |
|--------|-------------|---------|----------|---------|-------------|
| `id` | `PrimaryGeneratedColumn('uuid')` | `uuid` | No | gen_random_uuid() | PK |
| `item_code` | `varchar(80)` | `varchar(80)` | No | — | UNIQUE INDEX (QR identity) |
| `product_id` | FK → `products.id` | `uuid` | No | — | FK, RESTRICT on delete |
| `location_id` | FK → `locations.id` | `uuid` | Yes | NULL | FK, RESTRICT on delete |
| `purchase_cost` | `numeric(12,2)` | `numeric` | No | — | — |
| `selling_price_at_receipt` | `numeric(12,2)` | `numeric` | No | — | — |
| `status` | `enum(InventoryItemStatus)` | `enum` | No | `AVAILABLE` | — |
| `received_at` | `timestamptz` | `timestamptz` | No | CURRENT_TIMESTAMP | — |
| `created_at` | `CreateDateColumn` | `timestamptz` | No | NOW() | — |
| `updated_at` | `UpdateDateColumn` | `timestamptz` | No | NOW() | — |

**Design note:** `location_id` is nullable — an item with `location = null` is in an undefined location. This could represent items in transit or not yet placed. Worth documenting the intended meaning.

**Type issue:** `purchaseCost` and `sellingPriceAtReceipt` returned as `string` from TypeORM (same as Product issue above).

---

## Relationships

| From Entity | Type | To Entity | FK Column | On Delete |
|-------------|------|-----------|-----------|-----------|
| `Product` | ManyToOne | `Category` | `category_id` | RESTRICT |
| `InventoryItem` | ManyToOne | `Product` | `product_id` | RESTRICT |
| `InventoryItem` | ManyToOne | `Location` | `location_id` | RESTRICT |

**Missing relationships (not yet modeled):**
- `Sale` → `User` (who made the sale)
- `Sale` → `InventoryItem[]` (items in the sale)
- `Sale` → (invoice metadata)

---

## Missing Entities (Business Requirements Not Modeled)

| Entity | Purpose | Status |
|--------|---------|--------|
| `Sale` / `sales` | Records a sales transaction | ❌ Missing |
| `SaleItem` / `sale_items` | Line items in a sale (links Sale ↔ InventoryItem) | ❌ Missing |
| `Invoice` / `invoices` | Generated invoice record (WhatsApp delivery tracking) | ❌ Missing |

---

## Database Integrity Issues

| Issue | Severity | Description |
|-------|----------|-------------|
| No unique constraint on `locations.type` | Medium | Nothing prevents 2 STOREs or 2 GODOWNs |
| `numeric` columns typed as `string` | Medium | Floating-point arithmetic errors if not handled carefully |
| `location_id` nullable without documented semantics | Low | Unclear what NULL location means for an inventory item |
| No composite unique constraint on `item_code` format | Low | Item code format/pattern not enforced at DB level |
| No `phone_number` on `User` for WhatsApp | High | Cannot deliver invoices via WhatsApp without customer phone |

---

## Migration Status

| Status | Detail |
|--------|--------|
| `synchronize: false` | ✅ Correctly disabled for production safety |
| Migration files | ❌ **Zero migration files exist** |
| Migration directory | ❌ No `src/migrations/` directory |
| TypeORM CLI config | ❌ Not configured in `package.json` or `ormconfig` |

**All five tables must be created by migrations before the application can function.**

---

## Entity Relationship Diagram

```mermaid
erDiagram
    users {
        uuid id PK
        varchar_255 email UK
        varchar_255 password_hash
        enum role
        varchar_150 full_name
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    categories {
        uuid id PK
        varchar_100 name UK
        text description
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    locations {
        uuid id PK
        varchar_50 code UK
        varchar_150 name
        enum type
        text address
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    products {
        uuid id PK
        varchar_80 sku UK
        varchar_200 name
        text description
        uuid category_id FK
        numeric_12_2 default_selling_price
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    inventory_items {
        uuid id PK
        varchar_80 item_code UK
        uuid product_id FK
        uuid location_id FK
        numeric_12_2 purchase_cost
        numeric_12_2 selling_price_at_receipt
        enum status
        timestamptz received_at
        timestamptz created_at
        timestamptz updated_at
    }

    categories ||--o{ products : "has"
    products ||--o{ inventory_items : "instances"
    locations ||--o{ inventory_items : "stores"
```

---

## Planned Entity Relationship Diagram (Including Missing Entities)

The following entities will be needed to satisfy business requirements:

```mermaid
erDiagram
    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        enum role
        varchar full_name
        varchar phone_number
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    categories ||--o{ products : "categorizes"
    products ||--o{ inventory_items : "instances"
    locations ||--o{ inventory_items : "stores"
    users ||--o{ sales : "records"
    sales ||--|{ sale_items : "contains"
    inventory_items ||--o| sale_items : "sold via"
    sales ||--o| invoices : "generates"

    sales {
        uuid id PK
        uuid sold_by_user_id FK
        numeric_12_2 total_amount
        varchar customer_name
        varchar customer_phone
        timestamptz sold_at
        timestamptz created_at
    }

    sale_items {
        uuid id PK
        uuid sale_id FK
        uuid inventory_item_id FK
        numeric_12_2 sale_price
    }

    invoices {
        uuid id PK
        uuid sale_id FK
        varchar whatsapp_status
        timestamptz sent_at
        text invoice_data
    }
```
