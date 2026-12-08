import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import RNEventSource from 'react-native-sse';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { vidpulseApi } from '@/store/api/vidpulseApi';
import {
  clearNotifications,
  notificationReceived,
  setSseConnected,
  setSseError,
} from '@/store/slices/notificationsSlice';
import { addToast } from '@/store/slices/uiSlice';
import type { NotificationDto } from '@/types/api';

type CustomSseEvents = 'connected' | 'notification';

export function SseManager() {
  const dispatch = useAppDispatch();
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);

  const esRef = useRef<{ close: () => void; removeAllEventListeners?: () => void } | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoffRef = useRef(2000);
  const appStateRef = useRef<AppStateStatus>((AppState.currentState as AppStateStatus) || 'active');

  useEffect(() => {
    let cancelled = false;

    const cleanupStream = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (esRef.current) {
        try {
          esRef.current.removeAllEventListeners?.();
          esRef.current.close();
        } catch {
          // Ignore close errors
        }
        esRef.current = null;
      }
      dispatch(setSseConnected(false));
    };

    if (!accessToken) {
      cleanupStream();
      dispatch(clearNotifications());
      return;
    }

    const connect = async () => {
      if (cancelled || appStateRef.current !== 'active') return;
      cleanupStream();

      const base = apiBaseUrl.replace(/\/$/, '');
      try {
        dispatch(vidpulseApi.endpoints.getNotifications.initiate(undefined, { forceRefetch: true }));

        const ticketRes = await fetch(`${base}/api/notifications/ticket`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!ticketRes.ok) {
          throw new Error(`Ticket failed (${ticketRes.status})`);
        }
        const { ticket } = (await ticketRes.json()) as { ticket: string };
        if (cancelled || !ticket) return;

        const streamUrl = `${base}/api/notifications/stream?ticket=${encodeURIComponent(ticket)}`;

        const handleNotification = (rawData: string | null | undefined) => {
          if (cancelled || !rawData) return;
          try {
            const payload = JSON.parse(rawData) as NotificationDto;
            dispatch(notificationReceived(payload));
            dispatch(
              addToast({
                message: payload.title
                  ? `${payload.title}: ${payload.message}`
                  : payload.message,
                type: 'info',
              })
            );
            dispatch(vidpulseApi.util.invalidateTags(['Notifications']));
          } catch {
            // Ignore malformed JSON
          }
        };

        const handleError = () => {
          if (cancelled) return;
          cleanupStream();
          const delay = backoffRef.current;
          backoffRef.current = Math.min(backoffRef.current * 2, 30_000);
          reconnectTimerRef.current = setTimeout(connect, delay);
        };

        if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.EventSource !== 'undefined') {
          const webEs = new window.EventSource(streamUrl);
          esRef.current = webEs;
          webEs.addEventListener('connected', () => {
            if (cancelled) return;
            backoffRef.current = 2000;
            dispatch(setSseConnected(true));
          });
          webEs.addEventListener('notification', (evt) => {
            handleNotification((evt as MessageEvent).data);
          });
          webEs.onerror = handleError;
        } else {
          const es = new RNEventSource<CustomSseEvents>(streamUrl, {
            pollingInterval: 0,
          });
          esRef.current = es;
          es.addEventListener('connected', () => {
            if (cancelled) return;
            backoffRef.current = 2000;
            dispatch(setSseConnected(true));
          });
          es.addEventListener('notification', (event) => {
            handleNotification(event.data);
          });
          es.addEventListener('error', handleError);
        }
      } catch (err) {
        if (cancelled) return;
        dispatch(
          setSseError(err instanceof Error ? err.message : 'SSE connection error')
        );
        const delay = backoffRef.current;
        backoffRef.current = Math.min(backoffRef.current * 2, 30_000);
        reconnectTimerRef.current = setTimeout(connect, delay);
      }
    };

    connect();

    const sub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      if (nextState === 'active') {
        backoffRef.current = 2000;
        connect();
      } else {
        cleanupStream();
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
      cleanupStream();
    };
  }, [accessToken, apiBaseUrl, dispatch]);

  return null;
}
