import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1732000000000 implements MigrationInterface {
    name = 'InitialSchema1732000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Extensions & Sequences
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
        await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS "item_code_seq" START WITH 1 INCREMENT BY 1`);
        await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS "receiving_number_seq" START WITH 1 INCREMENT BY 1`);
        await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS "sale_number_seq" START WITH 1 INCREMENT BY 1`);
        await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS "invoice_number_seq" START WITH 1 INCREMENT BY 1`);

        // 2. Custom Enums
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('OWNER', 'SALES_PERSON')`);
        await queryRunner.query(`CREATE TYPE "public"."locations_type_enum" AS ENUM('STORE', 'GODOWN')`);
        await queryRunner.query(`CREATE TYPE "public"."inventory_items_status_enum" AS ENUM('AVAILABLE', 'SOLD', 'DAMAGED', 'RETURNED')`);
        await queryRunner.query(`CREATE TYPE "public"."invoices_whatsapp_status_enum" AS ENUM('NOT_SENT', 'SENT', 'DELIVERED', 'FAILED')`);

        // 3. Core Tables
        await queryRunner.query(`
            CREATE TABLE "users" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "email" character varying(255) NOT NULL,
                "password_hash" character varying(255) NOT NULL,
                "role" "public"."users_role_enum" NOT NULL DEFAULT 'SALES_PERSON',
                "full_name" character varying(150) NOT NULL,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_97672ac88f789774dd47f7c8be" ON "users" ("email")`);

        await queryRunner.query(`
            CREATE TABLE "locations" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "code" character varying(50) NOT NULL,
                "name" character varying(150) NOT NULL,
                "type" "public"."locations_type_enum" NOT NULL,
                "address" text,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_7cc1c9e3853b94816c094825e74" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_1c65ef243169e51b514c814eea" ON "locations" ("code")`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_2627bb0624a973aa66aefa101e" ON "locations" ("type")`);

        await queryRunner.query(`
            CREATE TABLE "categories" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying(100) NOT NULL,
                "description" text,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_8b0be371d28245da6e4f4b6187" ON "categories" ("name")`);

        await queryRunner.query(`
            CREATE TABLE "products" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "sku" character varying(80) NOT NULL,
                "name" character varying(200) NOT NULL,
                "size" character varying(50),
                "color" character varying(50),
                "description" text,
                "default_selling_price" numeric(12,2) NOT NULL,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "category_id" uuid NOT NULL,
                CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c44ac33a05b144dd0d9ddcf932" ON "products" ("sku")`);

        await queryRunner.query(`
            CREATE TABLE "receiving_records" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "receiving_number" character varying(50) NOT NULL,
                "quantity" integer NOT NULL,
                "unit_purchase_cost" numeric(12,2) NOT NULL,
                "unit_selling_price" numeric(12,2) NOT NULL,
                "supplier_reference" character varying(150),
                "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "received_by_user_id" uuid NOT NULL,
                "product_id" uuid NOT NULL,
                "location_id" uuid NOT NULL,
                CONSTRAINT "PK_9ec570aac097f529f27f67fbba1" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d1faa589e696b380f773aafe61" ON "receiving_records" ("receiving_number")`);

        await queryRunner.query(`
            CREATE TABLE "inventory_items" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "item_code" character varying(80) NOT NULL,
                "purchase_cost" numeric(12,2) NOT NULL,
                "selling_price_at_receipt" numeric(12,2) NOT NULL,
                "status" "public"."inventory_items_status_enum" NOT NULL DEFAULT 'AVAILABLE',
                "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "product_id" uuid NOT NULL,
                "location_id" uuid,
                "receiving_record_id" uuid,
                CONSTRAINT "PK_cf2f451407242e132547ac19169" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_b7e4c5e2d979136f85a50a0dee" ON "inventory_items" ("item_code")`);

        await queryRunner.query(`
            CREATE TABLE "sales" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "sale_number" character varying(50) NOT NULL,
                "customer_name" character varying(150) NOT NULL,
                "customer_phone" character varying(30) NOT NULL,
                "total_amount" numeric(12,2) NOT NULL,
                "sold_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "sold_by_user_id" uuid NOT NULL,
                CONSTRAINT "PK_4f0bc990ae81dba46da680895ea" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4ef0fb3b23e3a0bdc11514270a" ON "sales" ("sale_number")`);

        await queryRunner.query(`
            CREATE TABLE "sale_items" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "sale_price" numeric(12,2) NOT NULL,
                "purchase_cost_snapshot" numeric(12,2) NOT NULL,
                "gross_profit_snapshot" numeric(12,2) NOT NULL,
                "sale_id" uuid NOT NULL,
                "inventory_item_id" uuid NOT NULL,
                CONSTRAINT "PK_5a7dc5b4562a9e590528b3e08ab" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_89243b62765a163f8a27497146" ON "sale_items" ("inventory_item_id")`);

        await queryRunner.query(`
            CREATE TABLE "invoices" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "invoice_number" character varying(50) NOT NULL,
                "whatsapp_status" "public"."invoices_whatsapp_status_enum" NOT NULL DEFAULT 'NOT_SENT',
                "whatsapp_message_id" character varying(100),
                "sent_at" TIMESTAMP WITH TIME ZONE,
                "last_attempt_at" TIMESTAMP WITH TIME ZONE,
                "error_message" text,
                "invoice_payload" jsonb NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "sale_id" uuid NOT NULL,
                CONSTRAINT "REL_d8a00152c976a4c6a391b1eb49" UNIQUE ("sale_id"),
                CONSTRAINT "PK_668cef7c22a427fd822cc1be3ce" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d8f8d3788694e1b3f96c42c36f" ON "invoices" ("invoice_number")`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d8a00152c976a4c6a391b1eb49" ON "invoices" ("sale_id")`);

        // 4. Foreign Key Constraints
        await queryRunner.query(`
            ALTER TABLE "products"
            ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124"
            FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "receiving_records"
            ADD CONSTRAINT "FK_8b3f827eef204a72158300dec28"
            FOREIGN KEY ("received_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "receiving_records"
            ADD CONSTRAINT "FK_f8c488a5184de210c9543dac530"
            FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "receiving_records"
            ADD CONSTRAINT "FK_57fc5e79a9a396004bbb3e174bf"
            FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "inventory_items"
            ADD CONSTRAINT "FK_8e17955a29e8b63bb8cec3d32c5"
            FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "inventory_items"
            ADD CONSTRAINT "FK_45ed0784af22d38041d680da269"
            FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "inventory_items"
            ADD CONSTRAINT "FK_75729eac18655b359b9b35e9c74"
            FOREIGN KEY ("receiving_record_id") REFERENCES "receiving_records"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "sales"
            ADD CONSTRAINT "FK_b63a9cdf56a55967f525db204fd"
            FOREIGN KEY ("sold_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "sale_items"
            ADD CONSTRAINT "FK_c210a330b80232c29c2ad68462a"
            FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "sale_items"
            ADD CONSTRAINT "FK_89243b62765a163f8a274971462"
            FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "invoices"
            ADD CONSTRAINT "FK_d8a00152c976a4c6a391b1eb497"
            FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop FKs
        await queryRunner.query(`ALTER TABLE "invoices" DROP CONSTRAINT IF EXISTS "FK_d8a00152c976a4c6a391b1eb497"`);
        await queryRunner.query(`ALTER TABLE "sale_items" DROP CONSTRAINT IF EXISTS "FK_89243b62765a163f8a274971462"`);
        await queryRunner.query(`ALTER TABLE "sale_items" DROP CONSTRAINT IF EXISTS "FK_c210a330b80232c29c2ad68462a"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT IF EXISTS "FK_b63a9cdf56a55967f525db204fd"`);
        await queryRunner.query(`ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "FK_75729eac18655b359b9b35e9c74"`);
        await queryRunner.query(`ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "FK_45ed0784af22d38041d680da269"`);
        await queryRunner.query(`ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "FK_8e17955a29e8b63bb8cec3d32c5"`);
        await queryRunner.query(`ALTER TABLE "receiving_records" DROP CONSTRAINT IF EXISTS "FK_57fc5e79a9a396004bbb3e174bf"`);
        await queryRunner.query(`ALTER TABLE "receiving_records" DROP CONSTRAINT IF EXISTS "FK_f8c488a5184de210c9543dac530"`);
        await queryRunner.query(`ALTER TABLE "receiving_records" DROP CONSTRAINT IF EXISTS "FK_8b3f827eef204a72158300dec28"`);
        await queryRunner.query(`ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "FK_9a5f6868c96e0069e699f33e124"`);

        // Drop Tables
        await queryRunner.query(`DROP TABLE IF EXISTS "invoices"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "sale_items"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "sales"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "inventory_items"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "receiving_records"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "products"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "categories"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "locations"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "users"`);

        // Drop Enums
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."invoices_whatsapp_status_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."inventory_items_status_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."locations_type_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."users_role_enum"`);

        // Drop Sequences
        await queryRunner.query(`DROP SEQUENCE IF EXISTS "invoice_number_seq"`);
        await queryRunner.query(`DROP SEQUENCE IF EXISTS "sale_number_seq"`);
        await queryRunner.query(`DROP SEQUENCE IF EXISTS "receiving_number_seq"`);
        await queryRunner.query(`DROP SEQUENCE IF EXISTS "item_code_seq"`);
    }
}
