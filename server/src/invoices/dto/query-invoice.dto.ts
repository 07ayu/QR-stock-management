import {
    IsOptional,
    IsString,
    IsEnum,
    IsInt,
    Min,
    Max,
    IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { WhatsAppDeliveryStatus } from '../../common/enums.js';

export class QueryInvoiceDto {
    @ApiPropertyOptional({ description: 'Filter by invoice number (case-insensitive partial match)' })
    @IsOptional()
    @IsString()
    invoiceNumber?: string;

    @ApiPropertyOptional({ description: 'Filter by customer phone number' })
    @IsOptional()
    @IsString()
    customerPhone?: string;

    @ApiPropertyOptional({
        description: 'Filter by WhatsApp delivery status',
        enum: WhatsAppDeliveryStatus,
    })
    @IsOptional()
    @IsEnum(WhatsAppDeliveryStatus)
    whatsappStatus?: WhatsAppDeliveryStatus;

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
