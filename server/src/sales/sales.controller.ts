import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Query,
    Headers,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
    ApiHeader,
} from '@nestjs/swagger';
import { SalesService } from './sales.service.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { QuerySaleDto } from './dto/query-sale.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { UserRole } from '../common/enums.js';
import type { User } from '../users/user.entity.js';

@ApiTags('sales')
@ApiBearerAuth('JWT-auth')
@Controller('sales')
export class SalesController {
    constructor(private readonly salesService: SalesService) {}

    @Post()
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiHeader({
        name: 'Idempotency-Key',
        required: false,
        description: 'Optional unique client key to guarantee idempotent sale creation',
    })
    @ApiOperation({
        summary: 'Record a new retail sale transaction (OWNER or SALES_PERSON). Atomically verifies items at STORE and marks them SOLD.',
    })
    @ApiResponse({ status: 201, description: 'Sale successfully committed' })
    @ApiResponse({ status: 400, description: 'Validation error (item not at STORE, not AVAILABLE, already SOLD, or invalid price)' })
    @ApiResponse({ status: 404, description: 'Item not found' })
    @ApiResponse({ status: 409, description: 'Idempotency key reused with different payload (Conflict)' })
    async create(
        @Body() dto: CreateSaleDto,
        @CurrentUser() user: User,
        @Headers('idempotency-key') idempotencyKey?: string,
    ) {
        return this.salesService.createSale(dto, user, idempotencyKey);
    }

    @Get()
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'List sales ledger with optional filters (confidential costs masked for SALES_PERSON)',
    })
    @ApiResponse({ status: 200, description: 'Paginated sales list' })
    async findAll(
        @Query() query: QuerySaleDto,
        @CurrentUser() user: User,
    ) {
        return this.salesService.findAll(query, user);
    }

    @Get(':id')
    @Roles(UserRole.OWNER, UserRole.SALES_PERSON)
    @ApiOperation({
        summary: 'Get single sale details by UUID or sale number (confidential costs masked for SALES_PERSON)',
    })
    @ApiResponse({ status: 200, description: 'Sale details and line items' })
    @ApiResponse({ status: 404, description: 'Sale not found' })
    async findById(
        @Param('id') id: string,
        @CurrentUser() user: User,
    ) {
        return this.salesService.findById(id, user);
    }
}
