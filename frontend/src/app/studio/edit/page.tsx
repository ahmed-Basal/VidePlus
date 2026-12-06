"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { VideoForm } from "@/components/VideoForm";

function EditVideoContent() {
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
      const match = window.location.pathname.match(/\/studio\/edit\/(\d+)/);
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
          href="/studio"
          className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500"
        >
          Back to Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Edit Video</h1>
      <VideoForm editVideoId={resolvedId} />
    </div>
  );
}

export default function EditVideoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-zinc-500">
          Loading editor...
        </div>
      }
    >
      <EditVideoContent />
    </Suspense>
  );
}
