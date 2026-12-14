"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import {
  Bell,
  Building2,
  Film,
  History,
  LayoutDashboard,
  ListVideo,
  LogOut,
  Menu,
  PlaySquare,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Upload,
  User,
  X,
  CheckCheck,
} from "lucide-react";
import { apiFetch, formatRelativeDate, normalizeAppRoute } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useNotificationStore } from "@/stores/useNotificationStore";
import { useUiStore } from "@/stores/useUiStore";

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const mobileMenuOpen = useUiStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useUiStore((s) => s.setMobileMenuOpen);
  const mobileSearchOpen = useUiStore((s) => s.mobileSearchOpen);
  const setMobileSearchOpen = useUiStore((s) => s.setMobileSearchOpen);
  const addToast = useUiStore((s) => s.addToast);

  const notifications = useNotificationStore((s) => s.items);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const connected = useNotificationStore((s) => s.connected);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  const [query, setQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const isAdmin = user?.roles?.includes("Admin") ?? false;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setQuery(params.get("search") || "");
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setMobileSearchOpen(false);
    router.push(trimmed ? `/?search=${encodeURIComponent(trimmed)}` : "/");
  };

  const handleMarkRead = async (id: number, linkUrl: string | null) => {
    markRead(id);
    apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
    setNotifOpen(false);
    if (linkUrl) router.push(normalizeAppRoute(linkUrl));
  };

  const handleMarkAllRead = async () => {
    markAllRead();
    apiFetch("/api/notifications/read-all", { method: "PATCH" }).catch(() => {});
  };

  const handleLogout = async () => {
    await logout();
    setMobileMenuOpen(false);
    addToast("Signed out successfully", "info");
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 xl:hidden"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-lg tracking-tight text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white shadow-sm shadow-red-600/30">
              <PlaySquare className="w-4 h-4 fill-current" />
            </span>
            <span>
              Vid<span className="text-red-500">Pulse</span>
            </span>
          </Link>
        </div>

        {/* Desktop Search */}
        <form
          onSubmit={handleSearch}
          className="hidden md:flex flex-1 max-w-lg items-center"
        >
          <div className="relative flex w-full">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos, channels..."
              className="w-full rounded-l-full border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-red-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-r-full border border-l-0 border-zinc-800 bg-zinc-800/80 px-4 text-zinc-300 hover:bg-zinc-700 hover:text-white transition"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
            className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 md:hidden"
            aria-label="Toggle search"
          >
            <Search className="w-5 h-5" />
          </button>

          {user ? (
            <>
              <Link
                href="/studio/upload"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-zinc-900 border border-zinc-800 px-3.5 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
              >
                <Upload className="w-4 h-4 text-red-500" />
                <span>Upload</span>
              </Link>

              <Link
                href="/subscriptions"
                className="hidden lg:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
              >
                <Radio className="w-4 h-4 text-red-400" />
                <span>Subscriptions</span>
              </Link>

              <Link
                href="/history"
                className="hidden xl:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
              >
                <History className="w-4 h-4" />
                <span>History</span>
              </Link>

              <Link
                href="/playlists"
                className="hidden xl:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
              >
                <ListVideo className="w-4 h-4" />
                <span>Playlists</span>
              </Link>

              <Link
                href="/studio"
                className="hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Studio</span>
              </Link>

              <Link
                href="/workspaces"
                className="hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
              >
                <Building2 className="w-4 h-4 text-sky-400" />
                <span>Workspaces</span>
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 text-sm font-medium text-amber-300 hover:bg-amber-500/20 transition"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Admin</span>
                </Link>
              )}

              {/* SSE Notifications Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setNotifOpen(!notifOpen)}
                  className="relative rounded-full p-2 text-zinc-300 hover:bg-zinc-800 transition"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                  <span
                    className={`absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full ${
                      connected ? "bg-emerald-500" : "bg-zinc-600"
                    }`}
                    title={connected ? "Real-time SSE connected" : "Connecting..."}
                  />
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden z-50">
                    <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          Notifications
                        </span>
                        <span
                          className={`inline-block h-2 w-2 rounded-full ${
                            connected ? "bg-emerald-500" : "bg-zinc-600"
                          }`}
                        />
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-zinc-900">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-zinc-500">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => handleMarkRead(n.id, n.linkUrl)}
                            className={`w-full text-left px-4 py-3 hover:bg-zinc-900/80 transition flex gap-3 ${
                              !n.isRead ? "bg-zinc-900/40" : ""
                            }`}
                          >
                            <div
                              className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                                !n.isRead ? "bg-red-500" : "bg-transparent"
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-zinc-100 truncate">
                                {n.title}
                              </p>
                              <p className="text-xs text-zinc-400 line-clamp-2 mt-0.5">
                                {n.message}
                              </p>
                              <p className="text-[11px] text-zinc-500 mt-1">
                                {formatRelativeDate(n.createdAt)}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden md:flex items-center gap-2 pl-2 border-l border-zinc-800">
                <Link
                  href="/settings"
                  className="text-xs font-medium text-zinc-300 hover:text-white max-w-[110px] truncate transition"
                  title="Account Settings"
                >
                  {user.name}
                </Link>
                <Link
                  href="/settings"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                  title="Account Settings"
                  aria-label="Account Settings"
                >
                  <Settings className="w-4 h-4" />
                </Link>
                <button
                  onClick={handleLogout}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-full border border-zinc-700 px-4 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex rounded-full bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-500 transition"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Search Bar */}
      {mobileSearchOpen && (
        <form
          onSubmit={handleSearch}
          className="border-t border-zinc-800 px-4 py-2.5 md:hidden bg-zinc-950"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos..."
              autoFocus
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white"
            >
              Go
            </button>
          </div>
        </form>
      )}

      {/* Responsive Navigation Drawer (mobile + tablet + <1280px laptops) */}
      {mobileMenuOpen && (
        <nav className="border-t border-zinc-800 bg-zinc-950 px-4 py-3 xl:hidden flex flex-col gap-1">
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
          >
            <Film className="w-4 h-4 text-red-500" />
            Home Feed
          </Link>
          {user ? (
            <>
              <Link
                href="/subscriptions"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <Radio className="w-4 h-4 text-red-400" />
                Subscriptions
              </Link>
              <Link
                href="/history"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <History className="w-4 h-4" />
                Watch History
              </Link>
              <Link
                href="/playlists"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <ListVideo className="w-4 h-4" />
                Playlists &amp; Watch Later
              </Link>
              <Link
                href="/studio"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <LayoutDashboard className="w-4 h-4" />
                Creator Studio
              </Link>
              <Link
                href="/workspaces"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <Building2 className="w-4 h-4 text-sky-400" />
                Private Workspaces
              </Link>
              <Link
                href="/studio/upload"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <Upload className="w-4 h-4" />
                Upload Video
              </Link>
              <Link
                href="/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
              >
                <Settings className="w-4 h-4" />
                Account Settings
              </Link>
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-amber-300 hover:bg-zinc-900"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin Panel
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-zinc-900 text-left"
              >
                <LogOut className="w-4 h-4" />
                Sign out ({user.name})
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900"
            >
              <User className="w-4 h-4" />
              Sign in / Register
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
