import {
    Controller,
    Get,
    Post,
    Param,
    Query,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
} from '@nestjs/swagger';
import { InvoicesService } from './invoices.service.js';
import { QueryInvoiceDto } from './dto/query-invoice.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { UserRole } from '../common/enums.js';
import type { User } from '../users/user.entity.js';

@ApiTags('invoices')
@ApiBearerAuth('JWT-auth')
@Controller('invoices')
export class InvoicesController {
    constructor(private readonly invoicesService: InvoicesService) {}

    @Get()
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'List invoices with filtering & pagination (SALES_PERSON sees only their own)',
    })
    @ApiResponse({ status: 200, description: 'Paginated invoices list' })
    async findAll(
        @Query() query: QueryInvoiceDto,
        @CurrentUser() user: User,
    ) {
        return this.invoicesService.findAll(query, user);
    }

    @Get('sale/:saleId')
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'Retrieve invoice associated with a specific sale ID',
    })
    @ApiResponse({ status: 200, description: 'Invoice details' })
    @ApiResponse({ status: 404, description: 'Invoice not found' })
    async findBySaleId(
        @Param('saleId') saleId: string,
        @CurrentUser() user: User,
    ) {
        return this.invoicesService.findBySaleId(saleId, user);
    }

    @Get(':id')
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'Retrieve single invoice by UUID or invoice number (e.g., INV-2611-000001)',
    })
    @ApiResponse({ status: 200, description: 'Invoice details and immutable payload' })
    @ApiResponse({ status: 403, description: 'Forbidden if salesperson queries another staff members invoice' })
    @ApiResponse({ status: 404, description: 'Invoice not found' })
    async findById(
        @Param('id') id: string,
        @CurrentUser() user: User,
    ) {
        return this.invoicesService.findById(id, user);
    }

    @Post(':id/retry')
    @HttpCode(HttpStatus.OK)
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'Retry simulated WhatsApp delivery for an invoice (DEMO MODE)',
    })
    @ApiResponse({ status: 200, description: 'Simulated retry attempt recorded' })
    @ApiResponse({ status: 403, description: 'Forbidden if unauthorized' })
    @ApiResponse({ status: 404, description: 'Invoice not found' })
    async retryDelivery(
        @Param('id') id: string,
        @CurrentUser() user: User,
    ) {
        return this.invoicesService.retryDelivery(id, user);
    }

    @Post(':id/send-whatsapp')
    @HttpCode(HttpStatus.OK)
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'Send / retry simulated WhatsApp delivery for an invoice (DEMO MODE alias)',
    })
    @ApiResponse({ status: 200, description: 'Simulated delivery attempt recorded' })
    @ApiResponse({ status: 403, description: 'Forbidden if unauthorized' })
    @ApiResponse({ status: 404, description: 'Invoice not found' })
    async sendWhatsapp(
        @Param('id') id: string,
        @CurrentUser() user: User,
    ) {
        return this.invoicesService.retryDelivery(id, user);
    }

    @Post(':id/simulate-delivery')
    @HttpCode(HttpStatus.OK)
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'Simulate delivery confirmation webhook (SENT -> DELIVERED) for testing & demo',
    })
    @ApiResponse({ status: 200, description: 'Delivery status updated to DELIVERED' })
    async simulateDelivery(
        @Param('id') id: string,
        @CurrentUser() user: User,
    ) {
        return this.invoicesService.simulateDeliveredConfirmation(id, user);
    }
}
