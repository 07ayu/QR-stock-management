import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    Index,
    type Relation,
} from 'typeorm';

import { Sale } from './sale.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';

@Entity('sale_items')
export class SaleItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Sale, (sale) => sale.items, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'sale_id' })
    sale: Relation<Sale>;

    // Each physical inventory unit can only be sold once.
    @Index({ unique: true })
    @ManyToOne(() => InventoryItem, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'inventory_item_id' })
    inventoryItem: InventoryItem;

    @Column({
        name: 'sale_price',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    salePrice: string;

    @Column({
        name: 'allocated_discount',
        type: 'numeric',
        precision: 12,
        scale: 2,
        default: '0.00',
    })
    allocatedDiscount: string;

    @Column({
        name: 'purchase_cost_snapshot',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    purchaseCostSnapshot: string;

    @Column({
        name: 'gross_profit_snapshot',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    grossProfitSnapshot: string;

    @Column({
        name: 'category_name_snapshot',
        type: 'varchar',
        length: 150,
        default: 'Uncategorized',
    })
    categoryNameSnapshot: string;
}
