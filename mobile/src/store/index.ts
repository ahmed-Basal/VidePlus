import AsyncStorage from '@react-native-async-storage/async-storage';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
  persistStore,
} from 'redux-persist';
import { vidpulseApi } from './api/vidpulseApi';
import authReducer from './slices/authSlice';
import notificationsReducer from './slices/notificationsSlice';
import playerReducer from './slices/playerSlice';
import uiReducer from './slices/uiSlice';

const uiPersistConfig = {
  key: 'vidpulse_ui',
  storage: AsyncStorage,
  whitelist: ['theme', 'apiBaseUrl', 'searchHistory'],
};

const rootReducer = combineReducers({
  ui: persistReducer(uiPersistConfig, uiReducer),
  auth: authReducer,
  player: playerReducer,
  notifications: notificationsReducer,
  [vidpulseApi.reducerPath]: vidpulseApi.reducer,
});

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).concat(vidpulseApi.middleware),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
