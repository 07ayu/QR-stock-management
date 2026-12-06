/**
 * Centralized API client for Stock Management PWA.
 * Connects to NestJS REST backend via configured base URL.
 * 
 * Note: Browser code never connects directly to PostgreSQL.
 * All stock mutations require an active internet connection.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function checkOnlineStatus(): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('An active internet connection is required to perform stock-changing actions. Offline stock mutations are disabled.');
  }
  return true;
}

export async function apiRequest<T>(
  endpoint: string, 
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  // Attach stored JWT token if present
  const token = localStorage.getItem('sm_auth_token');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers
    });

    if (!res.ok) {
      const isAuthRequest = endpoint.includes('/auth/login') || endpoint.includes('/auth/me');
      if (res.status === 401 && !isAuthRequest) {
        localStorage.removeItem('sm_auth_token');
        localStorage.removeItem('sm_current_user');
        if (
          typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/login')
        ) {
          window.location.href = '/login';
        }
      }

      let errorData: any;
      try {
        errorData = await res.json();
      } catch {
        errorData = await res.text();
      }

      let message = `HTTP ${res.status}: ${res.statusText}`;
      if (errorData) {
        if (typeof errorData === 'string') {
          message = errorData;
        } else if (Array.isArray(errorData.message)) {
          message = errorData.message.join(', ');
        } else if (typeof errorData.message === 'string') {
          message = errorData.message;
        }
      }

      throw new ApiError(
        message, 
        res.status, 
        errorData
      );
    }

    // Return json if available
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return (await res.json()) as T;
    }
    return (await res.text()) as unknown as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(`Backend network error connecting to ${url}: ${(error as Error).message}`);
  }
}

/**
 * Registry of backend integration readiness.
 * Documents endpoints expected from the NestJS server.
 */
export const BACKEND_ENDPOINT_REGISTRY = {
  health: { endpoint: '/health', method: 'GET', status: 'available' },
  authLogin: { endpoint: '/auth/login', method: 'POST', status: 'available' },
  authMe: { endpoint: '/auth/me', method: 'GET', status: 'available' },
  categoriesList: { endpoint: '/categories', method: 'GET', status: 'available' },
  categoriesCreate: { endpoint: '/categories', method: 'POST', status: 'available' },
  locationsList: { endpoint: '/locations', method: 'GET', status: 'available' },
  productsList: { endpoint: '/products', method: 'GET', status: 'available' },
  productsCreate: { endpoint: '/products', method: 'POST', status: 'available' },
  inventoryList: { endpoint: '/inventory-items', method: 'GET', status: 'available' },
  inventoryIntake: { endpoint: '/inventory-items/bulk-create', method: 'POST', status: 'available' },
  transfersList: { endpoint: '/transfers', method: 'GET', status: 'available' },
  transfersCreate: { endpoint: '/transfers', method: 'POST', status: 'available' },
  salesList: { endpoint: '/sales', method: 'GET', status: 'available' },
  salesCreate: { endpoint: '/sales', method: 'POST', status: 'available' },
  dashboardOwner: { endpoint: '/dashboard/owner', method: 'GET', status: 'available' },
  dashboardSales: { endpoint: '/dashboard/sales', method: 'GET', status: 'available' },
} as const;
