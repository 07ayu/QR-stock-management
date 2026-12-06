import { IsEnum, IsOptional, IsString, IsUUID, IsInt, Min, Max } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { InventoryItemStatus, LocationType } from '../../common/enums.js';

export class InventoryQueryDto {
    @ApiPropertyOptional({ description: 'Filter by Product UUID' })
    @IsOptional()
    @IsUUID()
    productId?: string;

    @ApiPropertyOptional({ description: 'Filter by Location UUID' })
    @IsOptional()
    @IsUUID()
    locationId?: string;

    @ApiPropertyOptional({
        enum: LocationType,
        description: 'Filter by Location Type (STORE or GODOWN)',
    })
    @IsOptional()
    @IsEnum(LocationType)
    locationType?: LocationType;

    @ApiPropertyOptional({
        enum: InventoryItemStatus,
        description: 'Filter by Item Status',
    })
    @IsOptional()
    @IsEnum(InventoryItemStatus)
    status?: InventoryItemStatus;

    @ApiPropertyOptional({
        description: 'Search by exact or partial item code',
    })
    @IsOptional()
    @IsString()
    itemCode?: string;

    @ApiPropertyOptional({
        description: 'Maximum number of items to return (default: 50, max: 200)',
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(200)
    limit?: number;

    @ApiPropertyOptional({
        description: 'Pagination offset (default: 0)',
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    offset?: number;
}
