import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';

import { Product } from '../products/product.entity.js';
import { Location } from '../locations/location.entity.js';
import { ReceivingRecord } from './receiving-record.entity.js';
import { InventoryItemStatus } from '../common/enums.js';

@Entity('inventory_items')
export class InventoryItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    // Unique human-readable ID printed on QR sticker.
    @Index({ unique: true })
    @Column({
        name: 'item_code',
        type: 'varchar',
        length: 80,
    })
    itemCode: string;

    // Product reference.
    @ManyToOne(() => Product, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'product_id' })
    product: Product;

    // Current physical location.
    @ManyToOne(() => Location, {
        nullable: true,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'location_id' })
    location: Location | null;

    // Optional link to receiving audit batch
    @ManyToOne(() => ReceivingRecord, {
        nullable: true,
        onDelete: 'SET NULL',
    })
    @JoinColumn({ name: 'receiving_record_id' })
    receivingRecord: ReceivingRecord | null;

    // Historical purchase cost for this individual unit.
    @Column({
        name: 'purchase_cost',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    purchaseCost: string;

    // Default selling price when this item was received.
    @Column({
        name: 'selling_price_at_receipt',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    sellingPriceAtReceipt: string;

    // Current item status.
    @Column({
        type: 'enum',
        enum: InventoryItemStatus,
        default: InventoryItemStatus.AVAILABLE,
    })
    status: InventoryItemStatus;

    @Column({
        name: 'received_at',
        type: 'timestamptz',
        default: () => 'CURRENT_TIMESTAMP',
    })
    receivedAt: Date;

    @CreateDateColumn({
        name: 'created_at',
        type: 'timestamptz',
    })
    createdAt: Date;

    @UpdateDateColumn({
        name: 'updated_at',
        type: 'timestamptz',
    })
    updatedAt: Date;
}