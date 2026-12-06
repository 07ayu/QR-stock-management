import {
    IsNotEmpty,
    IsUUID,
    IsInt,
    Min,
    Max,
    IsNumber,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class ReceiveInventoryDto {
    @ApiProperty({
        example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        description: 'Product UUID to receive',
    })
    @IsUUID()
    @IsNotEmpty()
    productId: string;

    @ApiProperty({
        example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
        description: 'Destination location UUID (usually GODOWN or STORE)',
    })
    @IsUUID()
    @IsNotEmpty()
    locationId: string;

    @ApiProperty({
        example: 25,
        description: 'Quantity of individual units to receive (1 to 500 per batch)',
    })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(500)
    quantity: number;

    @ApiProperty({
        example: 450.00,
        description: 'Unit purchase/cost price paid to supplier',
    })
    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    unitPurchaseCost: number;

    @ApiProperty({
        example: 899.00,
        description: 'Selling price at receipt',
    })
    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    unitSellingPrice: number;

    @ApiPropertyOptional({
        example: 'INV-SURAT-2026-981',
        description: 'Supplier invoice or reference number',
    })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    supplierReference?: string;
}
