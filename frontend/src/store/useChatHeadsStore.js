import { create } from "zustand";

// Messenger-style chat heads: a new message from someone shows a floating bubble; tapping
// it opens a small chat window that can be minimized back to the bubble or closed.
// `enabled` is a per-browser preference (off = only the unread dot in the sidebar/navbar);
// the open bubbles survive reloads in this tab only.
const ENABLED_KEY = "lofitalk-chat-bubbles";
const HEADS_KEY = "lofitalk-chat-heads";
export const MAX_CHAT_HEADS = 4;

const readEnabled = () => {
  try {
    return localStorage.getItem(ENABLED_KEY) !== "0";
  } catch {
    return true;
  }
};

const readHeads = () => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(HEADS_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((head) => typeof head?.partnerId === "string").slice(0, MAX_CHAT_HEADS)
      : [];
  } catch {
    return [];
  }
};

const saveHeads = (heads) => {
  try {
    sessionStorage.setItem(HEADS_KEY, JSON.stringify(heads));
  } catch {
    // storage unavailable: bubbles just won't survive a reload
  }
};

export const useChatHeadsStore = create((set, get) => ({
  enabled: readEnabled(),
  heads: readHeads(), // [{ partnerId, threadId, partner, unread, preview, at }], newest first
  openId: null, // partnerId whose mini chat window is open

  setEnabled: (enabled) => {
    try {
      localStorage.setItem(ENABLED_KEY, enabled ? "1" : "0");
    } catch {
      // ignore
    }
    if (!enabled) saveHeads([]);
    set(enabled ? { enabled } : { enabled, heads: [], openId: null });
  },

  /** Adds a bubble or moves it to the front with the latest preview. */
  upsertHead: (head) => {
    const others = get().heads.filter((entry) => entry.partnerId !== head.partnerId);
    const previous = get().heads.find((entry) => entry.partnerId === head.partnerId);
    const heads = [{ ...previous, ...head }, ...others].slice(0, MAX_CHAT_HEADS);
    saveHeads(heads);
    const openId = heads.some((entry) => entry.partnerId === get().openId) ? get().openId : null;
    set({ heads, openId });
  },

  /** Updates fields of an existing bubble without reordering (e.g. unread back to 0). */
  patchHead: (partnerId, patch) => {
    const heads = get().heads.map((entry) =>
      entry.partnerId === partnerId ? { ...entry, ...patch } : entry
    );
    saveHeads(heads);
    set({ heads });
  },

  open: (partnerId) => set({ openId: partnerId }),
  minimize: () => set({ openId: null }),

  close: (partnerId) => {
    const heads = get().heads.filter((entry) => entry.partnerId !== partnerId);
    saveHeads(heads);
    set({ heads, openId: get().openId === partnerId ? null : get().openId });
  },

  closeAll: () => {
    saveHeads([]);
    set({ heads: [], openId: null });
  },
}));
