# VidPulse Mobile Native (React Native + Expo + Redux Toolkit)

Native iOS & Android companion app for **VidPulse**, built with **Expo Router**, **Redux Toolkit + RTK Query**, **Redux Persist**, **Expo SecureStore**, **Expo Video**, and **Live SSE Notifications**.

## Features
- **Redux State Architecture**:
  - `authSlice` + `expo-secure-store` for JWT access/refresh tokens + single-flight `401` refresh rotation in `baseQuery.ts`.
  - `playerSlice` + `PlayerContext` + floating YouTube-style `MiniPlayerBar` with double-tap `±10s` seek, `0.5x–2x` speed, fullscreen, and debounced watch history sync.
  - `notificationsSlice` + `SseManager` (`react-native-sse`) with `AppState` foreground/background auto-reconnect and live toasts.
  - `uiSlice` (`redux-persist` + `AsyncStorage`) for Dark/Light theme, search history, and runtime **Backend Server Switcher** (Live Azure / Local Emulator / Custom LAN IP).
  - `vidpulseApi` (RTK Query) covering all 8 `.NET 10` backend vertical slices with optimistic updates for likes, subscriptions, and Watch Later.
- **Full Feature Parity**:
  - Home Feed (search, recent searches, categories, sort, infinite scroll)
  - Subscriptions Feed
  - Watch Screen (HLS `.m3u8`, HTTP 206 MP4, and YouTube embeds)
  - Watch History & Playlists (Watch Later + custom collections)
  - Creator Studio (Analytics, My Videos CRUD, Mobile Gallery Upload with live progress bar, Channel Profile)
  - Admin RBAC Console (Users & Roles, Categories CRUD, Brevo Test Email)

## Run on Your Phone (Expo Go)

1. Install **Expo Go** from Google Play Store (Android) or App Store (iOS).
2. From `mobile/`, start the Expo dev server:

```powershell
cd mobile
npm start
```

3. Scan the QR code with **Expo Go** (Android) or the Camera app (iOS).
4. By default, the app connects to the live Azure backend (`https://vidpulse-ahmed.azurewebsites.net`). You can switch to a local backend anytime in **Library & Settings -> Backend Server**.

## Verification

```powershell
cd mobile
npm run typecheck
npm test
npx expo config --type public
```
