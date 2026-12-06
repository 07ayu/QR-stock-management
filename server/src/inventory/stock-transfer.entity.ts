import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    JoinColumn,
} from 'typeorm';

import { InventoryItem } from './inventory-item.entity.js';
import { Location } from '../locations/location.entity.js';
import { User } from '../users/user.entity.js';

@Entity('stock_transfers')
export class StockTransfer {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => InventoryItem, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'inventory_item_id' })
    inventoryItem: InventoryItem;

    @ManyToOne(() => Location, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'source_location_id' })
    sourceLocation: Location;

    @ManyToOne(() => Location, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'destination_location_id' })
    destinationLocation: Location;

    @ManyToOne(() => User, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'transferred_by_user_id' })
    transferredByUser: User;

    @Column({
        name: 'transferred_at',
        type: 'timestamptz',
        default: () => 'CURRENT_TIMESTAMP',
    })
    transferredAt: Date;

    @CreateDateColumn({
        name: 'created_at',
        type: 'timestamptz',
    })
    createdAt: Date;
}
