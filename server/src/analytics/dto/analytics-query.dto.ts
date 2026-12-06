import { IsOptional, IsEnum, IsString, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DateRangePreset } from '../../common/enums.js';

export class AnalyticsQueryDto {
    @ApiPropertyOptional({
        enum: DateRangePreset,
        description: 'Preset date range filter for analytics calculation',
        example: DateRangePreset.LAST_30_DAYS,
        default: DateRangePreset.LAST_30_DAYS,
    })
    @IsOptional()
    @IsEnum(DateRangePreset, {
        message: 'range must be one of: TODAY, YESTERDAY, LAST_7_DAYS, LAST_30_DAYS, THIS_MONTH, PREVIOUS_MONTH, CUSTOM',
    })
    range?: DateRangePreset = DateRangePreset.LAST_30_DAYS;

    @ApiPropertyOptional({
        description: 'Start date for CUSTOM date range (YYYY-MM-DD or ISO 8601)',
        example: '2026-11-01',
    })
    @IsOptional()
    @IsString()
    startDate?: string;

    @ApiPropertyOptional({
        description: 'End date for CUSTOM date range (YYYY-MM-DD or ISO 8601)',
        example: '2026-11-19',
    })
    @IsOptional()
    @IsString()
    endDate?: string;
}
