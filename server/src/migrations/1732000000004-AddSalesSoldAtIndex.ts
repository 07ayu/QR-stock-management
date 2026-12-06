import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSalesSoldAtIndex1732000000004 implements MigrationInterface {
    name = 'AddSalesSoldAtIndex1732000000004';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_sales_sold_at" ON "sales" ("sold_at")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX IF EXISTS "IDX_sales_sold_at"
        `);
    }
}
