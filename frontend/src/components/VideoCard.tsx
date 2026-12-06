"use client";

import React from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import type { VideoCardDto } from "@/lib/types";
import { formatRelativeDate, formatViews } from "@/lib/api";

export const VideoCard = React.memo(function VideoCard({
  video,
}: {
  video: VideoCardDto;
}) {
  return (
    <Link
      href={`/watch?id=${video.id}`}
      className="group flex flex-col gap-2.5 rounded-xl transition"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900 border border-zinc-800/70">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={video.thumbnailUrl || "/placeholder-thumb.png"}
          alt={video.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600/90 text-white shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </div>
        <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-zinc-200">
          {video.categoryName}
        </span>
      </div>

      <div className="flex gap-3 px-0.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-xs font-bold text-white uppercase">
          {video.channelName.slice(0, 2)}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-zinc-100 line-clamp-2 group-hover:text-red-400 transition leading-snug">
            {video.title}
          </h3>
          <p className="mt-1 text-xs text-zinc-400 truncate">
            {video.channelName}
          </p>
          <p className="text-xs text-zinc-500">
            {formatViews(video.views)} views • {formatRelativeDate(video.createdAt)}
          </p>
        </div>
      </div>
    </Link>
  );
});
