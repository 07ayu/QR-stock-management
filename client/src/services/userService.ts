import type { User, UserRole } from '../types';
import { apiRequest, checkOnlineStatus } from './apiClient';

export interface CreateStaffInput {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
}

export interface UpdateStaffInput {
  fullName?: string;
  role?: UserRole;
  isActive?: boolean;
}

let localStaffUsers: User[] = [
  { id: 'usr-owner-1', email: 'owner@clothingstore.com', name: 'Business Owner', role: 'OWNER', isActive: true, defaultLocation: 'store' },
  { id: 'usr-sales-1', email: 'sales1@clothingstore.com', name: 'Ravi Kumar (Sales)', role: 'SALES_PERSON', isActive: true, defaultLocation: 'store' },
  { id: 'usr-sales-2', email: 'sales2@clothingstore.com', name: 'Priya Sharma (Sales)', role: 'SALES_PERSON', isActive: true, defaultLocation: 'store' },
];

export const userService = {
  async getUsers(): Promise<User[]> {
    try {
      const res = await apiRequest<any[]>('/users');
      if (Array.isArray(res)) {
        localStaffUsers = res.map(u => ({
          id: u.id,
          email: u.email,
          name: u.fullName || u.email.split('@')[0],
          role: u.role,
          isActive: u.isActive,
          defaultLocation: 'store',
        }));
        return localStaffUsers;
      }
    } catch {
      // Fallback
    }
    return [...localStaffUsers];
  },

  async createUser(input: CreateStaffInput): Promise<User> {
    checkOnlineStatus();
    try {
      const res = await apiRequest<any>('/users', {
        method: 'POST',
        body: JSON.stringify(input),
      });

      const user: User = {
        id: res.id,
        email: res.email,
        name: res.fullName || res.email,
        role: res.role,
        isActive: res.isActive,
        defaultLocation: 'store',
      };
      localStaffUsers = [user, ...localStaffUsers];
      return user;
    } catch (err) {
      if ((err as any)?.status) throw err;
      const user: User = {
        id: `usr-${Date.now()}`,
        email: input.email,
        name: input.fullName,
        role: input.role,
        isActive: input.isActive ?? true,
        defaultLocation: 'store',
      };
      localStaffUsers = [user, ...localStaffUsers];
      return user;
    }
  },

  async updateUser(id: string, input: UpdateStaffInput): Promise<User> {
    checkOnlineStatus();
    try {
      const res = await apiRequest<any>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
      const updated: User = {
        id: res.id,
        email: res.email,
        name: res.fullName,
        role: res.role,
        isActive: res.isActive,
        defaultLocation: 'store',
      };
      localStaffUsers = localStaffUsers.map(u => (u.id === id ? updated : u));
      return updated;
    } catch (err) {
      if ((err as any)?.status) throw err;
      const idx = localStaffUsers.findIndex(u => u.id === id);
      if (idx === -1) throw new Error('User not found');
      const updated = {
        ...localStaffUsers[idx],
        name: input.fullName ?? localStaffUsers[idx].name,
        role: input.role ?? localStaffUsers[idx].role,
        isActive: input.isActive ?? localStaffUsers[idx].isActive,
      };
      localStaffUsers[idx] = updated;
      return updated;
    }
  },

  async changePassword(id: string, newPassword: string): Promise<void> {
    checkOnlineStatus();
    await apiRequest<{ message: string }>(`/users/${id}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword }),
    });
  },

  async deleteUser(id: string): Promise<void> {
    checkOnlineStatus();
    try {
      await apiRequest<void>(`/users/${id}`, {
        method: 'DELETE',
      });
      localStaffUsers = localStaffUsers.filter(u => u.id !== id);
    } catch (err) {
      if ((err as any)?.status) throw err;
      localStaffUsers = localStaffUsers.filter(u => u.id !== id);
    }
  },
};
