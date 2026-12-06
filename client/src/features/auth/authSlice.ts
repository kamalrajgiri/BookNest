import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import {
  login as loginService,
  googleLogin as googleLoginService,
  register as registerService,
  refreshSession,
  logout as logoutService,
} from '../../services/authService';

import {
  type User,
  type AuthResponse,
  type RegisterResponse,
} from '../../types/auth';

import type {
  LoginCredentials,
  RegisterCredentials,
} from '../../services/authService';

import { ApiError } from '../../services/api';

interface AuthState {
  user: User | null;
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated';
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  status: 'idle',
  error: null,
};

export interface LoginError {
  message: string;
  requiresVerification?: boolean;
}

function getLoginError(error: unknown): LoginError {
  if (error instanceof ApiError) {
    const data = error.data;

    if (typeof data === 'object' && data !== null) {
      const response = data as Record<string, unknown>;

      return {
        message:
          typeof response.message === 'string'
            ? response.message
            : error.message,
        requiresVerification: response.requiresVerification === true,
      };
    }

    return { message: error.message };
  }

  return { message: getErrorMessage(error) };
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export const login = createAsyncThunk<
  AuthResponse,
  LoginCredentials,
  { rejectValue: LoginError }
>(
  'auth/login',
  async (credentials, { rejectWithValue }) => {
    try {
      return await loginService(credentials);
    } catch (error) {
      return rejectWithValue(getLoginError(error));
    }
  }
);

export const loginWithGoogle = createAsyncThunk<
  AuthResponse,
  string,
  { rejectValue: string }
>(
  'auth/googleLogin',
  async (credential, { rejectWithValue }) => {
    try {
      return await googleLoginService(credential);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const register = createAsyncThunk<
  RegisterResponse,
  RegisterCredentials,
  { rejectValue: string }
>(
  'auth/register',
  async (credentials, { rejectWithValue }) => {
    try {
      return await registerService(credentials);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const initializeAuth = createAsyncThunk<
  AuthResponse | null
>(
  'auth/initialize',
  async () => {
    try {
      return await refreshSession();
    } catch {
      return null;
    }
  }
);

export const logout = createAsyncThunk(
  'auth/logout',
  async () => {
    await logoutService();
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    sessionExpired(state) {
      state.user = null;
      state.status = 'unauthenticated';
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(login.pending, (state) => {
        // state.status = 'loading';
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.status = 'authenticated';
        state.error = null;
      })
      .addCase(login.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.payload?.message ?? 'Login failed.';
      })

      // Google Login
      .addCase(loginWithGoogle.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loginWithGoogle.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.status = 'authenticated';
        state.error = null;
      })
      .addCase(loginWithGoogle.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.payload ?? 'Google login failed.';
      })

      // Registration
      .addCase(register.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(register.fulfilled, (state) => {
        state.status = 'unauthenticated';
        state.error = null;
      })
      .addCase(register.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.payload ?? 'Registration failed.';
      })

      // Initial session restoration
      .addCase(initializeAuth.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(initializeAuth.fulfilled, (state, action) => {
        if (action.payload) {
          state.user = action.payload.user;
          state.status = 'authenticated';
        } else {
          state.user = null;
          state.status = 'unauthenticated';
        }
      })

      // Logout
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
        state.error = null;
      })
      .addCase(logout.rejected, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
      });
  },

});

export const { clearAuthError, sessionExpired } = authSlice.actions;

export default authSlice.reducer;