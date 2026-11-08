import { Link, useLocation } from "react-router";
import { useEffect, useRef, useState } from "react";
import useAuthUser from "../hooks/useAuthUser";
import {
  BellIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  CookieIcon,
  HeartHandshakeIcon,
  MoonStarIcon,
  Wand2Icon,
  HomeIcon,
  MessageSquareIcon,
  CrownIcon,
  Gamepad2Icon,
  DramaIcon,
  ShieldCheckIcon,
  ShieldIcon,
  SmartphoneIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import logo from "../pictures/others/LofiTalk_logo.png";
import { useTranslation } from "../languages/useTranslation";
import usePendingNotifications from "../hooks/usePendingNotifications";
import useUnreadChats from "../hooks/useUnreadChats";
import usePendingReports from "../hooks/usePendingReports";
import { useGameInvitesStore } from "../store/useGameInvitesStore";
import { DESKTOP_QUERY, useSidebarStore } from "../store/useSidebarStore";

const getIsDesktop = () =>
  typeof window !== "undefined" && Boolean(window.matchMedia?.(DESKTOP_QUERY).matches);

// px-3.5 + nav px-3 keep every icon at the same x in both widths, centred in the
// 4.5rem rail, so collapsing only clips/fades the labels and nothing jumps.
const itemClass = (active) =>
  `btn btn-ghost flex-nowrap justify-start w-full gap-3 px-3.5 normal-case overflow-hidden whitespace-nowrap ${
    active ? "btn-active" : ""
  }`;

const Dot = () => (
  <span className="absolute -top-0.5 -right-0.5 block size-2 rounded-full bg-error" />
);

/**
 * Desktop (lg+): sticky column that collapses to an icon rail (state in
 * useSidebarStore, remembered). Collapse with the "<" button, expand by clicking the logo.
 * Phones/tablets: off-canvas drawer opened from the navbar menu button (always full width).
 */
const Sidebar = () => {
  const { authUser } = useAuthUser();
  const location = useLocation();
  const currentPath = location.pathname;
  const { t } = useTranslation();
  const { hasPending } = usePendingNotifications();
  const { hasUnread } = useUnreadChats();
  const { pendingReportCount } = usePendingReports();
  const hasMatchMindInvites = useGameInvitesStore(
    (state) => state.invites.matchmind.length > 0
  );
  const hasTruthOrLieInvites = useGameInvitesStore(
    (state) => state.invites.truthlie.length > 0
  );
  const hasAnyGameInvite = hasMatchMindInvites || hasTruthOrLieInvites;
  const isChatRoute =
    currentPath === "/chats" || currentPath.startsWith("/chat/");
  const isMysticRoute = currentPath === "/tarot" || currentPath === "/fortune";
  const isGamesRoute =
    currentPath.startsWith("/match-mind") || currentPath.startsWith("/truth-or-liar");
  const [openMystic, setOpenMystic] = useState(isMysticRoute);
  const [openGames, setOpenGames] = useState(isGamesRoute);

  const collapsed = useSidebarStore((state) => state.collapsed);
  const mobileOpen = useSidebarStore((state) => state.mobileOpen);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  const closeMobile = useSidebarStore((state) => state.closeMobile);
  const [isDesktop, setIsDesktop] = useState(getIsDesktop);
  const closeButtonRef = useRef(null);
  const drawerOpen = mobileOpen && !isDesktop;
  // Icon-only rail: desktop only, the phone drawer always shows labels.
  const rail = collapsed && isDesktop;
  // Text that fades out while the rail narrows (and is clipped by it).
  const fade = `transition-opacity duration-200 motion-reduce:transition-none ${
    collapsed ? "lg:pointer-events-none lg:opacity-0" : ""
  }`;
  const railTitle = (label) => (rail ? label : undefined);

  useEffect(() => {
    const media = window.matchMedia?.(DESKTOP_QUERY);
    if (!media) return undefined;
    const handleChange = (event) => {
      setIsDesktop(event.matches);
      if (event.matches) closeMobile();
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [closeMobile]);

  // Navigating from the drawer closes it.
  useEffect(() => {
    closeMobile();
  }, [currentPath, closeMobile]);

  // While the drawer is open: Escape closes it, the page behind does not scroll,
  // and focus moves into the drawer.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") closeMobile();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [drawerOpen, closeMobile]);

  useEffect(() => {
    if (isMysticRoute) setOpenMystic(true);
    if (isGamesRoute) setOpenGames(true);
  }, [isMysticRoute, isGamesRoute]);

  // In the rail a group has no room for its sub-items: expand the sidebar and open it.
  const toggleGroup = (setOpen) => {
    if (rail) {
      setCollapsed(false);
      setOpen(true);
    } else {
      setOpen((prev) => !prev);
    }
  };

  const logoImg = (
    <img
      src={logo}
      alt={rail ? "" : "LofiTalk"}
      className="size-10 rounded-full object-cover"
    />
  );

  return (
    <>
      {/* Backdrop behind the phone drawer */}
      <div
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 lg:hidden ${
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={closeMobile}
        aria-hidden="true"
      />

      <aside
        id="app-sidebar"
        aria-label={t("a11y.mainMenu")}
        inert={!isDesktop && !mobileOpen}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-base-300 bg-base-200 shadow-2xl transition-transform duration-200 ease-out ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        } lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:overflow-hidden lg:shadow-none lg:transition-[width] lg:duration-300 lg:ease-in-out motion-reduce:transition-none ${
          collapsed ? "lg:w-[4.5rem]" : "lg:w-64"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-base-300 px-4">
          {rail ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="shrink-0 rounded-full ring-primary/50 ring-offset-2 ring-offset-base-200 transition duration-200 hover:scale-105 hover:ring-2 focus-visible:outline-none focus-visible:ring-2 motion-reduce:transition-none"
              aria-label={t("a11y.showSidebar")}
              title={t("a11y.showSidebar")}
            >
              {logoImg}
            </button>
          ) : (
            <Link to="/" className="shrink-0 rounded-full">
              {logoImg}
            </Link>
          )}

          {/* Duplicate of the logo link for the mouse; hidden from keyboard/screen readers. */}
          <Link
            to="/"
            tabIndex={-1}
            aria-hidden="true"
            className={`flex min-w-0 items-center gap-2 whitespace-nowrap ${fade}`}
          >
            <span className="text-2xl font-bold font-mono bg-clip-text text-transparent bg-gradient-to-r from-[#FF5E5E] to-[#FF9A9A] tracking-wider">
              LofiTalk
            </span>
            {authUser?.accountType === "admin" && (
              <span className="inline-flex items-center justify-center rounded-full bg-primary/15 text-primary border border-primary/30 p-1">
                <ShieldCheckIcon className="size-4" />
              </span>
            )}
            {authUser?.accountType === "plus" && (
              <span className="inline-flex items-center justify-center rounded-full bg-secondary/15 text-secondary border border-secondary/30 p-1">
                <CrownIcon className="size-4" />
              </span>
            )}
          </Link>

          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-ghost btn-circle btn-sm ml-auto shrink-0 lg:hidden"
            onClick={closeMobile}
            aria-label={t("a11y.closeMenu")}
            title={t("a11y.closeMenu")}
          >
            <XIcon className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`group btn btn-ghost btn-sm btn-square ml-auto hidden shrink-0 lg:inline-flex ${fade}`}
            onClick={() => setCollapsed(true)}
            tabIndex={rail ? -1 : undefined}
            aria-hidden={rail || undefined}
            aria-label={t("a11y.hideSidebar")}
            title={t("a11y.hideSidebar")}
          >
            <ChevronLeftIcon
              className="size-5 opacity-60 transition duration-200 group-hover:-translate-x-0.5 group-hover:opacity-100 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-4">
          <Link
            to="/"
            className={itemClass(currentPath === "/")}
            title={railTitle(t("sidebar.home"))}
          >
            <HomeIcon className="size-5 shrink-0 text-base-content opacity-70" />
            <span className={fade}>{t("sidebar.home")}</span>
          </Link>

          <Link
            to="/friends"
            className={itemClass(currentPath === "/friends")}
            title={railTitle(t("sidebar.friends"))}
          >
            <UsersIcon className="size-5 shrink-0 text-base-content opacity-70" />
            <span className={fade}>{t("sidebar.friends")}</span>
          </Link>

          <Link
            to="/chats"
            className={itemClass(isChatRoute)}
            title={railTitle(t("sidebar.chat"))}
          >
            <span className="relative shrink-0">
              <MessageSquareIcon className="size-5 text-base-content opacity-70" />
              {hasUnread && <Dot />}
            </span>
            <span className={fade}>{t("sidebar.chat")}</span>
          </Link>

          <Link
            to="/notifications"
            className={itemClass(currentPath === "/notifications")}
            title={railTitle(t("sidebar.notifications"))}
          >
            <span className="relative shrink-0">
              <BellIcon className="size-5 text-base-content opacity-70" />
              {hasPending && <Dot />}
            </span>
            <span className={fade}>{t("sidebar.notifications")}</span>
          </Link>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => toggleGroup(setOpenMystic)}
              className={itemClass(rail && isMysticRoute)}
              aria-expanded={rail ? false : openMystic}
              title={railTitle(t("sidebar.mystic"))}
            >
              <MoonStarIcon className="size-5 shrink-0 text-base-content opacity-70" />
              <span className={fade}>{t("sidebar.mystic")}</span>
              <span className={`ml-auto shrink-0 ${fade}`}>
                <ChevronDownIcon
                  className={`size-4 transition-transform ${openMystic ? "rotate-180" : ""}`}
                />
              </span>
            </button>

            {openMystic && !rail && (
              <div className="pl-8 space-y-1">
                <Link to="/tarot" className={itemClass(currentPath === "/tarot")}>
                  <Wand2Icon className="size-4 shrink-0 text-base-content opacity-70" />
                  <span>{t("sidebar.tarot")}</span>
                </Link>

                <Link to="/fortune" className={itemClass(currentPath === "/fortune")}>
                  <CookieIcon className="size-4 shrink-0 text-base-content opacity-70" />
                  <span>{t("sidebar.fortune.linkLabel")}</span>
                </Link>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => toggleGroup(setOpenGames)}
              className={itemClass(rail && isGamesRoute)}
              aria-expanded={rail ? false : openGames}
              title={railTitle(t("sidebar.games"))}
            >
              <span className="relative shrink-0">
                <Gamepad2Icon className="size-5 text-base-content opacity-70" />
                {hasAnyGameInvite && <Dot />}
              </span>
              <span className={fade}>{t("sidebar.games")}</span>
              <span className={`ml-auto shrink-0 ${fade}`}>
                <ChevronDownIcon
                  className={`size-4 transition-transform ${openGames ? "rotate-180" : ""}`}
                />
              </span>
            </button>

            {openGames && !rail && (
              <div className="pl-8 space-y-1">
                <Link to="/match-mind" className={itemClass(currentPath === "/match-mind")}>
                  <span className="relative shrink-0">
                    <HeartHandshakeIcon className="size-4 text-base-content opacity-70" />
                    {hasMatchMindInvites && <Dot />}
                  </span>
                  <span>{t("sidebar.matchMind")}</span>
                </Link>
                <Link
                  to="/truth-or-liar"
                  className={itemClass(currentPath === "/truth-or-liar")}
                >
                  <span className="relative shrink-0">
                    <DramaIcon className="size-4 text-base-content opacity-70" />
                    {hasTruthOrLieInvites && <Dot />}
                  </span>
                  <span>{t("sidebar.truthOrLiar")}</span>
                </Link>
              </div>
            )}
          </div>

          {authUser?.accountType === "admin" && (
            <Link
              to="/admin"
              className={itemClass(currentPath === "/admin")}
              title={railTitle(t("sidebar.admin"))}
            >
              <span className="relative shrink-0">
                <ShieldIcon className="size-5 text-base-content opacity-70" />
                {pendingReportCount > 0 && <Dot />}
              </span>
              <span className={fade}>{t("sidebar.admin")}</span>
            </Link>
          )}

          <Link
            to="/mobile-app"
            className={itemClass(currentPath === "/mobile-app")}
            title={railTitle(t("sidebar.mobileApp.linkLabel"))}
          >
            <SmartphoneIcon className="size-5 shrink-0 text-base-content opacity-70" />
            <span className={fade}>{t("sidebar.mobileApp.linkLabel")}</span>
          </Link>
        </nav>

        {/* USER PROFILE SECTION */}
        <div className="mt-auto w-full border-t border-base-300 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Link
            to="/"
            className="flex items-center gap-3 hover:text-primary"
            title={railTitle(authUser?.fullName)}
          >
            <div className="avatar shrink-0">
              <div className="w-10 rounded-full ring ring-primary/20">
                <img src={authUser?.profilePic} alt="User Avatar" />
              </div>
            </div>
            <div className={`flex-1 min-w-0 whitespace-nowrap ${fade}`}>
              <p className="font-semibold text-sm truncate">{authUser?.fullName}</p>
              <p className="text-xs text-success flex items-center gap-1">
                <span className="size-2 rounded-full bg-success inline-block" />
                Online
              </p>
            </div>
          </Link>
        </div>
      </aside>
    </>
  );
};
export default Sidebar;
