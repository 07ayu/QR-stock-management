import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';

import { User } from '../users/user.entity.js';
import { Product } from '../products/product.entity.js';
import { Location } from '../locations/location.entity.js';

@Entity('receiving_records')
export class ReceivingRecord {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({
        name: 'receiving_number',
        type: 'varchar',
        length: 50,
    })
    receivingNumber: string;

    @ManyToOne(() => User, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'received_by_user_id' })
    receivedByUser: User;

    @ManyToOne(() => Product, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'product_id' })
    product: Product;

    @ManyToOne(() => Location, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'location_id' })
    location: Location;

    @Column({
        type: 'integer',
    })
    quantity: number;

    @Column({
        name: 'unit_purchase_cost',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    unitPurchaseCost: string;

    @Column({
        name: 'unit_selling_price',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    unitSellingPrice: string;

    @Column({
        name: 'supplier_reference',
        type: 'varchar',
        length: 150,
        nullable: true,
    })
    supplierReference: string | null;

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
}
