import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
    ApiQuery,
} from '@nestjs/swagger';
import { LocationsService } from './locations.service.js';
import { CreateLocationDto } from './dto/create-location.dto.js';
import { UpdateLocationDto } from './dto/update-location.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums.js';

@ApiTags('locations')
@ApiBearerAuth('JWT-auth')
@Controller('locations')
export class LocationsController {
    constructor(private readonly locationsService: LocationsService) {}

    @Post()
    @Roles(UserRole.OWNER)
    @ApiOperation({ summary: 'Create a new location (OWNER only; enforces exactly 1 STORE & 1 GODOWN)' })
    @ApiResponse({ status: 201, description: 'Location created successfully' })
    @ApiResponse({ status: 409, description: 'Location code or type conflict' })
    async create(@Body() dto: CreateLocationDto) {
        return this.locationsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'List locations (OWNER and SALES_PERSON)' })
    @ApiQuery({
        name: 'includeInactive',
        required: false,
        type: Boolean,
        description: 'Include inactive locations',
    })
    @ApiResponse({ status: 200, description: 'List of locations' })
    async findAll(@Query('includeInactive') includeInactive?: string) {
        const withInactive = includeInactive === 'true' || includeInactive === '1';
        return this.locationsService.findAll(withInactive);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get location by ID (OWNER and SALES_PERSON)' })
    @ApiResponse({ status: 200, description: 'Location details' })
    @ApiResponse({ status: 404, description: 'Location not found' })
    async findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.locationsService.findOne(id);
    }

    @Patch(':id')
    @Roles(UserRole.OWNER)
    @ApiOperation({ summary: 'Update location details (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Location updated successfully' })
    @ApiResponse({ status: 404, description: 'Location not found' })
    @ApiResponse({ status: 409, description: 'Cannot deactivate location with active inventory' })
    async update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateLocationDto,
    ) {
        return this.locationsService.update(id, dto);
    }

    @Delete(':id')
    @Roles(UserRole.OWNER)
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete location if empty (OWNER only)' })
    @ApiResponse({ status: 204, description: 'Location deleted successfully' })
    @ApiResponse({ status: 404, description: 'Location not found' })
    @ApiResponse({ status: 409, description: 'Cannot delete location containing inventory or receiving records' })
    async remove(@Param('id', ParseUUIDPipe) id: string) {
        await this.locationsService.remove(id);
    }
}
