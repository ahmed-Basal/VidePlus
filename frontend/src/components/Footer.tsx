"use client";

import Link from "next/link";
import { useAuthStore } from "@/stores/useAuthStore";

export function Footer() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.roles?.includes("Admin") ?? false;

  return (
    <footer className="mt-auto border-t border-zinc-900 bg-zinc-950 py-6 text-xs text-zinc-500">
      <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 px-4">
        <p>© {new Date().getFullYear()} VidPulse — Vertical Slice .NET 10 + Next.js</p>
        <div className="flex items-center gap-4">
          <Link href="/" className="hover:text-zinc-300">
            Explore
          </Link>
          {user && (
            <Link href="/studio" className="hover:text-zinc-300">
              Creator Studio
            </Link>
          )}
          {isAdmin && (
            <Link href="/admin" className="text-amber-400 hover:text-amber-300">
              Admin
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
