import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    OneToOne,
    JoinColumn,
    Index,
    type Relation,
} from 'typeorm';

import { Sale } from '../sales/sale.entity.js';
import { WhatsAppDeliveryStatus } from '../common/enums.js';

@Entity('invoices')
export class Invoice {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({
        name: 'invoice_number',
        type: 'varchar',
        length: 50,
    })
    invoiceNumber: string;

    @Index({ unique: true })
    @OneToOne(() => Sale, (sale) => sale.invoice, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'sale_id' })
    sale: Relation<Sale>;

    @Column({
        name: 'whatsapp_status',
        type: 'enum',
        enum: WhatsAppDeliveryStatus,
        default: WhatsAppDeliveryStatus.NOT_SENT,
    })
    whatsappStatus: WhatsAppDeliveryStatus;

    @Column({
        name: 'whatsapp_message_id',
        type: 'varchar',
        length: 100,
        nullable: true,
    })
    whatsappMessageId: string | null;

    @Column({
        name: 'sent_at',
        type: 'timestamptz',
        nullable: true,
    })
    sentAt: Date | null;

    @Column({
        name: 'last_attempt_at',
        type: 'timestamptz',
        nullable: true,
    })
    lastAttemptAt: Date | null;

    @Column({
        name: 'error_message',
        type: 'text',
        nullable: true,
    })
    errorMessage: string | null;

    @Column({
        name: 'invoice_payload',
        type: 'jsonb',
    })
    invoicePayload: Record<string, any>;

    @CreateDateColumn({
        name: 'created_at',
        type: 'timestamptz',
    })
    createdAt: Date;
}
