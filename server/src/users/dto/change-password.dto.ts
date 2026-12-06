import { IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
    @ApiProperty({
        example: 'NewSecurePass123!',
        description: 'New password (min 8 characters)',
        minLength: 8,
        maxLength: 64,
    })
    @IsString()
    @MinLength(8)
    @MaxLength(64)
    newPassword: string;
}
