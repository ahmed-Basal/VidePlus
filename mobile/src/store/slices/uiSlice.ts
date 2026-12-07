import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_API_BASE_URL } from '@/lib/format';
import type { ThemeMode } from '@/theme/tokens';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface UiState {
  theme: ThemeMode;
  apiBaseUrl: string;
  toasts: ToastItem[];
  coldStartVisible: boolean;
  searchHistory: string[];
}

const initialState: UiState = {
  theme: 'dark',
  apiBaseUrl: DEFAULT_API_BASE_URL,
  toasts: [],
  coldStartVisible: false,
  searchHistory: [],
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleTheme(state) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
    },
    setTheme(state, action: PayloadAction<ThemeMode>) {
      state.theme = action.payload;
    },
    setApiBaseUrl(state, action: PayloadAction<string>) {
      const cleaned = action.payload.trim().replace(/\/$/, '');
      if (cleaned) {
        state.apiBaseUrl = cleaned;
      }
    },
    resetApiBaseUrl(state) {
      state.apiBaseUrl = DEFAULT_API_BASE_URL;
    },
    addToast(
      state,
      action: PayloadAction<{ message: string; type?: ToastType; id?: string }>
    ) {
      const id =
        action.payload.id ||
        `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      state.toasts.push({
        id,
        message: action.payload.message,
        type: action.payload.type ?? 'info',
      });
      if (state.toasts.length > 4) {
        state.toasts = state.toasts.slice(-4);
      }
    },
    removeToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    setColdStartVisible(state, action: PayloadAction<boolean>) {
      state.coldStartVisible = action.payload;
    },
    addSearchHistory(state, action: PayloadAction<string>) {
      const term = action.payload.trim();
      if (!term) return;
      state.searchHistory = [
        term,
        ...state.searchHistory.filter(
          (item) => item.toLowerCase() !== term.toLowerCase()
        ),
      ].slice(0, 10);
    },
    removeSearchHistory(state, action: PayloadAction<string>) {
      state.searchHistory = state.searchHistory.filter(
        (item) => item !== action.payload
      );
    },
    clearSearchHistory(state) {
      state.searchHistory = [];
    },
  },
});

export const {
  toggleTheme,
  setTheme,
  setApiBaseUrl,
  resetApiBaseUrl,
  addToast,
  removeToast,
  setColdStartVisible,
  addSearchHistory,
  removeSearchHistory,
  clearSearchHistory,
} = uiSlice.actions;

export default uiSlice.reducer;
