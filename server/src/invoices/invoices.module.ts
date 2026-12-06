import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from './invoice.entity.js';
import { Sale } from '../sales/sale.entity.js';
import { InvoicesService } from './invoices.service.js';
import { InvoicesController } from './invoices.controller.js';
import { WHATSAPP_PROVIDER } from './providers/whatsapp.provider.interface.js';
import { MockWhatsAppProvider } from './providers/mock-whatsapp.provider.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([Invoice, Sale]),
    ],
    controllers: [InvoicesController],
    providers: [
        InvoicesService,
        {
            provide: WHATSAPP_PROVIDER,
            useClass: MockWhatsAppProvider,
        },
    ],
    exports: [InvoicesService],
})
export class InvoicesModule {}
