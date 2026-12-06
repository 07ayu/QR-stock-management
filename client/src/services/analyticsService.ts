import { apiRequest } from './apiClient';

export type DateRangePreset =
  | 'TODAY'
  | 'YESTERDAY'
  | 'LAST_7_DAYS'
  | 'LAST_30_DAYS'
  | 'THIS_MONTH'
  | 'PREVIOUS_MONTH'
  | 'CUSTOM';

export interface DateRangeBoundary {
  preset: DateRangePreset;
  startDate: string;
  endDate: string;
  timezone: string;
}

export interface AnalyticsSummary {
  revenue: string;
  grossProfit: string;
  grossMargin: number;
  unitsSold: number;
  salesCount: number;
  averageSaleValue: string;
}

export interface OverviewResponse {
  dateRange: DateRangeBoundary;
  summary: AnalyticsSummary;
}

export interface SalesTrendPoint {
  date: string;
  revenue: string;
  grossProfit: string;
  unitsSold: number;
  salesCount: number;
}

export interface SalesTrendResponse {
  dateRange: DateRangeBoundary;
  trends: SalesTrendPoint[];
}

export interface CategoryPerformancePoint {
  categoryName: string;
  unitsSold: number;
  revenue: string;
  grossProfit: string;
  revenueContribution: number;
}

export interface CategoryPerformanceResponse {
  dateRange: DateRangeBoundary;
  categories: CategoryPerformancePoint[];
}

export interface SalespersonPerformancePoint {
  userId: string;
  salespersonName: string;
  salesCount: number;
  unitsSold: number;
  revenue: string;
  grossProfit: string;
}

export interface SalespersonPerformanceResponse {
  dateRange: DateRangeBoundary;
  salespeople: SalespersonPerformancePoint[];
}

export interface AnalyticsQuery {
  range?: DateRangePreset;
  startDate?: string;
  endDate?: string;
}

function buildQueryString(query?: AnalyticsQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  if (query.range) params.append('range', query.range);
  if (query.startDate) params.append('startDate', query.startDate);
  if (query.endDate) params.append('endDate', query.endDate);
  const str = params.toString();
  return str ? `?${str}` : '';
}

export const analyticsService = {
  getOverview: async (query?: AnalyticsQuery): Promise<OverviewResponse> => {
    return apiRequest<OverviewResponse>(`/analytics/overview${buildQueryString(query)}`);
  },

  getSalesTrend: async (query?: AnalyticsQuery): Promise<SalesTrendResponse> => {
    return apiRequest<SalesTrendResponse>(`/analytics/sales-trend${buildQueryString(query)}`);
  },

  getCategoryPerformance: async (query?: AnalyticsQuery): Promise<CategoryPerformanceResponse> => {
    return apiRequest<CategoryPerformanceResponse>(`/analytics/category-performance${buildQueryString(query)}`);
  },

  getSalespersonPerformance: async (query?: AnalyticsQuery): Promise<SalespersonPerformanceResponse> => {
    return apiRequest<SalespersonPerformanceResponse>(`/analytics/salesperson-performance${buildQueryString(query)}`);
  },
};
