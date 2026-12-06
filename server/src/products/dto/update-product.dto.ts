import {
    IsString,
    MaxLength,
    IsOptional,
    IsUUID,
    IsNumber,
    Min,
    IsBoolean,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class UpdateProductDto {
    @ApiPropertyOptional({
        example: 'SHIRT-SLM-BLU-L',
        description: 'Unique SKU identifier',
    })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    sku?: string;

    @ApiPropertyOptional({
        example: 'Men Slim Fit Oxford Shirt - Premium',
        description: 'Product display name',
    })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    name?: string;

    @ApiPropertyOptional({
        example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        description: 'Category UUID',
    })
    @IsOptional()
    @IsUUID()
    categoryId?: string;

    @ApiPropertyOptional({
        example: 1399.00,
        description: 'Default retail selling price',
    })
    @IsOptional()
    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultSellingPrice?: number;

    @ApiPropertyOptional({
        example: 'XL',
        description: 'Size',
    })
    @IsOptional()
    @IsString()
    @MaxLength(50)
    size?: string;

    @ApiPropertyOptional({
        example: 'Navy Blue',
        description: 'Color specification',
    })
    @IsOptional()
    @IsString()
    @MaxLength(50)
    color?: string;

    @ApiPropertyOptional({
        example: 'Updated description',
        description: 'Product description',
    })
    @IsOptional()
    @IsString()
    description?: string;

    @ApiPropertyOptional({
        example: true,
        description: 'Active status',
    })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}
