import { IsNotEmpty, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TransferItemDto {
    @ApiProperty({
        example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
        description: 'Destination location UUID (STORE or GODOWN)',
    })
    @IsUUID()
    @IsNotEmpty()
    destinationLocationId: string;
}
