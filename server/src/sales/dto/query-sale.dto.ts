import {
    IsOptional,
    IsString,
    IsInt,
    Min,
    Max,
    IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class QuerySaleDto {
    @ApiPropertyOptional({ description: 'Filter by sale number (case-insensitive substring)' })
    @IsOptional()
    @IsString()
    saleNumber?: string;

    @ApiPropertyOptional({ description: 'Filter by customer phone number' })
    @IsOptional()
    @IsString()
    customerPhone?: string;

    @ApiPropertyOptional({ description: 'Start date filter (ISO 8601 string)' })
    @IsOptional()
    @IsDateString()
    startDate?: string;

    @ApiPropertyOptional({ description: 'End date filter (ISO 8601 string)' })
    @IsOptional()
    @IsDateString()
    endDate?: string;

    @ApiPropertyOptional({ description: 'Number of records to return (default 50, max 100)' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 50;

    @ApiPropertyOptional({ description: 'Offset for pagination (default 0)' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    offset?: number = 0;
}
