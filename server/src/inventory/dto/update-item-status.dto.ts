import { IsEnum, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { InventoryItemStatus } from '../../common/enums.js';

export class UpdateItemStatusDto {
    @ApiProperty({
        enum: [
            InventoryItemStatus.AVAILABLE,
            InventoryItemStatus.DAMAGED,
            InventoryItemStatus.RETURNED,
        ],
        example: InventoryItemStatus.DAMAGED,
        description: 'New status for the inventory item (SOLD cannot be set manually)',
    })
    @IsEnum(InventoryItemStatus)
    @IsNotEmpty()
    status: InventoryItemStatus;
}
