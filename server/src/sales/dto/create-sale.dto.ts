import {
    IsString,
    IsNotEmpty,
    MaxLength,
    IsArray,
    ArrayMinSize,
    ValidateNested,
    IsOptional,
    IsNumber,
    IsEnum,
    Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DiscountType } from '../../common/enums.js';

export class CreateSaleItemDto {
    @ApiProperty({
        description: 'Inventory item UUID or unique sequential QR item code (e.g., ITM-2611-0000001)',
        example: 'ITM-2611-0000001',
    })
    @IsString()
    @IsNotEmpty()
    itemId: string;

    @ApiPropertyOptional({
        description: 'Optional sale price override; defaults to item sellingPriceAtReceipt if omitted',
        example: 799.00,
    })
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'salePrice must be a valid number with at most 2 decimal places' })
    @Min(0, { message: 'salePrice cannot be negative' })
    salePrice?: number;
}

export class CreateSaleDto {
    @ApiPropertyOptional({
        description: 'Customer full name (defaults to Walk-in Customer if omitted)',
        example: 'Ramesh Sharma',
    })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    customerName?: string;

    @ApiPropertyOptional({
        description: 'Customer contact phone number (optional)',
        example: '+91 98765 43210',
    })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    customerPhone?: string;

    @ApiProperty({
        description: 'List of physical inventory units to sell',
        type: [CreateSaleItemDto],
    })
    @IsArray()
    @ArrayMinSize(1, { message: 'A sale must include at least one physical inventory item' })
    @ValidateNested({ each: true })
    @Type(() => CreateSaleItemDto)
    items: CreateSaleItemDto[];

    @ApiPropertyOptional({
        description: 'Optional sale-level discount type (PERCENTAGE or FIXED_AMOUNT). OWNER only.',
        enum: DiscountType,
        example: DiscountType.PERCENTAGE,
    })
    @IsOptional()
    @IsEnum(DiscountType, { message: 'discountType must be either PERCENTAGE or FIXED_AMOUNT' })
    discountType?: DiscountType;

    @ApiPropertyOptional({
        description: 'Optional sale-level discount value (percentage 0-100 or fixed INR). OWNER only.',
        example: 10,
    })
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'discountValue must be a valid number with at most 2 decimal places' })
    @Min(0, { message: 'discountValue cannot be negative' })
    discountValue?: number;
}
