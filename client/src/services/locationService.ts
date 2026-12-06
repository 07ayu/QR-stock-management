import type { LocationRecord } from '../types';
import { apiRequest } from './apiClient';

let localLocations: LocationRecord[] = [
  { id: 'loc-store', code: 'LOC-STORE', name: 'Main Retail Store', type: 'STORE', address: 'Retail Front Counter', isActive: true },
  { id: 'loc-godown', code: 'LOC-GODOWN', name: 'Central Godown', type: 'GODOWN', address: 'Central Bulk Storage Warehouse', isActive: true },
];

export const locationService = {
  async getLocations(includeInactive = false): Promise<LocationRecord[]> {
    try {
      const query = includeInactive ? '?includeInactive=true' : '';
      const res = await apiRequest<LocationRecord[]>(`/locations${query}`);
      if (Array.isArray(res)) {
        localLocations = res;
        return res;
      }
    } catch {
      // Fallback
    }
    return includeInactive ? [...localLocations] : localLocations.filter(l => l.isActive);
  },
};
