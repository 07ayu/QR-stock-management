-- =============================================================================
-- Stock Management System - PostgreSQL Schema DDL
-- Generated from TypeORM entities
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- ENUM TYPES
-- -----------------------------------------------------------------------------

DO $$ BEGIN
    CREATE TYPE user_role_enum AS ENUM ('OWNER', 'SALES_PERSON');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE location_type_enum AS ENUM ('STORE', 'GODOWN');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE inventory_item_status_enum AS ENUM ('AVAILABLE', 'SOLD', 'DAMAGED', 'RETURNED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- -----------------------------------------------------------------------------
-- TABLE: users
-- Description: System users and authentication credentials with role-based access.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role_enum NOT NULL DEFAULT 'SALES_PERSON',
    full_name VARCHAR(150) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email ON users(email);

COMMENT ON TABLE users IS 'System users with role-based permissions';
COMMENT ON COLUMN users.email IS 'Unique login identifier';
COMMENT ON COLUMN users.password_hash IS 'Encrypted password hash (hidden in entity default selects)';
COMMENT ON COLUMN users.role IS 'Authorization role: OWNER or SALES_PERSON';

-- -----------------------------------------------------------------------------
-- TABLE: categories
-- Description: Product categorization and classification groups.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_name ON categories(name);

COMMENT ON TABLE categories IS 'Classification categories for products';
COMMENT ON COLUMN categories.name IS 'Unique human-readable category name';

-- -----------------------------------------------------------------------------
-- TABLE: locations
-- Description: Physical storage points, stores, and warehouses/godowns.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    type location_type_enum NOT NULL,
    address TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_locations_code ON locations(code);

COMMENT ON TABLE locations IS 'Storage and sales locations (Stores, Godowns)';
COMMENT ON COLUMN locations.code IS 'Unique code for labeling and quick scanning';
COMMENT ON COLUMN locations.type IS 'Physical location type: STORE or GODOWN';

-- -----------------------------------------------------------------------------
-- TABLE: products
-- Description: Master catalog items with base SKU and pricing.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(80) NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    category_id UUID NOT NULL,
    default_selling_price NUMERIC(12, 2) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id)
        REFERENCES categories(id)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);

COMMENT ON TABLE products IS 'Master catalog definitions with SKU and price point';
COMMENT ON COLUMN products.sku IS 'Unique Stock Keeping Unit barcode / identifier';
COMMENT ON COLUMN products.category_id IS 'Foreign key linking product to its category';

-- -----------------------------------------------------------------------------
-- TABLE: inventory_items
-- Description: Individual unit tracking with QR serial codes and status.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_code VARCHAR(80) NOT NULL,
    product_id UUID NOT NULL,
    location_id UUID,
    purchase_cost NUMERIC(12, 2) NOT NULL,
    selling_price_at_receipt NUMERIC(12, 2) NOT NULL,
    status inventory_item_status_enum NOT NULL DEFAULT 'AVAILABLE',
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inventory_items_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_inventory_items_location
        FOREIGN KEY (location_id)
        REFERENCES locations(id)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_items_item_code ON inventory_items(item_code);
CREATE INDEX IF NOT EXISTS idx_inventory_items_product_id ON inventory_items(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_location_id ON inventory_items(location_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_status ON inventory_items(status);

COMMENT ON TABLE inventory_items IS 'Serialized individual physical inventory units';
COMMENT ON COLUMN inventory_items.item_code IS 'Unique serial number printed on QR stickers';
COMMENT ON COLUMN inventory_items.purchase_cost IS 'Acquisition cost for this specific piece';
COMMENT ON COLUMN inventory_items.selling_price_at_receipt IS 'Base selling price at time unit was checked in';
COMMENT ON COLUMN inventory_items.status IS 'Current item state: AVAILABLE, SOLD, DAMAGED, RETURNED';

