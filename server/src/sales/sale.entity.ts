import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    OneToMany,
    OneToOne,
    JoinColumn,
    Index,
    type Relation,
} from 'typeorm';

import { User } from '../users/user.entity.js';
import { SaleItem } from './sale-item.entity.js';
import { Invoice } from '../invoices/invoice.entity.js';
import { DiscountType } from '../common/enums.js';

@Entity('sales')
export class Sale {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({
        name: 'sale_number',
        type: 'varchar',
        length: 50,
    })
    saleNumber: string;

    @ManyToOne(() => User, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'sold_by_user_id' })
    soldByUser: User;

    @Column({
        name: 'customer_name',
        type: 'varchar',
        length: 150,
    })
    customerName: string;

    @Column({
        name: 'customer_phone',
        type: 'varchar',
        length: 30,
    })
    customerPhone: string;

    @Column({
        name: 'subtotal',
        type: 'numeric',
        precision: 12,
        scale: 2,
        default: '0.00',
    })
    subtotal: string;

    @Column({
        name: 'discount_type',
        type: 'varchar',
        length: 20,
        nullable: true,
    })
    discountType: DiscountType | null;

    @Column({
        name: 'discount_value',
        type: 'numeric',
        precision: 12,
        scale: 2,
        default: '0.00',
    })
    discountValue: string;

    @Column({
        name: 'discount_amount',
        type: 'numeric',
        precision: 12,
        scale: 2,
        default: '0.00',
    })
    discountAmount: string;

    @Column({
        name: 'total_amount',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    totalAmount: string;

    @Index()
    @Column({
        name: 'sold_at',
        type: 'timestamptz',
        default: () => 'CURRENT_TIMESTAMP',
    })
    soldAt: Date;

    @Column({
        name: 'idempotency_key',
        type: 'varchar',
        length: 255,
        nullable: true,
    })
    idempotencyKey: string | null;

    @Column({
        name: 'request_hash',
        type: 'varchar',
        length: 64,
        nullable: true,
    })
    requestHash: string | null;

    @CreateDateColumn({
        name: 'created_at',
        type: 'timestamptz',
    })
    createdAt: Date;

    @OneToMany(() => SaleItem, (item) => item.sale, { cascade: true })
    items: SaleItem[];

    @OneToOne(() => Invoice, (invoice) => invoice.sale)
    invoice: Relation<Invoice>;
}
