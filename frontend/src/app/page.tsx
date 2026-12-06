import { Suspense } from "react";
import { HomeFeedClient } from "@/components/HomeFeedClient";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-zinc-500">
          Loading feed...
        </div>
      }
    >
      <HomeFeedClient />
    </Suspense>
  );
}
