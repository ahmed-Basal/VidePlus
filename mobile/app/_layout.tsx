import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { ColdStartBanner } from '@/components/ColdStartBanner';
import { MiniPlayerBar } from '@/components/MiniPlayerBar';
import { PlayerProvider } from '@/components/PlayerContext';
import { QueueModal } from '@/components/QueueModal';
import { SseManager } from '@/components/SseManager';
import { ToastOverlay } from '@/components/ToastOverlay';
import { persistor, store } from '@/store';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hydrateAuthSession } from '@/store/slices/authSlice';
import { useTheme } from '@/theme/useTheme';

function RootShell() {
  const dispatch = useAppDispatch();
  const theme = useTheme();
  const hydrated = useAppSelector((s) => s.auth.hydrated);

  useEffect(() => {
    if (!hydrated) {
      dispatch(hydrateAuthSession());
    }
  }, [hydrated, dispatch]);

  const content = (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <SseManager />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="watch/[id]"
          options={{ headerShown: false, presentation: 'card' }}
        />
        <Stack.Screen
          name="notifications"
          options={{ title: 'Notifications' }}
        />
        <Stack.Screen name="history" options={{ title: 'Watch History' }} />
        <Stack.Screen name="channel/[id]" options={{ title: 'Channel' }} />
        <Stack.Screen
          name="settings"
          options={{ title: 'Account & Security' }}
        />
        <Stack.Screen name="playlist/[id]" options={{ title: 'Playlist' }} />
        <Stack.Screen
          name="studio/upload"
          options={{ title: 'Upload Video' }}
        />
        <Stack.Screen
          name="studio/edit/[id]"
          options={{ title: 'Edit Video' }}
        />
        <Stack.Screen name="admin" options={{ title: 'Admin Console' }} />
        <Stack.Screen
          name="(auth)/login"
          options={{ title: 'Sign In', presentation: 'modal' }}
        />
        <Stack.Screen name="(auth)/register" options={{ title: 'Create Account' }} />
        <Stack.Screen
          name="(auth)/forgot-password"
          options={{ title: 'Forgot Password' }}
        />
        <Stack.Screen
          name="(auth)/reset-password"
          options={{ title: 'Reset Password' }}
        />
        <Stack.Screen
          name="(auth)/verify-email"
          options={{ title: 'Verify Email' }}
        />
      </Stack>
      <MiniPlayerBar />
      <QueueModal />
      <ColdStartBanner />
      <ToastOverlay />
    </View>
  );

  if (Platform.OS === 'web') {
    return (
      <View style={styles.webBackdrop}>
        <View style={[styles.webPhoneShell, { borderColor: theme.border }]}>
          {content}
        </View>
      </View>
    );
  }

  return content;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <Provider store={store}>
          <PersistGate loading={null} persistor={persistor}>
            <PlayerProvider>
              <RootShell />
            </PlayerProvider>
          </PersistGate>
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  webBackdrop: {
    flex: 1,
    backgroundColor: '#050507',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPhoneShell: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
});
