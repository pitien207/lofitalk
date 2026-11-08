import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { MoreVerticalIcon, SendIcon, Trash2Icon } from "lucide-react";

import useAuthUser from "../hooks/useAuthUser";
import useChatConversation from "../hooks/useChatConversation";
import { clearChatThread } from "../lib/api";
import ChatLoader from "../components/ChatLoader";
import EmojiPickerButton from "../components/EmojiPickerButton";
import { useTranslation } from "../languages/useTranslation";
import { formatRelativeTimeFromNow } from "../utils/time";

const ChatPage = () => {
  const { id: targetUserId } = useParams();
  const { authUser } = useAuthUser();
  const { t, language } = useTranslation();
  const queryClient = useQueryClient();

  const [messageText, setMessageText] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const messageListRef = useRef(null);
  const actionMenuRef = useRef(null);
  const [visibleTimestamps, setVisibleTimestamps] = useState(() => new Set());

  const {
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
    isLoading,
    isFetching,
    isError,
    error,
  } = useChatConversation(targetUserId, { listRef: messageListRef });

  const scrollToBottom = useCallback(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (
        actionMenuRef.current &&
        !actionMenuRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    setVisibleTimestamps(new Set());
    setIsMenuOpen(false);
    setIsClearing(false);
  }, [threadId]);

  const toggleTimestampVisibility = useCallback((messageId) => {
    if (!messageId) return;
    setVisibleTimestamps((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) {
        next.delete(messageId);
      } else {
        next.add(messageId);
      }
      return next;
    });
  }, []);

  const handleClearConversation = async () => {
    if (!threadId) {
      toast.error(t("chatPage.clearError") || "Unable to clear chat");
      return;
    }

    setIsClearing(true);
    try {
      await clearChatThread(threadId);
      setMessages([]);
      setHasMore(false);
      setVisibleTimestamps(new Set());
      queryClient.invalidateQueries({ queryKey: ["chatThreads"] });
      toast.success(
        t("chatPage.clearSuccess") || "Messages deleted for you"
      );
    } catch (error) {
      const fallbackMessage =
        error?.response?.data?.message ||
        t("chatPage.clearError") ||
        "Unable to clear chat";
      toast.error(fallbackMessage);
    } finally {
      setIsClearing(false);
      setIsMenuOpen(false);
    }
  };

  const handleSendMessage = async (event) => {
    event.preventDefault();
    if (!messageText.trim()) return;
    const text = messageText;
    setMessageText("");
    await sendMessage(text);
  };

  const handleScroll = useCallback(() => {
    const el = messageListRef.current;
    if (!el || loadingMore || !hasMore) return;
    if (el.scrollTop <= 12) {
      fetchOlderMessages();
    }
  }, [fetchOlderMessages, loadingMore, hasMore]);

  const presenceText = useMemo(() => {
    if (!partner) return "";
    if (partner.isOnline) return t("common.presence.online");
    if (partner.lastActiveAt) {
      const relative = formatRelativeTimeFromNow(partner.lastActiveAt, language);
      return relative
        ? t("common.presence.offline", { timeAgo: relative })
        : t("common.presence.offlineUnknown");
    }
    return t("common.presence.offlineUnknown");
  }, [partner, language, t]);

  const isLoadingThread = (isLoading || isFetching) && !threadData;

  const blockedError = error?.response?.status === 403;
  const blockedMessage =
    error?.response?.data?.message || t("chatPage.blockedDescription");

  if (isLoadingThread) return <ChatLoader />;

  if (blockedError) {
    return (
      <div className="flex h-[calc(100vh-4rem)] supports-[height:100dvh]:h-[calc(100dvh-4rem)] items-center justify-center px-6 text-center">
        <div className="rounded-3xl border border-base-300 bg-base-100/80 px-6 py-8 shadow max-w-lg space-y-3">
          <h2 className="text-2xl font-semibold text-base-content">
            {t("chatPage.blockedTitle")}
          </h2>
          <p className="text-base-content/70">
            {t("chatPage.blockedDescription")}
          </p>
          {blockedMessage ? (
            <p className="text-sm text-base-content/60">{blockedMessage}</p>
          ) : null}
          <Link to="/chats" className="btn btn-primary mt-2">
            {t("chatPage.backToList")}
          </Link>
        </div>
      </div>
    );
  }

  if (isError || !threadId) {
    return (
      <div className="flex h-[calc(100vh-4rem)] supports-[height:100dvh]:h-[calc(100dvh-4rem)] items-center justify-center px-6 text-center">
        <div className="rounded-3xl border border-base-300 bg-base-100/80 px-6 py-8 shadow">
          <p className="text-lg font-semibold text-base-content">
            {t("common.error") || "Unable to open chat"}
          </p>
          <p className="mt-2 text-base-content/70">
            {t("chatHome.emptyHint")}
          </p>
        </div>
      </div>
    );
  }

  const presenceDotClass = partner?.isOnline ? "bg-success" : "bg-base-300";
  const partnerInitial =
    partner?.fullName?.trim().charAt(0)?.toUpperCase() || "?";
  const partnerName = partner?.fullName || t("common.loading");

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] supports-[height:100dvh]:h-[calc(100dvh-4rem)] max-h-[calc(100vh-4rem)] supports-[height:100dvh]:max-h-[calc(100dvh-4rem)] supports-[height:100dvh]:h-[calc(100dvh-4rem)] overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-base-200 bg-base-100/90 px-3 sm:px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative">
            {partner?.profilePic ? (
              <img
                src={partner.profilePic}
                alt={partner.fullName}
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-base-200 text-sm font-semibold text-base-content/70">
                {partnerInitial}
              </div>
            )}
            <span
              className={`absolute bottom-0 right-0 block size-3 rounded-full border-2 border-base-100 ${presenceDotClass}`}
            />
          </div>
          <div className="min-w-0">
            <p className="font-semibold truncate">{partnerName}</p>
            <p className="text-xs text-base-content/70">
              {presenceText || t("common.loading")}
            </p>
          </div>
        </div>
        <div className="flex items-center">
          <div ref={actionMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="btn btn-ghost btn-sm px-2"
              aria-label={t("a11y.chatOptions")}
              title={t("a11y.chatOptions")}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              disabled={!threadId || isClearing}
            >
              <MoreVerticalIcon className="size-5" />
            </button>
            {isMenuOpen && (
              <div className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-base-200 bg-base-100 shadow-lg">
                <button
                  type="button"
                  onClick={handleClearConversation}
                  disabled={isClearing}
                  className="flex w-full items-center gap-2 px-4 py-2 text-sm text-error hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2Icon className="size-4" />
                  {isClearing
                    ? t("chatPage.clearing") || "Deleting..."
                    : t("chatPage.clearForMe") || "Delete chat for me"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div
        ref={messageListRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto bg-base-200/40 px-3 sm:px-4 py-4 sm:py-6 space-y-3 sm:space-y-4"
      >
        {loadingMore && (
          <div className="flex justify-center text-xs text-base-content/60">
            {t("common.loading") || "Loading..."}
          </div>
        )}
        {messages.map((message) => {
          const isMine = message.senderId === authUser?._id;
          const alignment = isMine ? "items-end" : "items-start";
          const bubbleClasses = isMine
            ? "bg-primary text-primary-content"
            : "bg-base-100 text-base-content";
          const timestamp = formatRelativeTimeFromNow(
            message.createdAt,
            language
          );
          const messageKey = message.id || message.tempId;
          const showTimestamp = messageKey && visibleTimestamps.has(messageKey);

          return (
            <div
              key={messageKey}
              className={`flex flex-col ${alignment} gap-1 cursor-pointer`}
              onClick={() => toggleTimestampVisibility(messageKey)}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] min-w-0 rounded-2xl px-4 py-2 shadow ${bubbleClasses}`}
              >
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.text}</p>
              </div>
              {showTimestamp && (
                <span className="text-[11px] text-base-content/60">
                  {timestamp || ""}
                </span>
              )}
              {message === lastOwnMessage && lastOwnStatus && (
                <span
                  className="text-[11px] text-base-content/60"
                  data-testid="message-status"
                  data-status={lastOwnStatus}
                >
                  {t(`chatStatus.${lastOwnStatus}`)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <footer className="border-t border-base-200 bg-base-100 px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <form onSubmit={handleSendMessage} className="flex items-center gap-2 sm:gap-3">
          <input
            type="text"
            maxLength={1000}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={t("common.messagePlaceholder") || "Type a message..."}
            aria-label={t("a11y.messageInput")}
            className="input input-bordered flex-1 min-w-0"
          />
          <EmojiPickerButton onSelect={(emoji) => setMessageText((prev) => `${prev}${emoji}`)} />
          <button
            type="submit"
            className="btn btn-primary text-white gap-2"
            disabled={!messageText.trim()}
            aria-label={t("common.send") || "Send"}
          >
            <SendIcon className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("common.send") || "Send"}</span>
          </button>
        </form>
      </footer>
    </div>
  );
};

export default ChatPage;
