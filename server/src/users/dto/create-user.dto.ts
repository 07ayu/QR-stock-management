import {
    IsEmail,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsBoolean,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../../common/enums.js';

export class CreateUserDto {
    @ApiProperty({ example: 'sales@example.com', description: 'Unique user email' })
    @IsEmail()
    @MaxLength(255)
    email: string;

    @ApiProperty({
        example: 'StrongPass123!',
        description: 'Plaintext password (min 8 characters)',
        minLength: 8,
        maxLength: 64,
    })
    @IsString()
    @MinLength(8)
    @MaxLength(64)
    password: string;

    @ApiProperty({ example: 'Ravi Kumar', description: 'Full name of the user' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    fullName: string;

    @ApiProperty({
        enum: UserRole,
        default: UserRole.SALES_PERSON,
        description: 'Assigned role (OWNER or SALES_PERSON)',
    })
    @IsEnum(UserRole)
    role: UserRole;

    @ApiPropertyOptional({ default: true, description: 'Whether the account is active' })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}
