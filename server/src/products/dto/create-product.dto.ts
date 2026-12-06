import {
    IsNotEmpty,
    IsString,
    MaxLength,
    IsOptional,
    IsUUID,
    IsNumber,
    Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class CreateProductDto {
    @ApiProperty({
        example: 'SHIRT-SLM-BLU-L',
        description: 'Unique SKU for this product / size / color combination',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(80)
    sku: string;

    @ApiProperty({
        example: 'Men Slim Fit Oxford Shirt',
        description: 'Product display name',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    name: string;

    @ApiProperty({
        example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        description: 'Category UUID',
    })
    @IsUUID()
    @IsNotEmpty()
    categoryId: string;

    @ApiProperty({
        example: 1299.00,
        description: 'Default retail selling price',
    })
    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultSellingPrice: number;

    @ApiPropertyOptional({
        example: 'L',
        description: 'Size (e.g. S, M, L, XL, 32, 34)',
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
        example: '100% pure cotton long sleeve oxford shirt',
        description: 'Product description or care instructions',
    })
    @IsOptional()
    @IsString()
    description?: string;
}
