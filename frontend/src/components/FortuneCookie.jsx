import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CopyIcon, MoonIcon, RotateCcwIcon, Share2Icon } from "lucide-react";
import toast from "react-hot-toast";
import { useTranslation } from "../languages/useTranslation";
import useFortuneCookie from "../hooks/useFortuneCookie";
import useAuthUser from "../hooks/useAuthUser";
import { getFortuneCookie, openFortuneCookie, resetFortuneCookie } from "../lib/api";
import "../fortune.css";

const TAPS_TO_BREAK = 3;

// A folded fortune cookie seen from the open side: one smooth arc on top, the wings
// curling down to points, and the hollow inside showing between them (the paper slip
// sticks out of it). The same drawing is clipped into a left and a right half along a
// zig-zag down the centre fold, so the halves fit together until it breaks.
const COOKIE_OUTLINE =
  "M24 120 C4 100 4 56 50 32 C68 23 86 22 100 22 C114 22 132 23 150 32 C196 56 196 100 176 120 C164 110 148 106 132 104 C124 88 112 82 100 82 C88 82 76 88 68 104 C52 106 36 110 24 120 Z";
const HOLLOW = "M68 104 C76 88 88 82 100 82 C112 82 124 88 132 104 C120 113 80 113 68 104 Z";
const HOLLOW_RIM = "M68 104 C76 88 88 82 100 82 C112 82 124 88 132 104";
const FOLD_ZIGZAG = "L103 40 L97 54 L103 68 L100 82 L100 170";
const CLIP_LEFT = `M-40 -20 L100 -20 L100 22 ${FOLD_ZIGZAG} L-40 170 Z`;
const CLIP_RIGHT = `M240 -20 L100 -20 L100 22 ${FOLD_ZIGZAG} L240 170 Z`;

// The crack runs down the fold (close to the zig-zag the halves split along) and grows
// with each tap: the upper part on tap 1, the rest on tap 2, each with hairline branches.
const CRACK_STAGES = [
  {
    main: "M100 22 L101.6 28 L99.4 33 L103 40 L100.6 46 L97 54",
    branches: ["M103 40 L109 44 L113 43 L117 47", "M99.4 33 L94 36 L90.5 35"],
  },
  {
    main: "M97 54 L99.8 60 L103 68 L101 75 L100 82",
    branches: ["M97 54 L90 59 L86 58 L82.5 62", "M103 68 L109 73 L113 72"],
  },
];

// A short "crunch": filtered noise from Web Audio, so no sound file is needed.
let audioContext = null;
const playCrunch = (strength = 0.4) => {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioContext ??= new AudioCtor();
    const ctx = audioContext;
    const duration = 0.07 + strength * 0.14;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1600 + strength * 1400;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.value = 0.12 + strength * 0.3;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  } catch {
    // audio is a nice-to-have
  }
};

// Stable "lucky numbers" for a given fortune and day (same after a reload).
const getLuckyNumbers = (seedText) => {
  let hash = 2166136261;
  for (const char of seedText) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const numbers = new Set();
  while (numbers.size < 3) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    numbers.add((Math.abs(hash) % 49) + 1);
  }
  return [...numbers].sort((a, b) => a - b);
};

const formatDuration = (ms) => {
  const total = Math.floor(ms / 1000);
  const pad = (value) => String(value).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(
    total % 60
  )}`;
};

// The server hands out a new cookie per UTC day.
const msUntilNextUtcDay = (now) => {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - now);
};

const makeCrumbs = (seed) =>
  Array.from({ length: 12 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 12 + Math.random() * 0.5;
    const distance = 50 + Math.random() * 70;
    return {
      id: `${seed}-${index}`,
      dx: `${Math.cos(angle) * distance}px`,
      dy: `${Math.sin(angle) * distance * 0.7 + 30}px`,
      rot: `${Math.random() * 360}deg`,
      size: `${3 + Math.random() * 5}px`,
    };
  });

// a few small chips popping off the crack on the first taps
const makeChips = (seed) =>
  Array.from({ length: 6 }, (_, index) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const distance = 18 + Math.random() * 26;
    return {
      id: `chip-${seed}-${index}`,
      dx: `${Math.cos(angle) * distance}px`,
      dy: `${Math.sin(angle) * distance + 26}px`,
      rot: `${Math.random() * 360}deg`,
      size: `${2 + Math.random() * 3}px`,
    };
  });

const makeSparks = (seed) =>
  Array.from({ length: 7 }, (_, index) => ({
    id: `${seed}-${index}`,
    left: `${12 + Math.random() * 76}%`,
    delay: `${0.2 + Math.random() * 0.6}s`,
    size: `${10 + Math.random() * 10}px`,
  }));

const CrackLines = ({ d, branch = false }) => (
  <>
    <path d={d} pathLength="1" className={`fortune-crack-line fortune-crack-line--shadow ${branch ? "is-branch" : ""}`} />
    <path d={d} pathLength="1" className={`fortune-crack-line fortune-crack-line--core ${branch ? "is-branch" : ""}`} />
    <path
      d={d}
      pathLength="1"
      transform="translate(1.2 0.7)"
      className={`fortune-crack-line fortune-crack-line--edge ${branch ? "is-branch" : ""}`}
    />
  </>
);

const CookieSvg = ({ taps, open }) => {
  const id = useId().replace(/:/g, "");
  const ref = (name) => `${id}-${name}`;
  const url = (name) => `url(#${ref(name)})`;

  const art = (
    <>
      <path d={HOLLOW} fill={url("hollow")} />
      <path d={COOKIE_OUTLINE} fill={url("body")} />
      <path d={COOKIE_OUTLINE} fill={url("sides")} />
      <g clipPath={url("outline")}>
        {/* centre fold, curled wing tips, highlight along the top */}
        <path d="M100 26 C98 46 98 64 100 80" stroke="#a65a17" strokeWidth="5" fill="none" opacity="0.3" filter={url("soft")} />
        <path d="M24 120 C14 108 12 96 16 84" stroke="#9a5214" strokeWidth="6" fill="none" opacity="0.2" filter={url("soft")} />
        <path d="M176 120 C186 108 188 96 184 84" stroke="#9a5214" strokeWidth="6" fill="none" opacity="0.2" filter={url("soft")} />
        <path d="M40 50 C60 32 84 27 100 27" stroke="#fff3d0" strokeWidth="7" fill="none" opacity="0.5" strokeLinecap="round" filter={url("soft")} />
      </g>
      <path d={HOLLOW_RIM} stroke="#ffd98f" strokeWidth="2.6" fill="none" opacity="0.9" />
      <path d="M24 120 C36 110 52 106 68 104" stroke="#c4762a" strokeWidth="2" fill="none" opacity="0.7" />
      <path d="M176 120 C164 110 148 106 132 104" stroke="#c4762a" strokeWidth="2" fill="none" opacity="0.7" />
      <circle cx="44" cy="80" r="1.6" fill="#b9681f" opacity="0.5" />
      <circle cx="70" cy="56" r="1.2" fill="#b9681f" opacity="0.45" />
      <circle cx="152" cy="82" r="1.5" fill="#b9681f" opacity="0.5" />
      <circle cx="134" cy="52" r="1.1" fill="#b9681f" opacity="0.45" />
    </>
  );

  return (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <defs>
        <radialGradient id={ref("body")} cx="0.5" cy="0.28" r="0.8">
          <stop offset="0" stopColor="#fff0c6" />
          <stop offset="0.5" stopColor="#f7c46f" />
          <stop offset="0.9" stopColor="#e6a04a" />
          <stop offset="1" stopColor="#d08c3c" />
        </radialGradient>
        <linearGradient id={ref("sides")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9a5214" stopOpacity="0.22" />
          <stop offset="0.25" stopColor="#9a5214" stopOpacity="0" />
          <stop offset="0.75" stopColor="#9a5214" stopOpacity="0" />
          <stop offset="1" stopColor="#9a5214" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id={ref("hollow")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f2408" />
          <stop offset="1" stopColor="#9a5518" />
        </linearGradient>
        <filter id={ref("soft")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id={ref("crackGlow")} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <clipPath id={ref("outline")}>
          <path d={COOKIE_OUTLINE} />
        </clipPath>
        <clipPath id={ref("left")}>
          <path d={CLIP_LEFT} />
        </clipPath>
        <clipPath id={ref("right")}>
          <path d={CLIP_RIGHT} />
        </clipPath>
      </defs>

      {/* the paper slip peeking out of the hollow */}
      {!open && (
        <g transform="rotate(-18 100 96)">
          <rect x="95" y="90" width="11" height="40" rx="1" fill="#fffaf0" />
          <path d="M97 104 H104 M97 110 H104 M97 116 H103" stroke="#d26a4f" strokeWidth="0.9" />
        </g>
      )}

      <g className="fortune-half fortune-half--left">
        <g clipPath={url("left")}>{art}</g>
      </g>
      <g className="fortune-half fortune-half--right">
        <g clipPath={url("right")}>{art}</g>
      </g>

      {!open && (
        <g clipPath={url("outline")} style={{ "--crack-glow": url("crackGlow") }}>
          {CRACK_STAGES.map((stage, index) => (
            <g key={index} className={`fortune-crack ${taps > index ? "is-visible" : ""}`}>
              <CrackLines d={stage.main} />
              {stage.branches.map((branch) => (
                <CrackLines key={branch} d={branch} branch />
              ))}
            </g>
          ))}
        </g>
      )}
    </svg>
  );
};

const FortuneCookie = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const fortunes = useFortuneCookie();
  const fallbackFortune = t("sidebar.fortune.fallback");

  const [phase, setPhase] = useState("idle"); // idle, cracking, open
  const [taps, setTaps] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const [burstSeed, setBurstSeed] = useState(0);
  const [chipBurst, setChipBurst] = useState(null); // { seed, top }
  const [fortuneSeed, setFortuneSeed] = useState(0);
  const [revealedFortune, setRevealedFortune] = useState("");
  const [revealedIndex, setRevealedIndex] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const timersRef = useRef({ crack: null, shake: null, burst: null, chips: null });
  const refreshedForDayRef = useRef(null);

  const fortuneQuery = useQuery({
    queryKey: ["fortuneCookie"],
    queryFn: getFortuneCookie,
    retry: false,
  });

  const fortuneData = fortuneQuery.data;
  const canOpenToday = fortuneData?.canOpen ?? true;

  const { mutate: saveFortune, isPending: isSavingFortune } = useMutation({
    mutationFn: (payload) => openFortuneCookie(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(["fortuneCookie"], data);
    },
    onError: (error) => {
      console.error("Failed to save fortune cookie", error);
      setRevealedFortune("");
      setRevealedIndex(null);
      setJustOpened(false);
      setTaps(0);
      setPhase("idle");
      queryClient.invalidateQueries({ queryKey: ["fortuneCookie"] });
    },
  });

  // Admin testing aid: put today's cookie back together.
  const { authUser } = useAuthUser();
  const isAdmin = authUser?.accountType === "admin";
  const { mutate: resetCookie, isPending: isResetting } = useMutation({
    mutationFn: resetFortuneCookie,
    onSuccess: (data) => {
      setJustOpened(false);
      setTaps(0);
      setBurstSeed(0);
      queryClient.setQueryData(["fortuneCookie"], data);
    },
    onError: () => toast.error(t("sidebar.fortune.resetFailed")),
  });

  const nextFortune = useMemo(() => {
    if (!fortunes.length) {
      return { index: null, text: fallbackFortune };
    }
    const index = Math.floor(Math.random() * fortunes.length);
    return {
      index,
      text: fortunes[index],
    };
    // fortuneSeed is intentional: bumping it draws a new random fortune.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fortunes, fortuneSeed, fallbackFortune]);

  const crumbs = useMemo(() => (burstSeed ? makeCrumbs(burstSeed) : []), [burstSeed]);
  const sparks = useMemo(() => (burstSeed ? makeSparks(burstSeed) : []), [burstSeed]);
  const chips = useMemo(() => (chipBurst ? makeChips(chipBurst.seed) : []), [chipBurst]);

  const slipIndex = revealedIndex ?? nextFortune.index;
  const slipFortune = revealedFortune || nextFortune.text;

  useEffect(() => {
    if (!fortuneData) return;

    const storedIndex =
      typeof fortuneData.messageIndex === "number" ? fortuneData.messageIndex : null;

    if (storedIndex !== null && fortunes[storedIndex]) {
      setRevealedFortune(fortunes[storedIndex]);
      setRevealedIndex(storedIndex);
      setPhase("open");
      return;
    }

    if (fortuneData.message) {
      setRevealedFortune(fortuneData.message);
      setRevealedIndex(null);
      setPhase("open");
    } else if (fortuneData.canOpen) {
      setRevealedFortune("");
      setRevealedIndex(null);
      setJustOpened(false);
      setTaps(0);
      setPhase((prev) => (prev === "cracking" ? prev : "idle"));
    }
  }, [fortuneData, fortunes]);

  useEffect(() => {
    if (fortuneData?.canOpen) {
      setFortuneSeed((prev) => prev + 1);
    }
  }, [fortuneData?.canOpen]);

  useEffect(() => {
    const timers = timersRef.current; // same object the handlers write into
    return () => {
      Object.values(timers).forEach((timer) => timer && clearTimeout(timer));
    };
  }, []);

  // Countdown to tomorrow's cookie; when the day rolls over, ask the server again.
  const isOpen = phase === "open";
  const countingDown = isOpen || !canOpenToday;
  useEffect(() => {
    if (!countingDown) return undefined;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [countingDown]);

  const remainingMs = msUntilNextUtcDay(now);
  useEffect(() => {
    if (!countingDown || remainingMs > 1000) return;
    const dayKey = new Date(now + 2000).toISOString().slice(0, 10);
    if (refreshedForDayRef.current === dayKey) return;
    refreshedForDayRef.current = dayKey;
    setTimeout(() => queryClient.invalidateQueries({ queryKey: ["fortuneCookie"] }), 2500);
  }, [countingDown, remainingMs, now, queryClient]);

  const isCracking = phase === "cracking";
  const isButtonDisabled =
    isOpen ||
    fortuneQuery.isLoading ||
    isSavingFortune ||
    !canOpenToday ||
    fortunes.length === 0;

  const shake = () => {
    setShakeKey((key) => key + 1);
    setIsShaking(true);
    if (timersRef.current.shake) clearTimeout(timersRef.current.shake);
    timersRef.current.shake = setTimeout(() => setIsShaking(false), 400);
  };

  const handleCookieClick = () => {
    if (phase !== "idle" || isButtonDisabled) return;

    const selectedFortune = slipFortune;
    const selectedIndex = slipIndex;

    if (selectedIndex === null || typeof selectedFortune !== "string") {
      return;
    }

    const nextTaps = taps + 1;
    setTaps(nextTaps);

    if (nextTaps < TAPS_TO_BREAK) {
      playCrunch(0.25 + nextTaps * 0.1);
      shake();
      // chips pop off where the crack just grew (upper fold, then lower fold)
      setChipBurst({ seed: Date.now(), top: nextTaps === 1 ? "28%" : "44%" });
      if (timersRef.current.chips) clearTimeout(timersRef.current.chips);
      timersRef.current.chips = setTimeout(() => setChipBurst(null), 900);
      return;
    }

    setPhase("cracking");
    playCrunch(0.6);

    if (timersRef.current.crack) clearTimeout(timersRef.current.crack);
    timersRef.current.crack = setTimeout(() => {
      playCrunch(1);
      setPhase("open");
      setJustOpened(true);
      setBurstSeed((seed) => seed + 1);
      setRevealedFortune(selectedFortune);
      setRevealedIndex(selectedIndex);
      if (timersRef.current.burst) clearTimeout(timersRef.current.burst);
      timersRef.current.burst = setTimeout(() => setBurstSeed(0), 2200);
      saveFortune({ message: selectedFortune, messageIndex: selectedIndex });
    }, 600);
  };

  const displayFortune = revealedFortune || fallbackFortune;
  const dayKey = (fortuneData?.openedAt ? new Date(fortuneData.openedAt) : new Date(now))
    .toISOString()
    .slice(0, 10);
  const luckyNumbers = getLuckyNumbers(`${revealedIndex ?? displayFortune}-${dayKey}`);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayFortune);
      toast.success(t("sidebar.fortune.copied"));
    } catch {
      // clipboard blocked: nothing to do
    }
  };

  const handleShare = async () => {
    try {
      await navigator.share({ text: `🥠 ${displayFortune}` });
    } catch {
      // share sheet dismissed
    }
  };

  let hint = t("sidebar.fortune.hint");
  if (taps === TAPS_TO_BREAK - 1) hint = t("sidebar.fortune.tapLast");
  else if (taps > 0) hint = t("sidebar.fortune.tapMore", { count: TAPS_TO_BREAK - taps });

  const cookieState = isOpen
    ? "is-open"
    : isCracking
    ? "is-cracking"
    : isShaking
    ? // alternate between two identical animations so every tap restarts the shake
      `is-shaking-${shakeKey % 2}`
    : "is-idle";

  return (
    <section className="fortune-scene rounded-[1.75rem] px-5 py-8 sm:px-10 sm:py-10">
      <div className="mx-auto flex max-w-xl flex-col items-center gap-6 text-center">
        <div className="space-y-2">
          <p className="fortune-eyebrow">✦ {t("sidebar.fortune.eyebrow")}</p>
          <h1 className="fortune-title">{t("sidebar.fortune.title")}</h1>
          <p className="fortune-muted text-sm sm:text-base">
            {t("sidebar.fortune.pageDescription")}
          </p>
        </div>

        <div className="fortune-stage">
          {!isOpen && <span className="fortune-halo" aria-hidden="true" />}
          <button
            type="button"
            onClick={handleCookieClick}
            disabled={isButtonDisabled}
            className={`fortune-cookie ${cookieState}`}
            aria-label={isOpen ? t("sidebar.fortune.todayLabel") : hint}
          >
            <span className="fortune-cookie__art">
              <CookieSvg taps={taps} open={isOpen} />
            </span>
          </button>

          {crumbs.map((crumb) => (
            <span
              key={crumb.id}
              className="fortune-crumb"
              style={{ "--dx": crumb.dx, "--dy": crumb.dy, "--rot": crumb.rot, "--size": crumb.size }}
              aria-hidden="true"
            />
          ))}
          {chips.map((chip) => (
            <span
              key={chip.id}
              className="fortune-crumb"
              style={{
                top: chipBurst?.top,
                "--dx": chip.dx,
                "--dy": chip.dy,
                "--rot": chip.rot,
                "--size": chip.size,
              }}
              aria-hidden="true"
            />
          ))}
          {sparks.map((spark) => (
            <span
              key={spark.id}
              className="fortune-spark"
              style={{ left: spark.left, "--delay": spark.delay, "--size": spark.size }}
              aria-hidden="true"
            >
              ✦
            </span>
          ))}
        </div>

        {!isOpen ? (
          <div className="flex flex-col items-center gap-3" aria-live="polite">
            <p className="fortune-gold text-sm font-semibold uppercase tracking-[0.2em]">
              {canOpenToday ? hint : t("sidebar.fortune.openedHint")}
            </p>
            {canOpenToday && (
              <div className="fortune-taps" aria-hidden="true">
                {Array.from({ length: TAPS_TO_BREAK }).map((_, index) => (
                  <span key={index} className={index < taps ? "is-on" : ""} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-5" aria-live="polite">
            <div
              className={`fortune-slip w-full max-w-md px-6 py-6 sm:px-8 ${
                justOpened ? "is-unrolling" : ""
              }`}
            >
              <div className="fortune-slip__text space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#8a5a2b]">
                  {t("sidebar.fortune.todayLabel")}
                </p>
                <p className="text-lg font-medium leading-relaxed sm:text-xl">
                  “{displayFortune}”
                </p>
                <p className="fortune-lucky text-xs font-semibold tracking-wider">
                  {t("sidebar.fortune.lucky")}: {luckyNumbers.join(" · ")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn btn-sm fortune-btn" onClick={handleCopy}>
                <CopyIcon className="size-4" aria-hidden="true" />
                {t("sidebar.fortune.copy")}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-sm fortune-btn"
                  onClick={() => resetCookie()}
                  disabled={isResetting}
                  title={t("sidebar.fortune.resetHint")}
                >
                  <RotateCcwIcon className="size-4" aria-hidden="true" />
                  {t("sidebar.fortune.newFortune")}
                </button>
              )}
              {canShare && (
                <button type="button" className="btn btn-sm fortune-btn" onClick={handleShare}>
                  <Share2Icon className="size-4" aria-hidden="true" />
                  {t("sidebar.fortune.share")}
                </button>
              )}
            </div>

            <div className="space-y-1">
              <p className="fortune-muted flex items-center justify-center gap-2 text-sm">
                <MoonIcon className="size-4 fortune-gold" aria-hidden="true" />
                {t("sidebar.fortune.nextIn", { time: formatDuration(remainingMs) })}
              </p>
              <p className="fortune-muted text-xs">{t("sidebar.fortune.shareHint")}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default FortuneCookie;
