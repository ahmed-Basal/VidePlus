"use client";

import React from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import type { VideoCardDto } from "@/lib/types";
import { formatRelativeDate, formatViews, resolveApiUrl } from "@/lib/api";

export const VideoCard = React.memo(function VideoCard({
  video,
}: {
  video: VideoCardDto;
}) {
  const channelHref = `/channel?id=${video.channelId}`;

  return (
    <div className="group flex flex-col gap-2.5 rounded-xl transition">
      <Link
        href={`/watch?id=${video.id}`}
        className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900 border border-zinc-800/70 block"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={
            video.thumbnailUrl
              ? resolveApiUrl(video.thumbnailUrl)
              : "/placeholder-thumb.svg"
          }
          alt={video.title}
          loading="lazy"
          onError={(e) => {
            if (!e.currentTarget.src.endsWith("/placeholder-thumb.svg")) {
              e.currentTarget.src = "/placeholder-thumb.svg";
            }
          }}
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
      </Link>

      <div className="flex gap-3 px-0.5">
        <Link
          href={channelHref}
          aria-label={`Visit ${video.channelName}`}
          className="shrink-0"
        >
          {video.channelAvatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolveApiUrl(video.channelAvatarUrl)}
              alt={video.channelName}
              className="h-9 w-9 rounded-full object-cover border border-zinc-800 bg-zinc-900"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-xs font-bold text-white uppercase">
              {video.channelName.slice(0, 2)}
            </div>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/watch?id=${video.id}`}>
            <h3 className="text-sm font-semibold text-zinc-100 line-clamp-2 group-hover:text-red-400 transition leading-snug">
              {video.title}
            </h3>
          </Link>
          <Link
            href={channelHref}
            className="mt-1 block text-xs text-zinc-400 hover:text-white truncate transition"
          >
            {video.channelName}
          </Link>
          <p className="text-xs text-zinc-500">
            {formatViews(video.views)} views • {formatRelativeDate(video.createdAt)}
          </p>
        </div>
      </div>
    </div>
  );
});
