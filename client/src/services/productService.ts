import type { Product, ProductStatus } from '../types';
import { DEMO_PRODUCTS } from './mockData';
import { checkOnlineStatus, apiRequest } from './apiClient';

// In-memory demo store to allow interactive frontend testing / offline fallback
let localProducts = [...DEMO_PRODUCTS];

export interface CreateProductInput {
  sku: string;
  name: string;
  category?: string;
  categoryId?: string;
  size?: string;
  color?: string;
  unit?: string;
  unitPrice: number;
  costPrice?: number;
  minStockThreshold?: number;
  description?: string;
}

export interface UpdateProductInput {
  sku?: string;
  name?: string;
  categoryId?: string;
  size?: string;
  color?: string;
  unitPrice?: number;
  description?: string;
  isActive?: boolean;
}

export const productService = {
  async getProducts(): Promise<Product[]> {
    try {
      const res = await apiRequest<any[]>('/products');
      if (Array.isArray(res)) {
        return res.map(p => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category?.name || 'General',
          categoryId: p.category?.id,
          size: p.size || null,
          color: p.color || null,
          unit: 'pcs',
          unitPrice: Number(p.defaultSellingPrice || 0),
          costPrice: 0,
          minStockThreshold: 5,
          description: p.description || '',
          status: p.isActive ? 'active' : 'archived',
          createdAt: p.createdAt,
        }));
      }
    } catch {
      // Gracefully fall back to local store if server is not reachable
    }
    return [...localProducts];
  },

  async createProduct(input: CreateProductInput): Promise<Product> {
    checkOnlineStatus();

    try {
      if (input.categoryId) {
        const backendRes = await apiRequest<any>('/products', {
          method: 'POST',
          body: JSON.stringify({
            sku: input.sku.trim().toUpperCase(),
            name: input.name.trim(),
            categoryId: input.categoryId,
            defaultSellingPrice: Number(input.unitPrice),
            size: input.size?.trim() || undefined,
            color: input.color?.trim() || undefined,
            description: input.description?.trim() || undefined,
          }),
        });

        const created: Product = {
          id: backendRes.id,
          sku: backendRes.sku,
          name: backendRes.name,
          category: backendRes.category?.name || input.category || 'General',
          categoryId: backendRes.category?.id || input.categoryId,
          size: backendRes.size || input.size || null,
          color: backendRes.color || input.color || null,
          unit: 'pcs',
          unitPrice: Number(backendRes.defaultSellingPrice),
          costPrice: Number(input.costPrice || 0),
          minStockThreshold: Number(input.minStockThreshold) || 5,
          description: backendRes.description,
          status: backendRes.isActive ? 'active' : 'archived',
          createdAt: backendRes.createdAt,
        };

        localProducts = [created, ...localProducts];
        return created;
      }
    } catch (err) {
      if ((err as any)?.status) throw err;
      console.warn('Backend product creation error, falling back:', err);
    }

    // Validate SKU uniqueness locally
    const existing = localProducts.find(
      p => p.sku.trim().toUpperCase() === input.sku.trim().toUpperCase()
    );
    if (existing) {
      throw new Error(`A product with SKU "${input.sku}" already exists.`);
    }

    const newProduct: Product = {
      id: `prd_${Date.now()}`,
      sku: input.sku.trim().toUpperCase(),
      name: input.name.trim(),
      category: input.category?.trim() || 'General',
      categoryId: input.categoryId,
      size: input.size?.trim() || null,
      color: input.color?.trim() || null,
      unit: input.unit || 'pcs',
      unitPrice: Number(input.unitPrice),
      costPrice: Number(input.costPrice || 0),
      minStockThreshold: Number(input.minStockThreshold) || 5,
      description: input.description?.trim(),
      status: 'active',
      createdAt: new Date().toISOString()
    };

    localProducts = [newProduct, ...localProducts];
    return newProduct;
  },

  async updateProduct(id: string, input: UpdateProductInput): Promise<Product> {
    checkOnlineStatus();

    try {
      const payload: any = {};
      if (input.sku !== undefined) payload.sku = input.sku.trim().toUpperCase();
      if (input.name !== undefined) payload.name = input.name.trim();
      if (input.categoryId !== undefined) payload.categoryId = input.categoryId;
      if (input.size !== undefined) payload.size = input.size.trim() || null;
      if (input.color !== undefined) payload.color = input.color.trim() || null;
      if (input.unitPrice !== undefined) payload.defaultSellingPrice = Number(input.unitPrice);
      if (input.description !== undefined) payload.description = input.description.trim() || null;
      if (input.isActive !== undefined) payload.isActive = input.isActive;

      const backendRes = await apiRequest<any>(`/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      const updated: Product = {
        id: backendRes.id,
        sku: backendRes.sku,
        name: backendRes.name,
        category: backendRes.category?.name || 'General',
        categoryId: backendRes.category?.id,
        size: backendRes.size || null,
        color: backendRes.color || null,
        unit: 'pcs',
        unitPrice: Number(backendRes.defaultSellingPrice),
        costPrice: 0,
        minStockThreshold: 5,
        description: backendRes.description,
        status: backendRes.isActive ? 'active' : 'archived',
        createdAt: backendRes.createdAt,
      };

      localProducts = localProducts.map(p => (p.id === id ? updated : p));
      return updated;
    } catch (err) {
      if ((err as any)?.status) throw err;
      const idx = localProducts.findIndex(p => p.id === id);
      if (idx === -1) throw new Error('Product not found');
      const updated = {
        ...localProducts[idx],
        ...input,
        sku: input.sku ? input.sku.toUpperCase() : localProducts[idx].sku,
        unitPrice: input.unitPrice !== undefined ? Number(input.unitPrice) : localProducts[idx].unitPrice,
        status: (input.isActive !== undefined ? (input.isActive ? 'active' : 'archived') : localProducts[idx].status) as ProductStatus,
      };
      localProducts[idx] = updated;
      return updated;
    }
  },

  async deleteProduct(id: string): Promise<void> {
    checkOnlineStatus();
    try {
      await apiRequest<void>(`/products/${id}`, {
        method: 'DELETE',
      });
      localProducts = localProducts.filter(p => p.id !== id);
    } catch (err) {
      if ((err as any)?.status) throw err;
      localProducts = localProducts.filter(p => p.id !== id);
    }
  },

  async updateStatus(id: string, status: ProductStatus): Promise<Product> {
    return this.updateProduct(id, { isActive: status === 'active' });
  }
};
