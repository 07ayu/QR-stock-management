import { IsString, MaxLength, IsOptional, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateCategoryDto {
    @ApiPropertyOptional({
        example: 'Men Shirts',
        description: 'Unique category name',
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    name?: string;

    @ApiPropertyOptional({
        example: 'Formal and casual shirts for men',
        description: 'Category description',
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
