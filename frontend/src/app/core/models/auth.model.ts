export type UserRole = 'client' | 'merchant' | 'admin' | 'courier';

export interface AuthUser {
  id: string;
  email?: string;
  fullName?: string;
  phone?: string | null;
  role: UserRole;
  [key: string]: unknown;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}
