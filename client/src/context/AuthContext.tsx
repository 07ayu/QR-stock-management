import React, { useState, useEffect } from 'react';
import type { User, UserRole, LocationType } from '../types';
import { AuthContext } from './authContextDefinition';
import { authService, type AuthUserResponse } from '../services/authService';

function mapAuthUserToClientUser(apiUser: AuthUserResponse): User {
  return {
    id: apiUser.id,
    name: apiUser.fullName || apiUser.email.split('@')[0],
    email: apiUser.email,
    role: apiUser.role as UserRole,
    isActive: apiUser.isActive,
    defaultLocation: 'store',
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    if (typeof localStorage === 'undefined') return null;
    const token = localStorage.getItem('sm_auth_token');
    const saved = localStorage.getItem('sm_current_user');
    if (!token) {
      if (saved) localStorage.removeItem('sm_current_user');
      return null;
    }
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return typeof localStorage !== 'undefined' && !!localStorage.getItem('sm_auth_token');
  });
  const [currentLocation, setCurrentLocation] = useState<LocationType>('store');
  const isDemoMode = false;

  useEffect(() => {
    const token = localStorage.getItem('sm_auth_token');
    if (!token) {
      return;
    }

    let isMounted = true;
    authService.getProfile()
      .then((profile) => {
        if (!isMounted) return;
        if (profile && profile.isActive) {
          const clientUser = mapAuthUserToClientUser(profile);
          setUser(clientUser);
          localStorage.setItem('sm_current_user', JSON.stringify(clientUser));
        } else {
          localStorage.removeItem('sm_auth_token');
          localStorage.removeItem('sm_current_user');
          setUser(null);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn('Session restoration failed:', err);
        localStorage.removeItem('sm_auth_token');
        localStorage.removeItem('sm_current_user');
        setUser(null);
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    const response = await authService.login({ email, password });
    if (response?.accessToken && response?.user) {
      localStorage.setItem('sm_auth_token', response.accessToken);
      const clientUser = mapAuthUserToClientUser(response.user);
      localStorage.setItem('sm_current_user', JSON.stringify(clientUser));
      setUser(clientUser);
      return true;
    }
    throw new Error('Authentication response was invalid.');
  };

  const logout = () => {
    localStorage.removeItem('sm_auth_token');
    localStorage.removeItem('sm_current_user');
    setUser(null);
  };

  const switchRole = (newRole: UserRole) => {
    console.warn(`Role switching to ${newRole} is disabled in production authentication mode. Please log in with the corresponding credentials.`);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || 'SALES_PERSON',
        currentLocation,
        setCurrentLocation,
        switchRole,
        login,
        logout,
        isLoading,
        isDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
