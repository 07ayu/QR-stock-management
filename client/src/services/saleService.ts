import { checkOnlineStatus, apiRequest } from './apiClient';

export interface CreateSaleInput {
  customerName?: string;
  customerPhone?: string;
  items: Array<{
    itemId: string;
    salePrice?: number;
  }>;
  discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue?: number;
}

export interface SaleLineItem {
  id: string;
  salePrice: string;
  allocatedDiscount?: string;
  purchaseCostSnapshot?: string;
  grossProfitSnapshot?: string;
  inventoryItem: {
    id: string;
    itemCode: string;
    product?: {
      id: string;
      sku: string;
      name: string;
      size?: string | null;
      color?: string | null;
      category?: { name: string };
    };
    location?: {
      id: string;
      name: string;
      type: string;
    };
  };
}

export interface SaleRecord {
  id: string;
  saleNumber: string;
  customerName: string;
  customerPhone: string;
  subtotal: string;
  discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discountValue?: string;
  discountAmount?: string;
  totalAmount: string;
  soldAt: string;
  createdAt: string;
  soldByUser: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
  items: SaleLineItem[];
  totalCost?: string;
  grossProfit?: string;
}

export interface SaleListResponse {
  sales: SaleRecord[];
  total: number;
  limit: number;
  offset: number;
}

export const saleService = {
  /**
   * Fetch paginated sales ledger from real backend.
   */
  async getSales(params?: {
    saleNumber?: string;
    customerPhone?: string;
    limit?: number;
    offset?: number;
  }): Promise<SaleListResponse> {
    try {
      const searchParams = new URLSearchParams();
      if (params?.saleNumber) searchParams.set('saleNumber', params.saleNumber.trim());
      if (params?.customerPhone) searchParams.set('customerPhone', params.customerPhone.trim());
      if (params?.limit) searchParams.set('limit', String(params.limit));
      if (params?.offset) searchParams.set('offset', String(params.offset));

      const qs = searchParams.toString();
      const res = await apiRequest<SaleListResponse>(`/sales${qs ? `?${qs}` : ''}`);
      if (res && Array.isArray(res.sales)) {
        return res;
      }
    } catch (err) {
      console.error('Failed to fetch sales from API:', err);
    }

    return {
      sales: [],
      total: 0,
      limit: params?.limit || 50,
      offset: params?.offset || 0,
    };
  },

  /**
   * Fetch single sale by UUID or sale number.
   */
  async getSaleById(id: string): Promise<SaleRecord | null> {
    try {
      return await apiRequest<SaleRecord>(`/sales/${encodeURIComponent(id)}`);
    } catch (err) {
      console.error(`Failed to fetch sale ${id}:`, err);
      return null;
    }
  },

  /**
   * Execute transactional sale checkout on backend.
   * Atomically verifies items at STORE and marks them SOLD.
   * Transmits Idempotency-Key header to prevent duplicate sale records.
   */
  async recordSale(input: CreateSaleInput): Promise<SaleRecord> {
    checkOnlineStatus();

    if (!input.items || input.items.length === 0) {
      throw new Error('Cart is empty. Scan at least one item to proceed.');
    }

    const idempotencyKey =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sale-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const trimmedName = input.customerName?.trim();
    const trimmedPhone = input.customerPhone?.trim();

    return apiRequest<SaleRecord>('/sales', {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        customerName: trimmedName || undefined,
        customerPhone: trimmedPhone || undefined,
        items: input.items.map((i) => ({
          itemId: i.itemId.trim(),
          salePrice: i.salePrice !== undefined ? Number(i.salePrice) : undefined,
        })),
        discountType: input.discountType,
        discountValue: input.discountValue !== undefined ? Number(input.discountValue) : undefined,
      }),
    });
  },
};
