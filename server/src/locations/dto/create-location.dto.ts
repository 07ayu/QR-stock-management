import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LocationType } from '../../common/enums.js';

export class CreateLocationDto {
    @ApiProperty({
        example: 'LOC-STORE',
        description: 'Unique location code',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    code: string;

    @ApiProperty({
        example: 'Main Retail Store',
        description: 'Location display name',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    name: string;

    @ApiProperty({
        enum: LocationType,
        example: LocationType.STORE,
        description: 'Type of location (STORE or GODOWN)',
    })
    @IsEnum(LocationType)
    @IsNotEmpty()
    type: LocationType;

    @ApiPropertyOptional({
        example: 'Ground Floor, Main Market',
        description: 'Physical address of the location',
    })
    @IsOptional()
    @IsString()
    address?: string;
}
