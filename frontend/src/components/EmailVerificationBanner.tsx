"use client";

import { useState } from "react";
import { MailWarning, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

export function EmailVerificationBanner() {
  const user = useAuthStore((s) => s.user);
  const addToast = useUiStore((s) => s.addToast);
  const [sending, setSending] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (!user || user.emailConfirmed !== false || dismissed) return null;

  const handleResend = async () => {
    setSending(true);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/resend-verification", {
        method: "POST",
      });
      addToast(res.message || "Verification email sent!", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Failed to resend verification email",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="border-b border-amber-500/30 bg-amber-950/40 px-4 py-2 text-xs text-amber-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MailWarning className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Please verify your email address (<strong>{user.email}</strong>) to complete your account setup.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={sending}
            onClick={handleResend}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50 transition"
          >
            {sending && <Loader2 className="h-3 w-3 animate-spin" />}
            Resend verification email
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="rounded px-1.5 py-1 text-amber-300/70 hover:text-amber-100"
            aria-label="Dismiss verification notice"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
