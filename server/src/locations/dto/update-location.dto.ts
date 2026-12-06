import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateLocationDto {
    @ApiPropertyOptional({
        example: 'Main Retail Store Flagship',
        description: 'Location display name',
    })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    name?: string;

    @ApiPropertyOptional({
        example: 'Ground Floor, Shop 4B, Main Market',
        description: 'Physical address',
    })
    @IsOptional()
    @IsString()
    address?: string;

    @ApiPropertyOptional({
        example: true,
        description: 'Active status',
    })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}
