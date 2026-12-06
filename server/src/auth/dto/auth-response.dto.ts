import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../common/enums.js';

export class UserProfileDto {
    @ApiProperty({ example: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d' })
    id: string;

    @ApiProperty({ example: 'owner@clothingstore.com' })
    email: string;

    @ApiProperty({ example: 'Business Owner' })
    fullName: string;

    @ApiProperty({ enum: UserRole, example: UserRole.OWNER })
    role: UserRole;

    @ApiProperty({ example: true })
    isActive: boolean;

    @ApiProperty()
    createdAt: Date;

    @ApiProperty()
    updatedAt: Date;
}

export class LoginResponseDto {
    @ApiProperty({
        description: 'JWT bearer access token',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    accessToken: string;

    @ApiProperty({ type: UserProfileDto })
    user: UserProfileDto;
}
