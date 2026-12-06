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
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums.js';

@ApiTags('categories')
@ApiBearerAuth('JWT-auth')
@Controller('categories')
export class CategoriesController {
    constructor(private readonly categoriesService: CategoriesService) {}

    @Post()
    @Roles(UserRole.OWNER)
    @ApiOperation({ summary: 'Create a new category (OWNER only)' })
    @ApiResponse({ status: 201, description: 'Category successfully created' })
    @ApiResponse({ status: 409, description: 'Category name already exists' })
    async create(@Body() dto: CreateCategoryDto) {
        return this.categoriesService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'List categories (OWNER and SALES_PERSON)' })
    @ApiQuery({
        name: 'includeInactive',
        required: false,
        type: Boolean,
        description: 'Include inactive categories (default: false)',
    })
    @ApiResponse({ status: 200, description: 'List of categories' })
    async findAll(@Query('includeInactive') includeInactive?: string) {
        const withInactive = includeInactive === 'true' || includeInactive === '1';
        return this.categoriesService.findAll(withInactive);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get category by ID (OWNER and SALES_PERSON)' })
    @ApiResponse({ status: 200, description: 'Category details' })
    @ApiResponse({ status: 404, description: 'Category not found' })
    async findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.categoriesService.findOne(id);
    }

    @Patch(':id')
    @Roles(UserRole.OWNER)
    @ApiOperation({ summary: 'Update a category (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Category updated successfully' })
    @ApiResponse({ status: 404, description: 'Category not found' })
    @ApiResponse({ status: 409, description: 'Category name conflict' })
    async update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateCategoryDto,
    ) {
        return this.categoriesService.update(id, dto);
    }

    @Delete(':id')
    @Roles(UserRole.OWNER)
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a category if no products exist (OWNER only)' })
    @ApiResponse({ status: 204, description: 'Category deleted successfully' })
    @ApiResponse({ status: 404, description: 'Category not found' })
    @ApiResponse({ status: 409, description: 'Category has associated products' })
    async remove(@Param('id', ParseUUIDPipe) id: string) {
        await this.categoriesService.remove(id);
    }
}
