import { checkOnlineStatus, apiRequest } from './apiClient';

export interface InvoiceItemPayload {
  itemId?: string;
  itemCode: string;
  productName: string;
  sku: string;
  size: string | null;
  color: string | null;
  category: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  whatsappStatus: 'NOT_SENT' | 'SENT' | 'DELIVERED' | 'FAILED';
  whatsappMessageId: string | null;
  sentAt: string | null;
  lastAttemptAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  invoicePayload: {
    businessName: string;
    businessDetails: {
      storeCode: string;
      facilityType: string;
      description?: string;
    };
    invoiceNumber: string;
    saleNumber: string;
    saleDate: string;
    customerName: string;
    customerPhone: string;
    soldBy: {
      id?: string;
      fullName?: string;
      email?: string;
    };
    items: InvoiceItemPayload[];
    itemCount: number;
    subtotal: string;
    discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
    discountValue?: string;
    discountAmount?: string;
    finalPayableAmount: string;
    currency: string;
    isSimulatedDemo: boolean;
    deliveryDisclaimer: string;
  };
  sale?: {
    id: string;
    saleNumber: string;
    customerName: string;
    customerPhone: string;
    subtotal?: string;
    discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
    discountValue?: string;
    discountAmount?: string;
    totalAmount: string;
    soldAt: string;
    soldByUser?: {
      id: string;
      fullName: string;
      email: string;
      role: string;
    };
  };
}

export interface InvoiceListResponse {
  invoices: InvoiceRecord[];
  total: number;
  limit: number;
  offset: number;
}

export const invoiceService = {
  /**
   * Fetch paginated invoice records from backend API.
   */
  async getInvoices(params?: {
    invoiceNumber?: string;
    customerPhone?: string;
    whatsappStatus?: string;
    limit?: number;
    offset?: number;
  }): Promise<InvoiceListResponse> {
    try {
      const searchParams = new URLSearchParams();
      if (params?.invoiceNumber) searchParams.set('invoiceNumber', params.invoiceNumber.trim());
      if (params?.customerPhone) searchParams.set('customerPhone', params.customerPhone.trim());
      if (params?.whatsappStatus) searchParams.set('whatsappStatus', params.whatsappStatus);
      if (params?.limit) searchParams.set('limit', String(params.limit));
      if (params?.offset) searchParams.set('offset', String(params.offset));

      const qs = searchParams.toString();
      const res = await apiRequest<InvoiceListResponse>(`/invoices${qs ? `?${qs}` : ''}`);
      if (res && Array.isArray(res.invoices)) {
        return res;
      }
    } catch (err) {
      console.error('Failed to fetch invoices:', err);
    }

    return {
      invoices: [],
      total: 0,
      limit: params?.limit || 50,
      offset: params?.offset || 0,
    };
  },

  /**
   * Fetch single invoice by ID or invoice number.
   */
  async getInvoiceById(id: string): Promise<InvoiceRecord | null> {
    try {
      return await apiRequest<InvoiceRecord>(`/invoices/${encodeURIComponent(id)}`);
    } catch (err) {
      console.error(`Failed to fetch invoice ${id}:`, err);
      return null;
    }
  },

  /**
   * Fetch invoice associated with a specific sale ID.
   */
  async getInvoiceBySaleId(saleId: string): Promise<InvoiceRecord | null> {
    try {
      return await apiRequest<InvoiceRecord>(`/invoices/sale/${encodeURIComponent(saleId)}`);
    } catch (err) {
      console.error(`Failed to fetch invoice for sale ${saleId}:`, err);
      return null;
    }
  },

  /**
   * Retry simulated WhatsApp delivery (DEMO MODE).
   */
  async retryWhatsAppDelivery(invoiceId: string): Promise<InvoiceRecord> {
    checkOnlineStatus();
    return apiRequest<InvoiceRecord>(`/invoices/${encodeURIComponent(invoiceId)}/retry`, {
      method: 'POST',
    });
  },

  /**
   * Simulate delivery confirmation (SENT -> DELIVERED) for demo verification.
   */
  async simulateDeliveredConfirmation(invoiceId: string): Promise<InvoiceRecord> {
    checkOnlineStatus();
    return apiRequest<InvoiceRecord>(`/invoices/${encodeURIComponent(invoiceId)}/simulate-delivery`, {
      method: 'POST',
    });
  },
};
