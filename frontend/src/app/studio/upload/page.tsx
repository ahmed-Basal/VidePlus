"use client";

import Link from "next/link";
import { Upload } from "lucide-react";
import { VideoForm } from "@/components/VideoForm";
import { useAuthStore } from "@/stores/useAuthStore";

export default function UploadVideoPage() {
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading uploader...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Upload className="mx-auto mb-3 h-10 w-10 text-red-500" />
        <h1 className="text-xl font-bold text-white">Upload Video</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Please sign in to upload and publish videos to your channel.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-full bg-red-600 px-6 py-2 text-sm font-semibold text-white hover:bg-red-500"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Upload Video</h1>
      <VideoForm />
    </div>
  );
}
