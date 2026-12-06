"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const userId = Number(searchParams.get("userId"));
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address...");

  useEffect(() => {
    if (!userId || !token) {
      setStatus("error");
      setMessage("Invalid or incomplete verification link.");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch<{ verified: boolean; message: string }>(
          "/api/auth/verify-email",
          {
            method: "POST",
            body: JSON.stringify({ userId, token }),
          }
        );
        if (!cancelled) {
          setStatus("success");
          setMessage(res.message || "Email verified successfully!");
          await fetchMe().catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setMessage(
            err instanceof Error ? err.message : "Verification failed or link expired."
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, token, fetchMe]);

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-16">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-center shadow-2xl">
        {status === "loading" && (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-red-500" />
            <h1 className="mt-4 text-lg font-bold text-white">Verifying Email</h1>
            <p className="mt-2 text-sm text-zinc-400">{message}</p>
          </>
        )}

        {status === "success" && (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <h1 className="mt-4 text-lg font-bold text-white">Email Verified</h1>
            <p className="mt-2 text-sm text-zinc-300">{message}</p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition"
            >
              Continue to VidPulse
            </Link>
          </>
        )}

        {status === "error" && (
          <>
            <XCircle className="mx-auto h-10 w-10 text-red-400" />
            <h1 className="mt-4 text-lg font-bold text-white">Verification Failed</h1>
            <p className="mt-2 text-sm text-zinc-400">{message}</p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-xl border border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
            >
              Back to Home
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-zinc-500">
          Loading...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
