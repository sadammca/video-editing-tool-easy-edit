"use client";
/* eslint-disable react-hooks/set-state-in-effect -- thumbnail blobs are loaded
 * from the workspace when the path changes. */

import { useEffect, useState } from "react";
import { Image as ImageIcon, Music, Video } from "lucide-react";

import { usePlatform } from "@/hooks/use-platform";
import type { MediaKind } from "@/types";

const ICONS = {
  video: Video,
  image: ImageIcon,
  audio: Music,
} as const;

export function MediaThumbnail({
  path,
  kind,
  alt,
}: {
  path: string | null;
  kind: MediaKind;
  alt: string;
}) {
  const { service } = usePlatform();
  const [url, setUrl] = useState<string | null>(null);
  const Icon = ICONS[kind];

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setUrl(null);
    if (!path || !service) {
      return;
    }
    void service.files
      .readBinaryFile(path)
      .then((bytes) => {
        if (!active || bytes.byteLength === 0) {
          return;
        }
        const buffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(buffer).set(bytes);
        objectUrl = URL.createObjectURL(new Blob([buffer], { type: "image/jpeg" }));
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, service]);

  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- workspace blobs bypass the image optimizer.
    return <img src={url} alt={alt} className="h-full w-full object-cover" loading="lazy" />;
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-surface-2 text-text-muted">
      <Icon className="h-6 w-6" aria-hidden />
    </div>
  );
}
