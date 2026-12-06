"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { NotificationDto, NotificationsResponse } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useNotificationStore } from "@/stores/useNotificationStore";
import { useUiStore } from "@/stores/useUiStore";

const PUBLIC_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  const fetchMe = useAuthStore((s) => s.fetchMe);
  const user = useAuthStore((s) => s.user);
  const setInitial = useNotificationStore((s) => s.setInitial);
  const pushLive = useNotificationStore((s) => s.pushLive);
  const setConnected = useNotificationStore((s) => s.setConnected);
  const resetNotifications = useNotificationStore((s) => s.reset);
  const addToast = useUiStore((s) => s.addToast);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    if (!user) {
      resetNotifications();
      return;
    }

    let cancelled = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const loadInitialAndConnect = async () => {
      try {
        const list = await apiFetch<NotificationsResponse>("/api/notifications");
        if (!cancelled) {
          setInitial(list.items, list.unreadCount);
        }
      } catch {
        // ignore initial fetch error
      }

      const connectSse = async () => {
        if (cancelled) return;
        try {
          const { ticket } = await apiFetch<{ ticket: string }>(
            "/api/notifications/ticket",
            { method: "POST" }
          );
          if (cancelled) return;

          es = new EventSource(
            `${PUBLIC_API_URL}/api/notifications/stream?ticket=${encodeURIComponent(ticket)}`
          );

          es.addEventListener("connected", () => {
            if (!cancelled) setConnected(true);
          });

          es.addEventListener("notification", (evt) => {
            try {
              const notif = JSON.parse((evt as MessageEvent).data) as NotificationDto;
              pushLive(notif);
              addToast(`${notif.title}: ${notif.message}`, "info");
            } catch {
              // ignore parse errors
            }
          });

          es.onerror = () => {
            if (cancelled) return;
            setConnected(false);
            es?.close();
            es = null;
            reconnectTimer = setTimeout(connectSse, 4000);
          };
        } catch {
          if (!cancelled) {
            setConnected(false);
            reconnectTimer = setTimeout(connectSse, 5000);
          }
        }
      };

      connectSse();
    };

    loadInitialAndConnect();

    return () => {
      cancelled = true;
      setConnected(false);
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [user?.id, setInitial, pushLive, setConnected, resetNotifications, addToast]);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
