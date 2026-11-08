import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { LoaderIcon, Maximize2Icon, MinusIcon, SendIcon, XIcon } from "lucide-react";

import useAuthUser from "../hooks/useAuthUser";
import useChatConversation from "../hooks/useChatConversation";
import EmojiPickerButton from "./EmojiPickerButton";
import { useTranslation } from "../languages/useTranslation";
import { formatRelativeTimeFromNow } from "../utils/time";

export const ChatAvatar = ({ person, className = "size-9" }) =>
  person?.profilePic ? (
    <img src={person.profilePic} alt="" className={`${className} rounded-full object-cover`} />
  ) : (
    <span
      className={`${className} grid place-items-center rounded-full bg-base-300 text-sm font-semibold text-base-content/70`}
    >
      {person?.fullName?.trim().charAt(0)?.toUpperCase() || "?"}
    </span>
  );

/** Small floating conversation window (Messenger style) for one chat bubble. */
const MiniChatWindow = ({ head, onMinimize, onClose, onExpand }) => {
  const { authUser } = useAuthUser();
  const { t, language } = useTranslation();
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const [text, setText] = useState("");

  const {
    partner: loadedPartner,
    messages,
    sendMessage,
    fetchOlderMessages,
    hasMore,
    loadingMore,
    lastOwnMessage,
    lastOwnStatus,
    threadData,
    isLoading,
    error,
  } = useChatConversation(head.partnerId, { listRef });

  const partner = loadedPartner || head.partner;
  const blocked = error?.response?.status === 403;

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, [head.partnerId]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const handleScroll = () => {
    const el = listRef.current;
    if (el && !loadingMore && hasMore && el.scrollTop <= 12) fetchOlderMessages();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    const value = text;
    setText("");
    sendMessage(value);
  };

  let presence = "";
  if (partner?.isOnline) presence = t("common.presence.online");
  else if (partner?.lastActiveAt) {
    const relative = formatRelativeTimeFromNow(partner.lastActiveAt, language);
    presence = relative
      ? t("common.presence.offline", { timeAgo: relative })
      : t("common.presence.offlineUnknown");
  }

  const name = partner?.fullName || t("common.loading");

  return (
    <section
      className="chat-mini flex flex-col overflow-hidden rounded-t-2xl border border-base-300 bg-base-100 shadow-2xl sm:rounded-2xl"
      role="dialog"
      aria-label={t("chatHeads.windowLabel", { name })}
      onKeyDown={(event) => {
        if (event.key === "Escape") onMinimize();
      }}
    >
      <header className="flex items-center gap-2 border-b border-base-300 bg-base-200 py-2 pl-3 pr-1.5">
        <Link
          to={`/chat/${head.partnerId}`}
          onClick={onExpand}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-0.5 hover:opacity-90"
        >
          <span className="relative shrink-0">
            <ChatAvatar person={partner} />
            {partner?.isOnline && (
              <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-base-200 bg-success" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name}</span>
            {presence && <span className="block truncate text-xs text-base-content/65">{presence}</span>}
          </span>
        </Link>
        <Link
          to={`/chat/${head.partnerId}`}
          onClick={onExpand}
          className="btn btn-ghost btn-sm btn-square"
          aria-label={t("chatHeads.expand")}
          title={t("chatHeads.expand")}
        >
          <Maximize2Icon className="size-4" aria-hidden="true" />
        </Link>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square"
          onClick={onMinimize}
          aria-label={t("chatHeads.minimize")}
          title={t("chatHeads.minimize")}
        >
          <MinusIcon className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square"
          onClick={onClose}
          aria-label={t("chatHeads.close")}
          title={t("chatHeads.close")}
        >
          <XIcon className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div
        ref={listRef}
        onScroll={handleScroll}
        className="flex-1 space-y-1.5 overflow-y-auto overscroll-contain bg-base-100 px-3 py-3"
      >
        {isLoading && !threadData && (
          <div className="grid h-full place-items-center">
            <LoaderIcon className="size-6 animate-spin text-primary" aria-hidden="true" />
          </div>
        )}
        {blocked && (
          <p className="px-2 py-6 text-center text-sm text-base-content/70">
            {t("chatPage.blockedDescription")}
          </p>
        )}
        {loadingMore && (
          <p className="text-center text-xs text-base-content/60">{t("common.loading")}</p>
        )}
        {messages.map((message) => {
          const mine = message.senderId === authUser?._id;
          return (
            <div key={message.id || message.tempId} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
              <p
                className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-1.5 text-sm [overflow-wrap:anywhere] ${
                  mine ? "bg-primary text-primary-content" : "bg-base-300 text-base-content"
                }`}
              >
                {message.text}
              </p>
              {message === lastOwnMessage && lastOwnStatus && (
                <span className="mt-0.5 text-[11px] text-base-content/60">
                  {t(`chatStatus.${lastOwnStatus}`)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-base-300 bg-base-100 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2"
      >
        <input
          ref={inputRef}
          type="text"
          maxLength={1000}
          value={text}
          disabled={blocked}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("common.messagePlaceholder")}
          aria-label={t("a11y.messageInput")}
          className="input input-bordered input-sm h-9 min-w-0 flex-1 rounded-full text-sm"
        />
        <EmojiPickerButton onSelect={(emoji) => setText((prev) => `${prev}${emoji}`)} />
        <button
          type="submit"
          className="btn btn-primary btn-sm btn-circle"
          disabled={!text.trim() || blocked}
          aria-label={t("common.send")}
        >
          <SendIcon className="size-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
};

export default MiniChatWindow;
