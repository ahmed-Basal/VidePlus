"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { WorkspaceClient } from "@/components/WorkspaceClient";

function WorkspacePageContent() {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");
  const [resolvedId, setResolvedId] = useState<number | null>(() => {
    const n = Number(queryId);
    return Number.isInteger(n) && n > 0 ? n : null;
  });
  const [checked, setChecked] = useState(() => !!queryId);

  useEffect(() => {
    const n = Number(queryId);
    if (Number.isInteger(n) && n > 0) {
      setResolvedId(n);
      setChecked(true);
      return;
    }

    if (typeof window !== "undefined") {
      const m = window.location.pathname.match(/^\/workspace\/(\d+)/);
      if (m) {
        setResolvedId(Number(m[1]));
      }
      setChecked(true);
    }
  }, [queryId]);

  if (!checked) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-zinc-500">
        Loading workspace...
      </div>
    );
  }

  if (!resolvedId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">Workspace ID is missing.</p>
        <Link
          href="/workspaces"
          className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500"
        >
          Go to Workspaces
        </Link>
      </div>
    );
  }

  return <WorkspaceClient workspaceId={resolvedId} />;
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-zinc-500">
          Loading workspace...
        </div>
      }
    >
      <WorkspacePageContent />
    </Suspense>
  );
}
