import { IsOptional, IsString, IsUUID, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class ProductQueryDto {
    @ApiPropertyOptional({
        description: 'Search term matching name or SKU',
    })
    @IsOptional()
    @IsString()
    search?: string;

    @ApiPropertyOptional({
        description: 'Filter by category UUID',
    })
    @IsOptional()
    @IsUUID()
    categoryId?: string;

    @ApiPropertyOptional({
        description: 'Filter by active status (default: true)',
    })
    @IsOptional()
    @Transform(({ value }) => {
        if (value === 'true' || value === true || value === '1') return true;
        if (value === 'false' || value === false || value === '0') return false;
        return undefined;
    })
    @IsBoolean()
    isActive?: boolean;
}
