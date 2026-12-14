# VidPulse Mobile Native (React Native + Expo + Redux Toolkit)

Native iOS & Android companion app for **VidPulse**, built with **Expo Router**, **Redux Toolkit + RTK Query**, **Redux Persist**, **Expo SecureStore**, **Expo Video**, and **Live SSE Notifications**.

## Features
- **Redux State Architecture**:
  - `authSlice` + `expo-secure-store` for JWT access/refresh tokens + single-flight `401` refresh rotation in `baseQuery.ts`.
  - `playerSlice` + `PlayerContext` + floating YouTube-style `MiniPlayerBar` with `±10s` seek buttons, `0.5x–2x` speed, fullscreen, HLS status polling, and debounced watch history sync.
  - `notificationsSlice` + `SseManager` (`react-native-sse`) with `AppState` foreground/background auto-reconnect and live toasts.
  - `uiSlice` (`redux-persist` + `AsyncStorage`) for Dark/Light theme, search history, and runtime **Backend Server Switcher** (Live Azure / Local Emulator / Custom LAN IP).
  - `vidpulseApi` (RTK Query) covering all 8 `.NET 10` backend vertical slices with optimistic updates for likes, subscriptions, and Watch Later.
- **MobX Reactive Queue (`src/mobx/watchQueueStore.ts`)**:
  - `WatchQueueStore` (`makeAutoObservable`, `computed` selectors `count`, `hasNext`, `hasPrevious`, `currentItem`, `nextItem`) paired with `observer()` UI (`QueueHeaderButton`, `QueueModal`, and `+ Queue` controls on `VideoCard` & Watch Screen).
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

## Live Demo & Android APK Deployment ($0/mo)

- **Live Interactive Mobile App (Browser)**: https://ahmed-basal.github.io/VidePlus/ (deployed automatically via `.github/workflows/deploy-mobile-web.yml` to GitHub Pages)
- **Free Automated GitHub Release APK**: Every `mobile-v*` tag push (or manual trigger of `.github/workflows/build-android-apk.yml`) builds a signed standalone `VidPulse-Android.apk` on GitHub Actions and publishes it to GitHub Releases:
  `https://github.com/ahmed-Basal/VidePlus/releases/latest/download/VidPulse-Android.apk`
- **Optional Expo EAS Preview APK**: `npx eas-cli build -p android --profile preview` (configured in `eas.json`).

## Verification

```powershell
cd mobile
npm run typecheck
npm test
npx expo config --type public
```
