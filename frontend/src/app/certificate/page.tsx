"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, Printer } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { CourseCertificateDto } from "@/lib/types";

function CertificateContent() {
  const searchParams = useSearchParams();
  const queryCode = searchParams.get("code");
  const [code, setCode] = useState<string>(() => queryCode?.trim() || "");

  useEffect(() => {
    if (queryCode?.trim()) {
      setCode(queryCode.trim());
      return;
    }
    if (typeof window !== "undefined") {
      const m = window.location.pathname.match(/^\/certificate\/([^/]+)/);
      if (m) setCode(decodeURIComponent(m[1]));
    }
  }, [queryCode]);

  const { data: cert, isLoading, isError } = useQuery({
    queryKey: ["certificate", code],
    queryFn: () => apiFetch<CourseCertificateDto>(`/api/certificates/${encodeURIComponent(code)}`),
    enabled: !!code,
  });

  if (!code) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">Certificate verification code is missing.</p>
        <Link href="/workspaces" className="mt-4 inline-block text-sm text-sky-400 hover:underline">
          Go to Workspaces
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-zinc-400">
        Verifying certificate...
      </div>
    );
  }

  if (isError || !cert) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-sm text-red-400">Certificate not found or invalid verification code.</p>
        <Link href="/" className="mt-4 inline-block text-sm text-sky-400 hover:underline">
          Back to Home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 p-8 sm:p-12 shadow-2xl text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
          <Award className="h-9 w-9" />
        </div>
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Verified Certificate of Completion
        </div>

        <p className="mt-6 text-xs uppercase tracking-widest text-zinc-400">
          Presented to
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white">{cert.learnerName}</h1>

        <p className="mt-5 text-sm text-zinc-400">
          for successfully completing all lessons in
        </p>
        <h2 className="mt-1 text-xl font-semibold text-sky-400">{cert.courseName}</h2>
        <p className="mt-1 text-xs text-zinc-400">Issued by {cert.workspaceName}</p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-6 border-t border-zinc-800 pt-6 text-xs text-zinc-400">
          <div>
            <span className="block text-zinc-500">Issued On</span>
            <span className="font-medium text-zinc-200">
              {new Date(cert.issuedAtUtc).toLocaleDateString()}
            </span>
          </div>
          <div>
            <span className="block text-zinc-500">Verification Code</span>
            <code className="font-mono text-emerald-300">{cert.certificateCode}</code>
          </div>
        </div>

        <div className="mt-8 flex justify-center gap-3 print:hidden">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            <Printer className="h-4 w-4" /> Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CertificatePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-zinc-400">
          Loading certificate...
        </div>
      }
    >
      <CertificateContent />
    </Suspense>
  );
}
