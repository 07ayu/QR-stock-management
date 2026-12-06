import { IsInt, IsNotEmpty, IsUUID, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BulkTransferDto {
    @ApiProperty({
        example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        description: 'Product UUID to move stock for',
    })
    @IsUUID()
    @IsNotEmpty()
    productId: string;

    @ApiProperty({
        example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
        description: 'Source location UUID (STORE or GODOWN)',
    })
    @IsUUID()
    @IsNotEmpty()
    sourceLocationId: string;

    @ApiProperty({
        example: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380c33',
        description: 'Destination location UUID (STORE or GODOWN)',
    })
    @IsUUID()
    @IsNotEmpty()
    destinationLocationId: string;

    @ApiProperty({
        example: 5,
        description: 'Number of available items to transfer (1-500)',
    })
    @IsInt()
    @Min(1)
    @Max(500)
    quantity: number;
}
