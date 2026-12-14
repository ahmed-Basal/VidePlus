"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChannelClient } from "@/components/ChannelClient";

function ChannelPageContent() {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id") || searchParams.get("handle");
  const [resolved, setResolved] = useState<string | null>(() => queryId?.trim() || null);
  const [checkedPath, setCheckedPath] = useState(() => !!queryId);

  useEffect(() => {
    if (queryId && queryId.trim()) {
      setResolved(queryId.trim());
      setCheckedPath(true);
      return;
    }

    if (typeof window !== "undefined") {
      const chMatch = window.location.pathname.match(/^\/channel\/([^/]+)/);
      const handleMatch = window.location.pathname.match(/^\/(@[^/]+)/);
      if (chMatch) {
        setResolved(decodeURIComponent(chMatch[1]));
      } else if (handleMatch) {
        setResolved(decodeURIComponent(handleMatch[1]));
      }
      setCheckedPath(true);
    }
  }, [queryId]);

  if (!checkedPath) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-zinc-500">
        Loading channel...
      </div>
    );
  }

  if (!resolved) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">Channel identifier is missing.</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  return <ChannelClient idOrHandle={resolved} />;
}

export default function ChannelPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-zinc-500">
          Loading channel...
        </div>
      }
    >
      <ChannelPageContent />
    </Suspense>
  );
}
