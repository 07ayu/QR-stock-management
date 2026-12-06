import {
    Controller,
    Get,
    Post,
    Patch,
    Body,
    Param,
    Query,
    ParseUUIDPipe,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
} from '@nestjs/swagger';
import { InventoryService } from './inventory.service.js';
import { ReceiveInventoryDto } from './dto/receive-inventory.dto.js';
import { TransferItemDto } from './dto/transfer-item.dto.js';
import { BulkTransferDto } from './dto/bulk-transfer.dto.js';
import { UpdateItemStatusDto } from './dto/update-item-status.dto.js';
import { InventoryQueryDto } from './dto/inventory-query.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { UserRole } from '../common/enums.js';
import type { User } from '../users/user.entity.js';

@ApiTags('inventory')
@ApiBearerAuth('JWT-auth')
@Controller('inventory')
export class InventoryController {
    constructor(private readonly inventoryService: InventoryService) {}

    @Post('receive')
    @Roles(UserRole.OWNER)
    @ApiOperation({
        summary: 'Receive stock batch (OWNER only). Generates sequential ITM item codes for QR printing.',
    })
    @ApiResponse({ status: 201, description: 'Inventory received and QR codes generated' })
    @ApiResponse({ status: 400, description: 'Invalid quantity, cost or inactive entity' })
    @ApiResponse({ status: 404, description: 'Product or location not found' })
    async receive(
        @Body() dto: ReceiveInventoryDto,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.receive(dto, user);
    }

    @Get('summary')
    @ApiOperation({
        summary: 'Get aggregated stock summary per product across STORE and GODOWN',
    })
    @ApiResponse({ status: 200, description: 'Stock summary' })
    async getSummary() {
        return this.inventoryService.getStockSummary();
    }

    @Get('scan/:itemCode')
    @ApiOperation({
        summary: 'Scan / lookup individual item by QR item code. Never mutates status.',
    })
    @ApiResponse({ status: 200, description: 'Item details and sales eligibility' })
    @ApiResponse({ status: 404, description: 'Item code not found' })
    async scanItem(
        @Param('itemCode') itemCode: string,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.scanItem(itemCode, user.role);
    }

    @Get()
    @ApiOperation({
        summary: 'List individual inventory items with filters (purchaseCost masked for salespeople)',
    })
    @ApiResponse({ status: 200, description: 'Paginated inventory items' })
    async findAll(
        @Query() query: InventoryQueryDto,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.findAll(query, user.role);
    }

    @Get('transfers')
    @Roles(UserRole.OWNER)
    @ApiOperation({
        summary: 'Review persistent transfer history (OWNER only)',
    })
    @ApiResponse({ status: 200, description: 'Paginated stock transfer log' })
    async getTransfers(
        @Query('limit') limit?: number,
        @Query('offset') offset?: number,
    ) {
        return this.inventoryService.getTransferHistory(limit, offset);
    }

    @Post('transfers/bulk')
    @Roles(UserRole.OWNER)
    @ApiOperation({
        summary: 'Bulk transfer N AVAILABLE items of a product between locations (OWNER only)',
    })
    @ApiResponse({ status: 201, description: 'Items transferred successfully' })
    @ApiResponse({ status: 400, description: 'Not enough available items or invalid locations' })
    async bulkTransfer(
        @Body() dto: BulkTransferDto,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.bulkTransfer(dto, user);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get single inventory item by UUID' })
    @ApiResponse({ status: 200, description: 'Item details' })
    @ApiResponse({ status: 404, description: 'Item not found' })
    async findById(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.findById(id, user.role);
    }

    @Patch(':id/transfer')
    @Roles(UserRole.OWNER)
    @ApiOperation({
        summary: 'Transfer item directly between locations (STORE <-> GODOWN, OWNER only)',
    })
    @ApiResponse({ status: 200, description: 'Item transferred successfully' })
    @ApiResponse({ status: 400, description: 'Item not available or already at location' })
    @ApiResponse({ status: 404, description: 'Item or destination location not found' })
    async transfer(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: TransferItemDto,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.transferItem(id, dto.destinationLocationId, user);
    }

    @Patch(':id/location')
    @Roles(UserRole.OWNER)
    @ApiOperation({
        summary: 'Alternative alias for location transfer (STORE <-> GODOWN, OWNER only)',
    })
    async transferAlias(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: TransferItemDto,
        @CurrentUser() user: User,
    ) {
        return this.inventoryService.transferItem(id, dto.destinationLocationId, user);
    }

    @Patch(':id/status')
    @Roles(UserRole.OWNER)
    @ApiOperation({
        summary: 'Update item status to DAMAGED, RETURNED or AVAILABLE (OWNER only)',
    })
    @ApiResponse({ status: 200, description: 'Status updated successfully' })
    @ApiResponse({ status: 400, description: 'Cannot manually set status to SOLD' })
    @ApiResponse({ status: 404, description: 'Item not found' })
    async updateStatus(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateItemStatusDto,
    ) {
        return this.inventoryService.updateStatus(id, dto.status);
    }
}
