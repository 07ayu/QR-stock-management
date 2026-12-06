import type { Invoice } from '../invoice.entity.js';
import { WhatsAppDeliveryStatus } from '../../common/enums.js';

export interface SendInvoiceResult {
    success: boolean;
    status: WhatsAppDeliveryStatus; // SENT (acceptance) or FAILED
    messageId?: string;
    errorMessage?: string;
    simulated: boolean;
    timestamp: Date;
}

export interface WhatsAppProvider {
    sendInvoice(invoice: Invoice, customerPhone: string): Promise<SendInvoiceResult>;
}

export const WHATSAPP_PROVIDER = Symbol('WHATSAPP_PROVIDER');
