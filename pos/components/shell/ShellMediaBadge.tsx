"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";

interface ShellMediaBadgeProps {
  mediaKey: string | null | undefined;
  fallbackText: string;
  alt: string;
  variant: "brand" | "avatar";
  className?: string;
  title?: string;
}

export function ShellMediaBadge({
  mediaKey,
  fallbackText,
  alt,
  variant,
  className = "",
  title,
}: ShellMediaBadgeProps): ReactElement {
  const src = mediaKey ? buildMediaViewUrl(mediaKey) : "";
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (variant === "brand") {
    return (
      <span
        title={title}
        className={`relative shrink-0 overflow-hidden flex items-center justify-center font-bold text-xs ${
          showImage
            ? "border border-border bg-card"
            : "bg-primary text-primary-foreground"
        } ${className}`}
      >
        {showImage ? (
          <Image
            src={src}
            alt={alt}
            fill
            unoptimized
            sizes="40px"
            className="object-contain p-0.5"
            onError={() => setFailedSrc(src)}
          />
        ) : (
          fallbackText
        )}
      </span>
    );
  }

  return (
    <span
      title={title}
      className={`relative shrink-0 overflow-hidden rounded-full border border-sidebar-border bg-sidebar-accent text-sidebar-foreground flex items-center justify-center text-[11px] font-semibold ${className}`}
    >
      {showImage ? (
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized
          sizes="40px"
          className="object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        fallbackText
      )}
    </span>
  );
}
