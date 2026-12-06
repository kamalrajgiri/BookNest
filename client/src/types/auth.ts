export type UserRole = 'customer' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  message: string;
  accessToken: string;
  user: User;
}

export interface RegisterResponse {
  message: string;
  user: User;
  requiresVerification: boolean;
}

export interface EmailVerificationResponse {
  message: string;
}

export interface LogoutResponse {
  message: string;
}