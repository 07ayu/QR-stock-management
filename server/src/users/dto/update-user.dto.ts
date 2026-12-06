import {
    IsEnum,
    IsOptional,
    IsBoolean,
    IsString,
    MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../../common/enums.js';

export class UpdateUserDto {
    @ApiPropertyOptional({
        example: 'Ravi Kumar',
        description: 'Full name of the user',
    })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    fullName?: string;

    @ApiPropertyOptional({
        enum: UserRole,
        description: 'Assigned role (OWNER or SALES_PERSON)',
    })
    @IsOptional()
    @IsEnum(UserRole)
    role?: UserRole;

    @ApiPropertyOptional({
        example: true,
        description: 'Whether the account is active',
    })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}
