"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { WatchClient } from "@/components/WatchClient";

function WatchPageContent() {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");
  const [resolvedId, setResolvedId] = useState<number | null>(() => {
    const n = Number(queryId);
    return Number.isInteger(n) && n > 0 ? n : null;
  });

  useEffect(() => {
    const n = Number(queryId);
    if (Number.isInteger(n) && n > 0) {
      setResolvedId(n);
      return;
    }

    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(/\/watch\/(\d+)/);
      if (match) {
        setResolvedId(Number(match[1]));
      }
    }
  }, [queryId]);

  if (!resolvedId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">Video ID is missing.</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  return <WatchClient videoId={resolvedId} />;
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-zinc-500">
          Loading video player...
        </div>
      }
    >
      <WatchPageContent />
    </Suspense>
  );
}
