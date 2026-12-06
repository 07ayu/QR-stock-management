import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSaleItemCategorySnapshot1732000000003 implements MigrationInterface {
    name = 'AddSaleItemCategorySnapshot1732000000003';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Add category_name_snapshot to sale_items
        await queryRunner.query(`
            ALTER TABLE "sale_items"
            ADD COLUMN "category_name_snapshot" character varying(150)
        `);

        // 2. Backfill existing sale items with category name from linked product
        await queryRunner.query(`
            UPDATE "sale_items"
            SET "category_name_snapshot" = COALESCE(cat.name, 'Uncategorized')
            FROM "sale_items" si
            LEFT JOIN "inventory_items" ii ON ii.id = si.inventory_item_id
            LEFT JOIN "products" p ON p.id = ii.product_id
            LEFT JOIN "categories" cat ON cat.id = p.category_id
            WHERE "sale_items".id = si.id
        `);

        // 3. Set not null constraint and default
        await queryRunner.query(`
            UPDATE "sale_items"
            SET "category_name_snapshot" = 'Uncategorized'
            WHERE "category_name_snapshot" IS NULL
        `);

        await queryRunner.query(`
            ALTER TABLE "sale_items"
            ALTER COLUMN "category_name_snapshot" SET NOT NULL
        `);

        await queryRunner.query(`
            ALTER TABLE "sale_items"
            ALTER COLUMN "category_name_snapshot" SET DEFAULT 'Uncategorized'
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "sale_items"
            DROP COLUMN IF EXISTS "category_name_snapshot"
        `);
    }
}
