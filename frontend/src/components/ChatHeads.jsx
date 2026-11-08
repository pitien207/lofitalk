import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import { XIcon } from "lucide-react";

import useAuthUser from "../hooks/useAuthUser";
import useChatSocket from "../hooks/useChatSocket";
import useNotificationSound from "../hooks/useNotificationSound";
import { useChatHeadsStore } from "../store/useChatHeadsStore";
import { useTranslation } from "../languages/useTranslation";
import MiniChatWindow, { ChatAvatar } from "./MiniChatWindow";
import "../chatHeads.css";

const PEEK_MS = 4500;

/**
 * Messenger-style chat bubbles. A new message from someone (socket `chat:thread:update`
 * with unread messages from the partner) adds a bubble at the bottom right, unless the
 * full chat with that person is already open. Clicking a bubble opens a mini chat window;
 * it can be minimized back to the bubble, or the bubble closed.
 */
const ChatHeads = () => {
  const { authUser } = useAuthUser();
  const myId = authUser?._id;
  const socket = useChatSocket(Boolean(authUser));
  const location = useLocation();
  const { t } = useTranslation();
  const playSound = useNotificationSound();

  const enabled = useChatHeadsStore((state) => state.enabled);
  const heads = useChatHeadsStore((state) => state.heads);
  const openId = useChatHeadsStore((state) => state.openId);
  const { open, minimize, close, closeAll } = useChatHeadsStore.getState();

  const [peekId, setPeekId] = useState(null);
  const peekTimer = useRef(null);

  const viewingPartnerId = location.pathname.match(/^\/chat\/([^/?#]+)/)?.[1] || null;
  const viewingRef = useRef(viewingPartnerId);
  viewingRef.current = viewingPartnerId;

  // Bubbles kept in this tab belong to whoever was signed in: drop another account's.
  useEffect(() => {
    if (myId && heads.some((head) => head.ownerId !== myId)) closeAll();
  }, [myId, heads, closeAll]);

  // The full chat page with that person is open: the bubble is redundant.
  useEffect(() => {
    if (viewingPartnerId && heads.some((head) => head.partnerId === viewingPartnerId)) {
      close(viewingPartnerId);
    }
  }, [viewingPartnerId, heads, close]);

  useEffect(() => () => clearTimeout(peekTimer.current), []);

  useEffect(() => {
    if (!socket || !myId) return undefined;

    const handleThreadUpdate = (summary) => {
      const partnerId = summary?.partnerId;
      if (!partnerId) return;
      const store = useChatHeadsStore.getState();
      const existing = store.heads.find((head) => head.partnerId === partnerId);
      const unread = summary.unreadCount || 0;

      if (existing) {
        store.patchHead(partnerId, {
          unread,
          threadId: summary.id || existing.threadId,
          partner: summary.partner || existing.partner,
        });
      }

      const fromPartner = summary.lastSender === partnerId;
      if (!store.enabled || !fromPartner || unread === 0) return;
      if (viewingRef.current === partnerId) return;
      if (existing && unread <= (existing.unread || 0)) return; // nothing new

      store.upsertHead({
        partnerId,
        ownerId: myId,
        threadId: summary.id,
        partner: summary.partner,
        unread,
        preview: summary.lastMessage || "",
        at: summary.lastMessageAt,
      });

      if (store.openId !== partnerId) {
        playSound();
        setPeekId(partnerId);
        clearTimeout(peekTimer.current);
        peekTimer.current = setTimeout(() => setPeekId(null), PEEK_MS);
      }
    };

    socket.on("chat:thread:update", handleThreadUpdate);
    return () => socket.off("chat:thread:update", handleThreadUpdate);
  }, [socket, myId, playSound]);

  if (!enabled || !heads.length) return null;

  const openHead = heads.find((head) => head.partnerId === openId) || null;

  return createPortal(
    <div className={`chat-heads ${openHead ? "has-window" : ""}`}>
      {openHead && (
        <MiniChatWindow
          key={openHead.partnerId}
          head={openHead}
          onMinimize={minimize}
          onClose={() => close(openHead.partnerId)}
          onExpand={() => close(openHead.partnerId)}
        />
      )}

      <ul className="chat-heads__stack" aria-label={t("chatHeads.label")}>
        {heads.length > 1 && (
          <li className="chat-heads__close-all">
            <button
              type="button"
              className="btn btn-xs btn-circle border-base-300 bg-base-100 shadow"
              onClick={closeAll}
              aria-label={t("chatHeads.closeAll")}
              title={t("chatHeads.closeAll")}
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        )}
        {[...heads].reverse().map((head) => {
          const name = head.partner?.fullName || "";
          const isOpen = head.partnerId === openId;
          const showPeek = peekId === head.partnerId && !isOpen && head.preview;
          return (
            <li key={head.partnerId} className={`chat-head ${showPeek ? "is-peeking" : ""}`}>
              <button
                type="button"
                className={`chat-head__button ${isOpen ? "is-open" : ""}`}
                onClick={() => {
                  setPeekId(null);
                  if (isOpen) minimize();
                  else open(head.partnerId);
                }}
                aria-label={
                  head.unread
                    ? t("chatHeads.openWithUnread", { name, count: head.unread })
                    : t("chatHeads.open", { name })
                }
                aria-expanded={isOpen}
              >
                <ChatAvatar person={head.partner} className="size-full" />
                {head.unread > 0 && !isOpen && (
                  <span className="chat-head__badge" aria-hidden="true">
                    {head.unread > 9 ? "9+" : head.unread}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="chat-head__dismiss"
                onClick={() => close(head.partnerId)}
                aria-label={t("chatHeads.dismiss", { name })}
                title={t("chatHeads.dismiss", { name })}
              >
                <XIcon className="size-3" aria-hidden="true" />
              </button>

              {/* Name + latest message: on hover, and for a few seconds when it arrives. */}
              <button
                type="button"
                className="chat-head__peek"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => {
                  setPeekId(null);
                  open(head.partnerId);
                }}
              >
                <span className="block truncate text-xs font-semibold">{name}</span>
                {head.preview && (
                  <span className="line-clamp-2 text-sm text-base-content/80">{head.preview}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>,
    document.body
  );
};

export default ChatHeads;
