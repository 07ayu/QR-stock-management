import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSaleDiscounts1732000000002 implements MigrationInterface {
    name = 'AddSaleDiscounts1732000000002';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Add subtotal to sales and backfill from existing total_amount
        await queryRunner.query(`
            ALTER TABLE "sales"
            ADD COLUMN "subtotal" numeric(12,2) NOT NULL DEFAULT 0.00
        `);
        await queryRunner.query(`
            UPDATE "sales"
            SET "subtotal" = "total_amount"
            WHERE "subtotal" = 0.00
        `);

        // 2. Add discount metadata columns to sales
        await queryRunner.query(`
            ALTER TABLE "sales"
            ADD COLUMN "discount_type" character varying(20)
        `);
        await queryRunner.query(`
            ALTER TABLE "sales"
            ADD COLUMN "discount_value" numeric(12,2) NOT NULL DEFAULT 0.00
        `);
        await queryRunner.query(`
            ALTER TABLE "sales"
            ADD COLUMN "discount_amount" numeric(12,2) NOT NULL DEFAULT 0.00
        `);

        // 3. Add allocated_discount to sale_items
        await queryRunner.query(`
            ALTER TABLE "sale_items"
            ADD COLUMN "allocated_discount" numeric(12,2) NOT NULL DEFAULT 0.00
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "sale_items"
            DROP COLUMN IF EXISTS "allocated_discount"
        `);
        await queryRunner.query(`
            ALTER TABLE "sales"
            DROP COLUMN IF EXISTS "discount_amount"
        `);
        await queryRunner.query(`
            ALTER TABLE "sales"
            DROP COLUMN IF EXISTS "discount_value"
        `);
        await queryRunner.query(`
            ALTER TABLE "sales"
            DROP COLUMN IF EXISTS "discount_type"
        `);
        await queryRunner.query(`
            ALTER TABLE "sales"
            DROP COLUMN IF EXISTS "subtotal"
        `);
    }
}
