import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSaleIdempotencyKey1732000000005 implements MigrationInterface {
    name = 'AddSaleIdempotencyKey1732000000005';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Add nullable idempotency_key and request_hash columns to sales table
        await queryRunner.query(`
            ALTER TABLE "sales"
            ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(255) NULL,
            ADD COLUMN IF NOT EXISTS "request_hash" VARCHAR(64) NULL;
        `);

        // 2. Create partial unique index scoped to authenticated user (sold_by_user_id) and idempotency_key
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sales_user_idempotency_key"
            ON "sales" ("sold_by_user_id", "idempotency_key")
            WHERE "idempotency_key" IS NOT NULL;
        `);

        // 3. Create index for fast cross-user lookup to prevent unauthorized sale retrieval
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_sales_idempotency_key"
            ON "sales" ("idempotency_key")
            WHERE "idempotency_key" IS NOT NULL;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Revert indexes
        await queryRunner.query(`
            DROP INDEX IF EXISTS "IDX_sales_idempotency_key";
        `);
        await queryRunner.query(`
            DROP INDEX IF EXISTS "UQ_sales_user_idempotency_key";
        `);

        // Revert columns without deleting historical sales records
        await queryRunner.query(`
            ALTER TABLE "sales"
            DROP COLUMN IF EXISTS "request_hash",
            DROP COLUMN IF EXISTS "idempotency_key";
        `);
    }
}
