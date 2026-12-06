export enum UserRole {
    OWNER = 'OWNER',
    SALES_PERSON = 'SALES_PERSON',
}

export enum LocationType {
    STORE = 'STORE',
    GODOWN = 'GODOWN',
}

export enum InventoryItemStatus {
    AVAILABLE = 'AVAILABLE',
    SOLD = 'SOLD',
    DAMAGED = 'DAMAGED',
    RETURNED = 'RETURNED',
}

export enum WhatsAppDeliveryStatus {
    NOT_SENT = 'NOT_SENT',
    SENT = 'SENT',
    DELIVERED = 'DELIVERED',
    FAILED = 'FAILED',
}

export enum DiscountType {
    PERCENTAGE = 'PERCENTAGE',
    FIXED_AMOUNT = 'FIXED_AMOUNT',
}

export enum DateRangePreset {
    TODAY = 'TODAY',
    YESTERDAY = 'YESTERDAY',
    LAST_7_DAYS = 'LAST_7_DAYS',
    LAST_30_DAYS = 'LAST_30_DAYS',
    THIS_MONTH = 'THIS_MONTH',
    PREVIOUS_MONTH = 'PREVIOUS_MONTH',
    CUSTOM = 'CUSTOM',
}
