import { storage } from "wxt/utils/storage";
import type { ContentType } from "@/types";

// Per-tab background state. Session-scoped so it survives MV3 worker eviction
// but never outlives the browser session that owns those tab ids.
// Background-only: content scripts cannot see storage.session, and defineItem
// reads its key on import, so never import this module from one.
export const tabContentTypes = storage.defineItem<Record<number, ContentType>>(
  "session:tabContentTypes",
  { fallback: {} },
);

export const tabNextChapter = storage.defineItem<Record<number, string>>("session:tabNextChapter", {
  fallback: {},
});

export const tabAutoStartPending = storage.defineItem<number[]>("session:tabAutoStartPending", {
  fallback: [],
});
