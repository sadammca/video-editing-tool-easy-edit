"use client";
/* eslint-disable react-hooks/set-state-in-effect -- object URLs are resolved by the
 * active platform media service after mount and released on cleanup. */

import { useEffect, useMemo, useRef, useState } from "react";

import { usePlatform } from "@/hooks/use-platform";
import type { MediaReference } from "@/types";

export interface MediaPreviewState {
  urls: Record<string, string>;
  errors: Record<string, string>;
  loading: boolean;
}

function sameRecord(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/**
 * Returns `prev` when nothing changed. Callers often pass a fresh `items` array on every
 * render; without this bail-out each effect run stored a new state object, re-rendered,
 * and re-ran the effect forever ("Maximum update depth exceeded").
 */
function mergeState(
  prev: MediaPreviewState,
  next: MediaPreviewState,
): MediaPreviewState {
  return prev.loading === next.loading &&
    sameRecord(prev.urls, next.urls) &&
    sameRecord(prev.errors, next.errors)
    ? prev
    : next;
}

function itemSignature(item: MediaReference): string {
  return `${item.id}:${item.relativePath ?? item.sourcePath}:${item.sizeBytes}:${item.lastModifiedMs}:${item.importedAt}`;
}

/**
 * Resolve browser-safe preview URLs for the provided media references.
 *
 * When `neededIds` is provided, only those referenced items are materialized as
 * object URLs so large projects do not keep every full-resolution asset decoded
 * in memory at once. Cached URLs are preserved across playhead ticks and
 * revoked when no longer needed or when the underlying media reference changes.
 */
export function useMediaPreviewUrls(
  items: MediaReference[],
  neededIds?: readonly string[],
): MediaPreviewState {
  const { service } = usePlatform();
  const [state, setState] = useState<MediaPreviewState>({
    urls: {},
    errors: {},
    loading: false,
  });
  const cacheRef = useRef<Map<string, { url: string; signature: string }>>(new Map());
  const neededKey = neededIds ? [...new Set(neededIds)].sort().join("|") : null;

  const targetItems = useMemo(() => {
    if (!neededIds) {
      return items;
    }
    const set = new Set(neededIds);
    return items.filter((item) => set.has(item.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, neededKey]);

  useEffect(() => {
    const cache = cacheRef.current;
    if (!service) {
      setState((prev) => mergeState(prev, { urls: {}, errors: {}, loading: false }));
      return;
    }

    const activeSignatures = new Map(targetItems.map((item) => [item.id, itemSignature(item)]));
    for (const [id, entry] of cache.entries()) {
      if (activeSignatures.get(id) !== entry.signature) {
        service.media.releasePreviewUrl(entry.url);
        cache.delete(id);
      }
    }

    if (targetItems.length === 0) {
      setState((prev) => mergeState(prev, { urls: {}, errors: {}, loading: false }));
      return;
    }

    let cancelled = false;
    const missing = targetItems.filter((item) => !cache.has(item.id));
    if (missing.length === 0) {
      const urls: Record<string, string> = {};
      for (const item of targetItems) {
        const entry = cache.get(item.id);
        if (entry) {
          urls[item.id] = entry.url;
        }
      }
      setState((prev) => mergeState(prev, { urls, errors: {}, loading: false }));
      return;
    }

    setState((prev) => (prev.loading ? prev : { ...prev, loading: true }));

    void Promise.all(
      missing.map(async (item) => {
        try {
          const url = await service.media.createPreviewUrl(item);
          if (url) {
            return [item, url, null] as const;
          }
          return [item, null, "Preview is not available for this media."] as const;
        } catch (cause) {
          return [
            item,
            null,
            cause instanceof Error ? cause.message : "Preview failed.",
          ] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) {
        for (const [, url] of entries) {
          if (url) {
            service.media.releasePreviewUrl(url);
          }
        }
        return;
      }

      const errors: Record<string, string> = {};
      for (const [item, url, error] of entries) {
        if (url) {
          const existing = cache.get(item.id);
          if (existing && existing.url !== url) {
            service.media.releasePreviewUrl(existing.url);
          }
          cache.set(item.id, { url, signature: itemSignature(item) });
        }
        if (error) {
          errors[item.id] = error;
        }
      }

      const urls: Record<string, string> = {};
      for (const item of targetItems) {
        const entry = cache.get(item.id);
        if (entry) {
          urls[item.id] = entry.url;
        }
      }
      setState((prev) => mergeState(prev, { urls, errors, loading: false }));
    });

    return () => {
      cancelled = true;
    };
  }, [service, targetItems]);

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      if (service) {
        for (const entry of cache.values()) {
          service.media.releasePreviewUrl(entry.url);
        }
      }
      cache.clear();
    };
  }, [service]);

  return state;
}
