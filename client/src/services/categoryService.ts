import type { Category } from '../types';
import { apiRequest, checkOnlineStatus } from './apiClient';

let localCategories: Category[] = [
  { id: 'cat-mens-shirts', name: 'Shirts & Tops', description: 'Men formal and casual shirts', isActive: true },
  { id: 'cat-trousers', name: 'Trousers & Pants', description: 'Chinos, formal trousers, denim', isActive: true },
  { id: 'cat-ethnic', name: 'Ethnic Wear', description: 'Kurtas, sherwanis, jackets', isActive: true },
  { id: 'cat-tshirts', name: 'T-Shirts & Polos', description: 'Cotton crew necks, polo t-shirts', isActive: true },
  { id: 'cat-accessories', name: 'Accessories', description: 'Belts, ties, socks', isActive: true },
];

export const categoryService = {
  async getCategories(includeInactive = true): Promise<Category[]> {
    try {
      const query = includeInactive ? '?includeInactive=true' : '';
      const res = await apiRequest<Category[]>(`/categories${query}`);
      if (Array.isArray(res)) {
        localCategories = res;
        return res;
      }
    } catch {
      // Fallback to local
    }
    return includeInactive ? [...localCategories] : localCategories.filter(c => c.isActive);
  },

  async createCategory(dto: { name: string; description?: string }): Promise<Category> {
    checkOnlineStatus();
    try {
      const res = await apiRequest<Category>('/categories', {
        method: 'POST',
        body: JSON.stringify(dto),
      });
      localCategories = [res, ...localCategories];
      return res;
    } catch (err) {
      // If error from backend ApiError, throw it directly
      if ((err as any)?.status) throw err;
      // Local fallback
      const newCat: Category = {
        id: `cat-${Date.now()}`,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        isActive: true,
      };
      localCategories = [newCat, ...localCategories];
      return newCat;
    }
  },

  async updateCategory(
    id: string,
    dto: { name?: string; description?: string; isActive?: boolean },
  ): Promise<Category> {
    checkOnlineStatus();
    try {
      const res = await apiRequest<Category>(`/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(dto),
      });
      localCategories = localCategories.map(c => (c.id === id ? res : c));
      return res;
    } catch (err) {
      if ((err as any)?.status) throw err;
      const idx = localCategories.findIndex(c => c.id === id);
      if (idx === -1) throw new Error('Category not found');
      const updated = {
        ...localCategories[idx],
        ...dto,
      };
      localCategories[idx] = updated;
      return updated;
    }
  },

  async deleteCategory(id: string): Promise<void> {
    checkOnlineStatus();
    try {
      await apiRequest<void>(`/categories/${id}`, {
        method: 'DELETE',
      });
      localCategories = localCategories.filter(c => c.id !== id);
    } catch (err) {
      if ((err as any)?.status) throw err;
      localCategories = localCategories.filter(c => c.id !== id);
    }
  },
};
