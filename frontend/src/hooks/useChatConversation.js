import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

import useAuthUser from "./useAuthUser";
import useChatSocket from "./useChatSocket";
import { getChatMessages, getChatThreadWithUser, markChatThreadRead, sendChatMessage } from "../lib/api";

export const CHAT_PAGE_SIZE = 20;

const byCreatedAt = (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();

/**
 * One conversation with `targetUserId`: loads the thread, joins its socket room, keeps the
 * message list in sync (new messages, read receipts), sends messages and pages older ones.
 * Shared by the full chat page and the floating mini chat.
 *
 * `active`: the conversation is on screen, so incoming messages are marked read. A
 * minimized mini chat passes false and keeps its unread count.
 * `listRef`: the scrolling message list, used to keep the position when older messages load.
 */
const useChatConversation = (targetUserId, { active = true, listRef } = {}) => {
  const { authUser } = useAuthUser();
  const socket = useChatSocket(Boolean(authUser));
  const queryClient = useQueryClient();
  const myId = authUser?._id;

  const [messages, setMessages] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const activeRef = useRef(active);
  activeRef.current = active;

  const threadQuery = useQuery({
    queryKey: ["chatThread", targetUserId],
    queryFn: () => getChatThreadWithUser(targetUserId),
    enabled: Boolean(authUser && targetUserId),
  });
  const threadData = threadQuery.data;
  const threadId = threadData?.thread?.id;
  const partner = threadData?.partner || threadData?.thread?.partner || null;

  useEffect(() => {
    if (threadData?.messages) {
      setMessages(threadData.messages);
      setHasMore(threadData.messages.length >= CHAT_PAGE_SIZE);
    }
  }, [threadData]);

  useEffect(() => {
    setHasMore(true);
    setLoadingMore(false);
  }, [threadId]);

  const markRead = useCallback(() => {
    if (!threadId) return;
    if (socket) socket.emit("chat:mark-read", { threadId });
    else markChatThreadRead(threadId).catch(() => undefined);
  }, [socket, threadId]);

  // Join the thread room (again after every reconnect: rooms are per connection).
  useEffect(() => {
    if (!threadId || !socket) return undefined;
    const joinThread = () => {
      socket.emit("chat:join", { threadId });
      if (activeRef.current) socket.emit("chat:mark-read", { threadId });
    };
    joinThread();
    socket.on("connect", joinThread);
    return () => socket.off("connect", joinThread);
  }, [socket, threadId]);

  // Becoming visible again (mini chat restored) reads what arrived meanwhile.
  useEffect(() => {
    if (active) markRead();
  }, [active, markRead]);

  const upsertMessage = useCallback((incoming) => {
    if (!incoming?.id && !incoming?.tempId) return;
    setMessages((prev) => {
      const next = [...prev];
      const findIndexById = (id) =>
        next.findIndex((entry) => entry.id === id || (id && entry.tempId === id));

      let index = findIndexById(incoming.id);
      if (index === -1 && incoming.tempId) index = findIndexById(incoming.tempId);

      if (index !== -1) next[index] = { ...next[index], ...incoming };
      else next.push(incoming);
      return next.sort(byCreatedAt);
    });
  }, []);

  useEffect(() => {
    if (!socket || !threadId) return undefined;

    const handleNewMessage = (payload = {}) => {
      const incomingThreadId =
        payload.thread?.id || payload.message?.conversationId || payload.threadId;
      if (incomingThreadId && incomingThreadId !== threadId) return;
      if (!payload.message) return;

      upsertMessage({ ...payload.message, tempId: payload.tempId || null });
      if (activeRef.current) socket.emit("chat:mark-read", { threadId });
    };

    // The partner opened the thread: every message I sent is now read by them.
    const handleRead = ({ threadId: readThreadId, userId } = {}) => {
      if (readThreadId !== threadId || !userId || userId === myId) return;
      setMessages((prev) =>
        prev.map((msg) =>
          msg.senderId === myId && !(msg.readBy || []).includes(userId)
            ? { ...msg, readBy: [...(msg.readBy || []), userId] }
            : msg
        )
      );
    };

    const handleThreadUpdate = (thread) => {
      if (thread?.id === threadId) {
        queryClient.invalidateQueries({ queryKey: ["chatThreads"] });
      }
    };

    socket.on("chat:message:new", handleNewMessage);
    socket.on("chat:thread:update", handleThreadUpdate);
    socket.on("chat:read", handleRead);
    return () => {
      socket.off("chat:message:new", handleNewMessage);
      socket.off("chat:thread:update", handleThreadUpdate);
      socket.off("chat:read", handleRead);
    };
  }, [socket, threadId, upsertMessage, queryClient, myId]);

  /** Optimistic send over the socket (REST fallback). Returns false when nothing was sent. */
  const sendMessage = useCallback(
    async (rawText) => {
      const text = rawText.trim();
      if (!text || !myId) return false;
      if (!threadId && !targetUserId) {
        toast.error("Missing chat destination");
        return false;
      }

      const tempId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}`;

      upsertMessage({
        id: tempId,
        tempId,
        senderId: myId,
        recipientId: targetUserId,
        text,
        createdAt: new Date().toISOString(),
      });

      const payload = { threadId, toUserId: targetUserId, text, tempId };

      if (socket) {
        socket.emit("chat:send-message", payload, (response) => {
          if (!response?.ok || response?.error) {
            toast.error(response?.error || "Unable to send message");
            return;
          }
          if (response.message) upsertMessage({ ...response.message, tempId });
        });
      } else {
        try {
          const response = await sendChatMessage(payload);
          if (response?.message) upsertMessage({ ...response.message, tempId });
        } catch {
          toast.error("Unable to send message");
        }
      }
      return true;
    },
    [myId, threadId, targetUserId, socket, upsertMessage]
  );

  const fetchOlderMessages = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const oldest = messages[0];
    if (!oldest || !threadId) return;

    setLoadingMore(true);
    const listEl = listRef?.current;
    const prevScrollHeight = listEl?.scrollHeight || 0;
    const prevScrollTop = listEl?.scrollTop || 0;

    try {
      const response = await getChatMessages(threadId, {
        before: oldest.createdAt,
        limit: CHAT_PAGE_SIZE,
      });
      const incoming = response?.messages || [];
      if (!incoming.length) {
        setHasMore(false);
        return;
      }
      setHasMore(incoming.length >= CHAT_PAGE_SIZE);

      setMessages((prev) => {
        const existingIds = new Set(prev.map((msg) => msg.id || msg.tempId || msg._id));
        const deduped = incoming.filter((msg) => !existingIds.has(msg.id || msg.tempId || msg._id));
        return [...deduped, ...prev].sort(byCreatedAt);
      });

      // Keep the scroll position so the list does not jump when older messages are prepended.
      requestAnimationFrame(() => {
        if (!listEl) return;
        listEl.scrollTop = prevScrollTop + (listEl.scrollHeight - prevScrollHeight);
      });
    } catch {
      // ignore: the user can scroll up again
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, messages, threadId, listRef]);

  // Delivery status shown under my most recent message only.
  const lastOwnMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].senderId === myId) return messages[i];
    }
    return null;
  }, [messages, myId]);

  let lastOwnStatus = null;
  if (lastOwnMessage) {
    if (lastOwnMessage.tempId && lastOwnMessage.id === lastOwnMessage.tempId) lastOwnStatus = "sending";
    else lastOwnStatus = (lastOwnMessage.readBy || []).some((id) => id !== myId) ? "seen" : "sent";
  }

  return {
    ...threadQuery,
    threadData,
    threadId,
    partner,
    messages,
    setMessages,
    hasMore,
    setHasMore,
    loadingMore,
    fetchOlderMessages,
    sendMessage,
    lastOwnMessage,
    lastOwnStatus,
  };
};

export default useChatConversation;
