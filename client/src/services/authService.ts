import { apiRequest } from './apiClient';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthUserResponse {
  id: string;
  email: string;
  fullName: string;
  role: 'OWNER' | 'SALES_PERSON';
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthLoginResponse {
  accessToken: string;
  user: AuthUserResponse;
}

export const authService = {
  /**
   * Authenticate against NestJS POST /api/auth/login.
   * Returns JWT accessToken and authenticated user profile.
   */
  async login(credentials: LoginCredentials): Promise<AuthLoginResponse> {
    return apiRequest<AuthLoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: credentials.email.trim(),
        password: credentials.password,
      }),
    });
  },

  /**
   * Retrieve current authenticated user profile via NestJS GET /api/auth/me.
   * Requires valid Bearer JWT.
   */
  async getProfile(): Promise<AuthUserResponse> {
    return apiRequest<AuthUserResponse>('/auth/me', {
      method: 'GET',
    });
  },
};
