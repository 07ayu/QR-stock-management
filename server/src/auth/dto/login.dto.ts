import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
    @ApiProperty({
        example: 'owner@clothingstore.com',
        description: 'User email address',
    })
    @IsEmail()
    email: string;

    @ApiProperty({
        example: 'OwnerPassword123!',
        description: 'Account password',
    })
    @IsString()
    @IsNotEmpty()
    password: string;
}
