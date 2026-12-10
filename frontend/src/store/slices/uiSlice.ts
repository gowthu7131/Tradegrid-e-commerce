import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type AuthModalTab = "login" | "register";

export interface ToastNotice {
  id: string;
  title: string;
  description?: string;
  tone: "success" | "error" | "info";
}

export interface CatalogFilterState {
  category: string;
  vendor: string;
  search: string;
  minPrice: string;
  maxPrice: string;
  verifiedOnly: boolean;
  inStock: boolean;
  sort: "newest" | "price_asc" | "price_desc";
}

export interface UiState {
  isCartDrawerOpen: boolean;
  isSpotlightOpen: boolean;
  isAuthModalOpen: boolean;
  authModalTab: AuthModalTab;
  catalogFilters: CatalogFilterState;
  toasts: ToastNotice[];
}

const initialFilters: CatalogFilterState = {
  category: "",
  vendor: "",
  search: "",
  minPrice: "",
  maxPrice: "",
  verifiedOnly: true,
  inStock: false,
  sort: "newest",
};

const initialState: UiState = {
  isCartDrawerOpen: false,
  isSpotlightOpen: false,
  isAuthModalOpen: false,
  authModalTab: "login",
  catalogFilters: initialFilters,
  toasts: [],
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setCartDrawerOpen(state, action: PayloadAction<boolean>) {
      state.isCartDrawerOpen = action.payload;
    },
    setSpotlightOpen(state, action: PayloadAction<boolean>) {
      state.isSpotlightOpen = action.payload;
    },
    openAuthModal(state, action: PayloadAction<AuthModalTab | undefined>) {
      state.isAuthModalOpen = true;
      if (action.payload) state.authModalTab = action.payload;
    },
    closeAuthModal(state) {
      state.isAuthModalOpen = false;
    },
    setAuthModalTab(state, action: PayloadAction<AuthModalTab>) {
      state.authModalTab = action.payload;
    },
    updateCatalogFilters(state, action: PayloadAction<Partial<CatalogFilterState>>) {
      state.catalogFilters = { ...state.catalogFilters, ...action.payload };
    },
    resetCatalogFilters(state) {
      state.catalogFilters = initialFilters;
    },
    pushToast(state, action: PayloadAction<Omit<ToastNotice, "id"> & { id?: string }>) {
      const id = action.payload.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      state.toasts = [...state.toasts.slice(-3), { ...action.payload, id }];
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
});

export const {
  setCartDrawerOpen,
  setSpotlightOpen,
  openAuthModal,
  closeAuthModal,
  setAuthModalTab,
  updateCatalogFilters,
  resetCatalogFilters,
  pushToast,
  dismissToast,
} = uiSlice.actions;

export default uiSlice.reducer;
