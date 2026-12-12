import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { UserProfile } from "../../types/api";

export const AUTH_STORAGE_KEY = "tradegrid_auth";
export const GUEST_CART_STORAGE_KEY = "tradegrid_guest_cart_token";

export interface AuthState {
  user: UserProfile | null;
  accessToken: string | null;
  refreshToken: string | null;
}

function loadPersistedAuth(): AuthState {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { user: null, accessToken: null, refreshToken: null };
    const parsed = JSON.parse(raw) as Partial<AuthState>;
    return {
      user: parsed.user ?? null,
      accessToken: parsed.accessToken ?? null,
      refreshToken: parsed.refreshToken ?? null,
    };
  } catch {
    return { user: null, accessToken: null, refreshToken: null };
  }
}

function persistAuth(state: AuthState): void {
  try {
    if (!state.accessToken) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredGuestToken(): string | null {
  try {
    return localStorage.getItem(GUEST_CART_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredGuestToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(GUEST_CART_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredCartData(): void {
  setStoredGuestToken(null);
}

const initialState: AuthState = loadPersistedAuth();

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials(
      state,
      action: PayloadAction<{ user?: UserProfile | null; access: string; refresh?: string | null }>
    ) {
      if (action.payload.user !== undefined) {
        state.user = action.payload.user;
      }
      state.accessToken = action.payload.access;
      if (action.payload.refresh !== undefined) {
        state.refreshToken = action.payload.refresh;
      }
      persistAuth(state);
    },
    setUserProfile(state, action: PayloadAction<UserProfile>) {
      state.user = action.payload;
      persistAuth(state);
    },
    clearCredentials(state) {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      persistAuth(state);
    },
  },
});

export const { setCredentials, setUserProfile, clearCredentials } = authSlice.actions;
export default authSlice.reducer;
