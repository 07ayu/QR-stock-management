import { Injectable, Logger } from '@nestjs/common';
import type { Invoice } from '../invoice.entity.js';
import { WhatsAppDeliveryStatus } from '../../common/enums.js';
import type { WhatsAppProvider, SendInvoiceResult } from './whatsapp.provider.interface.js';

@Injectable()
export class MockWhatsAppProvider implements WhatsAppProvider {
    private readonly logger = new Logger(MockWhatsAppProvider.name);

    /**
     * Simulates WhatsApp dispatch in DEMO MODE.
     * Guaranteed zero external network calls.
     * Returns status SENT upon simulated acceptance (DELIVERED is only assigned upon explicit confirmation).
     */
    async sendInvoice(invoice: Invoice, customerPhone: string): Promise<SendInvoiceResult> {
        this.logger.log(
            `[DEMO MODE / SIMULATED WHATSAPP] Simulating message dispatch for Invoice ${invoice.invoiceNumber} to recipient ${customerPhone}. (No real external WhatsApp requests are made).`,
        );

        const cleanPhone = customerPhone.replace(/\D/g, '');

        // Simulated validation failure triggers for automated tests and validation
        if (
            cleanPhone.length < 8 ||
            customerPhone.includes('FAIL_DELIVERY') ||
            customerPhone.includes('INVALID_PHONE')
        ) {
            this.logger.warn(
                `[DEMO MODE / SIMULATED WHATSAPP] Simulated send failure for Invoice ${invoice.invoiceNumber}: Invalid phone or failure flag detected.`,
            );

            return {
                success: false,
                status: WhatsAppDeliveryStatus.FAILED,
                errorMessage: 'Simulated WhatsApp failure: Delivery rejected due to invalid recipient phone format or simulated network drop.',
                simulated: true,
                timestamp: new Date(),
            };
        }

        // Generate synthetic mock message identifier
        const randomHex = Math.random().toString(36).substring(2, 8).toUpperCase();
        const mockMessageId = `MOCK-WA-${Date.now()}-${randomHex}`;

        this.logger.log(
            `[DEMO MODE / SIMULATED WHATSAPP] Simulated send ACCEPTED. Mock Message ID: ${mockMessageId}. Status: SENT (Delivery confirmation pending).`,
        );

        return {
            success: true,
            status: WhatsAppDeliveryStatus.SENT, // NOTE: Marked SENT, not DELIVERED!
            messageId: mockMessageId,
            simulated: true,
            timestamp: new Date(),
        };
    }
}
