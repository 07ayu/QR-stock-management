import type { InventoryItem, StockSummary, LocationType } from '../types';
import { DEMO_INVENTORY_ITEMS, DEMO_STOCK_SUMMARIES } from './mockData';
import { checkOnlineStatus, apiRequest } from './apiClient';

let localInventoryItems: InventoryItem[] = [...DEMO_INVENTORY_ITEMS];
let localStockSummaries: StockSummary[] = [...DEMO_STOCK_SUMMARIES];

export interface ReceiveBatchResponse {
  receivingRecord: {
    id: string;
    receivingNumber: string;
    quantity: number;
    unitPurchaseCost: string;
    unitSellingPrice: string;
    supplierReference?: string | null;
    receivedAt: string;
  };
  product: {
    id: string;
    sku: string;
    name: string;
    size?: string | null;
    color?: string | null;
    category?: string | null;
  };
  location: {
    id: string;
    code: string;
    name: string;
    type: string;
  };
  items: Array<{
    id: string;
    itemCode: string;
    status: string;
    purchaseCost?: string;
    sellingPriceAtReceipt: string;
    qrData: string;
  }>;
}

export interface StockTransferRecord {
  id: string;
  transferredAt: string;
  sourceLocation: {
    id: string;
    code: string;
    name: string;
    type: string;
  };
  destinationLocation: {
    id: string;
    code: string;
    name: string;
    type: string;
  };
  inventoryItem: {
    id: string;
    itemCode: string;
    product?: {
      id: string;
      sku: string;
      name: string;
      size?: string | null;
      color?: string | null;
    };
  };
  transferredByUser: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
}

export interface TransferHistoryResponse {
  transfers: StockTransferRecord[];
  total: number;
  limit: number;
  offset: number;
}

export const inventoryService = {
  async getStockSummaries(): Promise<StockSummary[]> {
    try {
      const summaries = await apiRequest<any[]>('/inventory/summary');
      if (Array.isArray(summaries)) {
        return summaries.map(s => ({
          productId: s.productId,
          sku: s.sku,
          productName: s.productName,
          category: s.category || 'General',
          unitPrice: Number(s.unitPrice || 0),
          costPrice: 0,
          storeQty: Number(s.storeQty || 0),
          godownQty: Number(s.godownQty || 0),
          totalQty: Number(s.totalQty || 0),
          minThreshold: 5,
          isLowStock: Number(s.totalQty || 0) < 5,
        }));
      }
    } catch {
      // Fall back to local store
    }
    return [...localStockSummaries];
  },

  async getInventoryItems(params?: {
    location?: LocationType;
    status?: string;
    productId?: string;
  }): Promise<InventoryItem[]> {
    try {
      const searchParams = new URLSearchParams();
      if (params?.location) searchParams.set('locationType', params.location.toUpperCase());
      if (params?.status) searchParams.set('status', params.status);
      if (params?.productId) searchParams.set('productId', params.productId);

      const qs = searchParams.toString();
      const res = await apiRequest<{ items: any[]; total: number }>(`/inventory${qs ? `?${qs}` : ''}`);

      if (res && Array.isArray(res.items)) {
        return res.items.map(item => ({
          id: item.id,
          qrCode: item.itemCode,
          productId: item.product?.id,
          productName: item.product?.name,
          sku: item.product?.sku,
          size: item.product?.size || null,
          color: item.product?.color || null,
          location: (item.location?.type?.toLowerCase() || 'store') as LocationType,
          locationId: item.location?.id,
          status: item.status?.toLowerCase() as any,
          purchaseCost: item.purchaseCost,
          sellingPriceAtReceipt: item.sellingPriceAtReceipt,
          qrData: item.itemCode,
          receivedAt: item.receivedAt,
          lastMovedAt: item.updatedAt || item.receivedAt,
        }));
      }
    } catch {
      // Fall back to local store
    }

    let items = [...localInventoryItems];
    if (params?.location) {
      items = items.filter(item => item.location === params.location);
    }
    if (params?.status) {
      items = items.filter(item => item.status.toLowerCase() === params.status?.toLowerCase());
    }
    return items;
  },

  /**
   * Look up a physical item by its unique physical QR code.
   * Note: A scan NEVER mutates status.
   */
  async lookupItemByQr(qrCode: string): Promise<any | null> {
    const cleanQr = qrCode.trim().toUpperCase();

    try {
      const item = await apiRequest<any>(`/inventory/scan/${encodeURIComponent(cleanQr)}`);
      if (item && item.itemCode) {
        return {
          id: item.id,
          qrCode: item.itemCode,
          productId: item.product?.id,
          productName: item.product?.name,
          sku: item.product?.sku,
          size: item.product?.size,
          color: item.product?.color,
          location: (item.location?.type?.toLowerCase() || 'store') as LocationType,
          locationId: item.location?.id,
          locationName: item.location?.name,
          status: item.status?.toLowerCase() as any,
          purchaseCost: item.purchaseCost,
          sellingPriceAtReceipt: item.sellingPriceAtReceipt,
          canBeSold: item.canBeSold,
          cannotBeSoldReason: item.cannotBeSoldReason,
          receivedAt: item.receivedAt,
          lastMovedAt: item.receivedAt,
        };
      }
    } catch {
      // Fall back to local store
    }

    const item = localInventoryItems.find(
      i => i.qrCode.toUpperCase() === cleanQr
    );
    return item ? { ...item } : null;
  },

  /**
   * Receive stock batch with backend sequence generation.
   */
  async receiveBatch(params: {
    productId: string;
    locationId: string;
    quantity: number;
    unitPurchaseCost: number;
    unitSellingPrice: number;
    supplierReference?: string;
  }): Promise<ReceiveBatchResponse> {
    checkOnlineStatus();

    const res = await apiRequest<ReceiveBatchResponse>('/inventory/receive', {
      method: 'POST',
      body: JSON.stringify({
        productId: params.productId,
        locationId: params.locationId,
        quantity: params.quantity,
        unitPurchaseCost: params.unitPurchaseCost,
        unitSellingPrice: params.unitSellingPrice,
        supplierReference: params.supplierReference?.trim() || undefined,
      }),
    });

    // Update local cache for immediate reactivity
    const newItems: InventoryItem[] = res.items.map(i => ({
      id: i.id,
      qrCode: i.itemCode,
      productId: res.product.id,
      productName: res.product.name,
      sku: res.product.sku,
      size: res.product.size,
      color: res.product.color,
      location: (res.location.type.toLowerCase() || 'godown') as LocationType,
      locationId: res.location.id,
      status: 'available',
      batchNumber: res.receivingRecord.receivingNumber,
      purchaseCost: i.purchaseCost,
      sellingPriceAtReceipt: i.sellingPriceAtReceipt,
      qrData: i.itemCode,
      receivedAt: res.receivingRecord.receivedAt,
      lastMovedAt: res.receivingRecord.receivedAt,
    }));

    localInventoryItems = [...newItems, ...localInventoryItems];
    return res;
  },

  /**
   * Transfer an item directly to destination location.
   */
  async transferItem(itemId: string, destinationLocationId: string): Promise<any> {
    checkOnlineStatus();

    const res = await apiRequest<any>(`/inventory/${itemId}/transfer`, {
      method: 'PATCH',
      body: JSON.stringify({ destinationLocationId }),
    });

    // Update local store
    localInventoryItems = localInventoryItems.map(item => {
      if (item.id === itemId) {
        return {
          ...item,
          location: (res.currentLocation?.type?.toLowerCase() || 'store') as LocationType,
          locationId: res.currentLocation?.id,
          lastMovedAt: new Date().toISOString(),
        };
      }
      return item;
    });

    return res;
  },

  /**
   * Bulk transfer N available units for a product between two locations.
   */
  async bulkTransferByProduct(params: {
    productId: string;
    sourceLocationId: string;
    destinationLocationId: string;
    quantity: number;
  }): Promise<{
    movedCount: number;
    itemCodes: string[];
    sourceLocation: { id: string; code: string; name: string; type: string };
    destinationLocation: { id: string; code: string; name: string; type: string };
  }> {
    checkOnlineStatus();

    const res = await apiRequest<{
      movedCount: number;
      itemCodes: string[];
      sourceLocation: { id: string; code: string; name: string; type: string };
      destinationLocation: { id: string; code: string; name: string; type: string };
    }>('/inventory/transfers/bulk', {
      method: 'POST',
      body: JSON.stringify(params),
    });

    const movedSet = new Set((res.itemCodes || []).map(c => c.toUpperCase()));
    const destType = (res.destinationLocation?.type?.toLowerCase() || 'store') as LocationType;
    localInventoryItems = localInventoryItems.map(item => {
      if (movedSet.has(item.qrCode.toUpperCase())) {
        return {
          ...item,
          location: destType,
          locationId: res.destinationLocation.id,
          lastMovedAt: new Date().toISOString(),
        };
      }
      return item;
    });

    return res;
  },

  /**
   * Fetch persistent transfer history (OWNER only).
   */
  async getTransferHistory(limit = 50, offset = 0): Promise<TransferHistoryResponse> {
    try {
      const res = await apiRequest<TransferHistoryResponse>(
        `/inventory/transfers?limit=${limit}&offset=${offset}`,
      );
      if (res && Array.isArray(res.transfers)) {
        return res;
      }
    } catch {
      // Fallback
    }
    return {
      transfers: [],
      total: 0,
      limit,
      offset,
    };
  },
};
