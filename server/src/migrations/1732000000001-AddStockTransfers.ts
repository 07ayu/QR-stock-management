import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStockTransfers1732000000001 implements MigrationInterface {
    name = 'AddStockTransfers1732000000001';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "stock_transfers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "transferred_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "inventory_item_id" uuid NOT NULL,
                "source_location_id" uuid NOT NULL,
                "destination_location_id" uuid NOT NULL,
                "transferred_by_user_id" uuid NOT NULL,
                CONSTRAINT "PK_stock_transfers_id" PRIMARY KEY ("id")
            )
        `);

        await queryRunner.query(`CREATE INDEX "IDX_stock_transfers_item" ON "stock_transfers" ("inventory_item_id")`);
        await queryRunner.query(`CREATE INDEX "IDX_stock_transfers_time" ON "stock_transfers" ("transferred_at")`);

        await queryRunner.query(`
            ALTER TABLE "stock_transfers"
            ADD CONSTRAINT "FK_stock_transfers_inventory_item"
            FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "stock_transfers"
            ADD CONSTRAINT "FK_stock_transfers_source_location"
            FOREIGN KEY ("source_location_id") REFERENCES "locations"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "stock_transfers"
            ADD CONSTRAINT "FK_stock_transfers_destination_location"
            FOREIGN KEY ("destination_location_id") REFERENCES "locations"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            ALTER TABLE "stock_transfers"
            ADD CONSTRAINT "FK_stock_transfers_user"
            FOREIGN KEY ("transferred_by_user_id") REFERENCES "users"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_stock_transfers_user"`);
        await queryRunner.query(`ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_stock_transfers_destination_location"`);
        await queryRunner.query(`ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_stock_transfers_source_location"`);
        await queryRunner.query(`ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_stock_transfers_inventory_item"`);
        await queryRunner.query(`DROP INDEX "IDX_stock_transfers_time"`);
        await queryRunner.query(`DROP INDEX "IDX_stock_transfers_item"`);
        await queryRunner.query(`DROP TABLE "stock_transfers"`);
    }
}
