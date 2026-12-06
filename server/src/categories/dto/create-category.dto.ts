import { IsNotEmpty, IsString, MaxLength, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCategoryDto {
    @ApiProperty({
        example: 'Men Shirts',
        description: 'Unique category name',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @ApiPropertyOptional({
        example: 'Formal and casual shirts for men',
        description: 'Category description',
    })
    @IsOptional()
    @IsString()
    description?: string;
}
