"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PlaySquare, Loader2 } from "lucide-react";
import { apiFetch, resolveApiUrl, setAuthSession } from "@/lib/api";
import type { AuthResponse } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

const loginSchema = z.object({
  identifier: z.string().min(1, "Email or username is required"),
  password: z.string().min(4, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_LOGIN_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN !== "false";

export default function LoginPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const addToast = useUiStore((s) => s.addToast);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [activeQuickEmail, setActiveQuickEmail] = useState<string | null>(null);
  const [slowHint, setSlowHint] = useState(false);

  useEffect(() => {
    fetch(resolveApiUrl("/health"), { cache: "no-store" }).catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const busy = isSubmitting || isLoggingIn;

  const onSubmit = async (values: LoginFormValues) => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    setSlowHint(false);
    const timer = setTimeout(() => setSlowHint(true), 2500);
    try {
      const res = await apiFetch<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setAuthSession(res);
      setUser(res.user);
      addToast(`Welcome back, ${res.user.name}!`, "success");
      const next =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const safeNext =
        next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.push(safeNext);
    } catch (err) {
      setError("root", {
        message: err instanceof Error ? err.message : "Invalid credentials",
      });
    } finally {
      clearTimeout(timer);
      setIsLoggingIn(false);
      setActiveQuickEmail(null);
      setSlowHint(false);
    }
  };

  const quickFill = (identifier: string, password: string) => {
    setValue("identifier", identifier, { shouldValidate: true });
    setValue("password", password, { shouldValidate: true });
  };

  const quickLogin = async (identifier: string, password: string) => {
    if (busy) return;
    setActiveQuickEmail(identifier);
    quickFill(identifier, password);
    await onSubmit({ identifier, password });
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white">
            <PlaySquare className="w-5 h-5 fill-current" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-white">Sign in to VidPulse</h1>
            <p className="text-xs text-zinc-400">
              Access your Creator Studio &amp; real-time notifications
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {errors.root && (
            <div className="rounded-xl border border-red-800 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200">
              {errors.root.message}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Email or Username
            </label>
            <input
              {...register("identifier")}
              placeholder="you@example.com or username"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
            {errors.identifier && (
              <p className="mt-1 text-xs text-red-400">
                {errors.identifier.message}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-300">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-red-400 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              {...register("password")}
              placeholder="••••••••"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-red-400">
                {errors.password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50 transition"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {busy ? (slowHint ? "Connecting to server..." : "Signing in...") : "Sign in"}
          </button>
        </form>

        {/* Demo quick-fill & 1-tap login (gated via NEXT_PUBLIC_ENABLE_DEMO_LOGIN) */}
        {DEMO_LOGIN_ENABLED && (
        <div className="mt-6 border-t border-zinc-800 pt-4">
          <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Demo Accounts (Auto-Fill or 1-Tap Quick Login)
          </p>
          <div className="space-y-2">
            {[
              {
                role: "Admin",
                email: "adminexample@gmail.com",
                pass: "password123",
                color: "text-amber-300",
                border: "hover:border-amber-500/50",
              },
              {
                role: "Creator",
                email: "johan@gmail.com",
                pass: "johan123",
                color: "text-red-300",
                border: "hover:border-red-500/50",
              },
              {
                role: "Moderator",
                email: "mary@gmail.com",
                pass: "Mary@123",
                color: "text-sky-300",
                border: "hover:border-sky-500/50",
              },
            ].map((acc) => (
              <div
                key={acc.email}
                className={`flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs transition ${acc.border}`}
              >
                <button
                  type="button"
                  onClick={() => quickFill(acc.email, acc.pass)}
                  className="flex-1 text-left"
                >
                  <span className={`block font-semibold ${acc.color}`}>{acc.role}</span>
                  <span className="text-[11px] text-zinc-400">
                    {acc.email} &bull; <span className="text-zinc-500">{acc.pass}</span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => quickLogin(acc.email, acc.pass)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-red-600 transition disabled:opacity-50"
                >
                  {activeQuickEmail === acc.email && <Loader2 className="w-3 h-3 animate-spin" />}
                  {activeQuickEmail === acc.email ? "Signing in..." : "Quick Login"}
                </button>
              </div>
            ))}
          </div>
        </div>
        )}

        <p className="mt-5 text-center text-xs text-zinc-400">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="text-red-400 hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
