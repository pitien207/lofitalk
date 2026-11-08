import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { CheckIcon, LoaderIcon, RotateCcwIcon, ZapIcon } from "lucide-react";
import toast from "react-hot-toast";

import {
  consumeTarotEnergy,
  getTarotEnergy,
  refillTarotEnergy,
  getTarotLatest,
  clearTarotLatest,
  getTarotReading,
} from "../lib/api";
import "../tarot.css";
import { useTranslation } from "../languages/useTranslation";
import useAuthUser from "../hooks/useAuthUser";
import useFlipCardSound from "../hooks/useFlipCardSound";

const CARD_EXT_RANK = {
  ".avif": 0,
  ".webp": 1,
  ".png": 2,
};

const cardModules = import.meta.glob("../pictures/cards/*.{webp,avif,png}", {
  eager: true,
});

const parseCardVariant = (filename = "") => {
  const extMatch = filename.match(/\.[^.]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : "";
  const base = ext ? filename.slice(0, -ext.length) : filename;
  const sizeMatch = base.match(/_(\d+)$/);
  const size = sizeMatch ? parseInt(sizeMatch[1], 10) : 0;
  const name = sizeMatch ? base.slice(0, -sizeMatch[0].length) : base;

  return { name, size, ext };
};

const { CARD_BACK_IMG, CARD_DECK } = (() => {
  const bestByName = {};

  Object.entries(cardModules).forEach(([path, mod]) => {
    const filename = path.split("/").pop() || "";
    const { name, size, ext } = parseCardVariant(filename);
    if (!name || !ext) return;

    const current = bestByName[name];
    const isBetter =
      !current ||
      size > current.size ||
      (size === current.size && CARD_EXT_RANK[ext] < CARD_EXT_RANK[current.ext]);

    if (isBetter) {
      bestByName[name] = {
        name,
        size,
        ext,
        src: mod.default,
      };
    }
  });

  const { CardBacks, ...rest } = bestByName;
  const deck = Object.values(rest)
    .map(({ name, src }) => ({ name, src }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

  return {
    CARD_BACK_IMG: CardBacks?.src || deck[0]?.src || "",
    CARD_DECK: deck,
  };
})();

// Fallback until the server answers; the API returns the real maximum as `max`.
const DEFAULT_ENERGY_MAX = 7;
const QUESTIONS_FORM_ID = "tarot-questions-form";
const SITUATION_MAX = 1000;
const QUESTION_MAX = 300;
const NUMERALS = ["I", "II", "III"];
const SUGGESTION_KEYS = ["suggestion1", "suggestion2", "suggestion3", "suggestion4"];
const EMPTY_SLOTS = [null, null, null];

const NUMBER_WORDS = {
  1: "Ace",
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
  7: "Seven",
  8: "Eight",
  9: "Nine",
  10: "Ten",
};

// File names are the card ids sent to the API ("1 Cups", "The HighPriestess");
// this is only the label shown to people ("Ace of Cups", "The High Priestess").
const prettyCardName = (name = "") => {
  const pip = name.match(/^(\d+) (\w+)$/);
  if (pip && NUMBER_WORDS[pip[1]]) return `${NUMBER_WORDS[pip[1]]} of ${pip[2]}`;
  return name.replace(/([a-z])([A-Z])/g, "$1 $2");
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * Geometry of the fanned deck for the available width: every card rotates around a
 * point far below the fan, so the cards form a shallow arc that always fits the table.
 */
const useFanLayout = (containerRef) => {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [containerRef]);

  return useMemo(() => {
    const count = width < 480 ? 15 : 22;
    const cardWidth = Math.max(48, Math.min(96, width * 0.085));
    const cardHeight = cardWidth * 1.5;
    const radius = cardHeight * 9;
    const usable = Math.max(0, width - cardWidth - 16);
    const maxHalf = Math.asin(Math.min(1, usable / (2 * radius)));
    const spread = Math.min(44, (maxHalf * 2 * 180) / Math.PI);
    const sag = radius * (1 - Math.cos(((spread / 2) * Math.PI) / 180));
    const angles = Array.from({ length: count }, (_, index) =>
      count > 1 ? -spread / 2 + (spread * index) / (count - 1) : 0
    );
    return {
      ready: width > 0,
      cardWidth,
      cardHeight,
      radius,
      angles,
      height: 24 + cardHeight + sag + cardWidth * 0.12,
    };
  }, [width]);
};

const TarotPage = () => {
  const deck = CARD_DECK;
  const cardBackImg = CARD_BACK_IMG;

  const [currentSituation, setCurrentSituation] = useState("");
  const [questions, setQuestions] = useState(["", "", ""]);
  const [drawnCards, setDrawnCards] = useState(EMPTY_SLOTS);
  const [flipped, setFlipped] = useState([false, false, false]);
  const [readingResult, setReadingResult] = useState(null);
  const [hasConsumedEnergyThisRound, setHasConsumedEnergyThisRound] =
    useState(false);
  const [pickedFan, setPickedFan] = useState(() => new Set());
  const [dealKey, setDealKey] = useState(0);
  const [flight, setFlight] = useState(null);
  const hasHydratedFromServer = useRef(false);
  const resultsRef = useRef(null);
  const fanRef = useRef(null);
  const fanCardRefs = useRef([]);
  const slotRefs = useRef([]);
  const flyingRef = useRef(null);
  const flipTimerRef = useRef(null);
  const questionRefs = useRef([]);
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { authUser } = useAuthUser();
  const canRefillEnergy = ["plus", "admin"].includes(authUser?.accountType);
  const playFlipCardSound = useFlipCardSound();
  const fan = useFanLayout(fanRef);

  const {
    data: energyData,
    isLoading: isLoadingEnergy,
  } = useQuery({
    queryKey: ["tarotEnergy"],
    queryFn: getTarotEnergy,
  });

  const { data: latestData } = useQuery({
    queryKey: ["tarotLatest"],
    queryFn: getTarotLatest,
  });

  const energyMax = energyData?.max ?? DEFAULT_ENERGY_MAX;
  const energy = energyData?.energy ?? 0;
  const normalizedEnergy = Math.max(0, Math.min(energy, energyMax));
  const lastRefill = energyData?.lastRefill;
  const lastRefillLabel = lastRefill
    ? new Date(lastRefill).toLocaleDateString()
    : t("tarot.energy.pendingDate");
  const energySummary = t("tarot.energy.summary", {
    current: isLoadingEnergy ? "..." : energy,
    max: energyMax,
  });
  const regenHint = t("tarot.energy.regenHint", { date: lastRefillLabel });

  const { mutateAsync: consumeEnergy, isPending: isConsuming } = useMutation({
    mutationFn: consumeTarotEnergy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tarotEnergy"] });
    },
  });

  const { mutate: refillEnergyMutation, isPending: isRefilling } = useMutation({
    mutationFn: refillTarotEnergy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tarotEnergy"] });
    },
  });

  const { mutate: requestReading, isPending: isReadingPending } = useMutation({
    mutationFn: getTarotReading,
    onSuccess: (response) => {
      const result = response?.result || response?.data?.result || response;
      setReadingResult(result);
      queryClient.invalidateQueries({ queryKey: ["tarotLatest"] });
    },
    onError: (err) => {
      toast.error(
        err?.response?.data?.message || t("tarot.errors.readingFailed")
      );
    },
  });

  const { mutate: clearLatestMutation, isPending: isClearing } = useMutation({
    mutationFn: clearTarotLatest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tarotLatest"] });
    },
  });

  useEffect(() => {
    if (hasHydratedFromServer.current) return;
    if (!latestData?.reading) return;

    const {
      currentSituation: storedSituation,
      questions: storedQuestions,
      cards: storedCards,
      result,
    } = latestData.reading;

    if (result) {
      setReadingResult(result);
    }

    if (typeof storedSituation === "string") {
      setCurrentSituation(storedSituation);
    }

    if (Array.isArray(storedQuestions) && storedQuestions.length === 3) {
      setQuestions(storedQuestions);
    }

    if (Array.isArray(storedCards) && storedCards.length === 3) {
      const mapped = storedCards.map((card) => {
        const match = deck.find((c) => c.name === card.name);
        return {
          ...card,
          src: match?.src || CARD_BACK_IMG,
        };
      });
      setDrawnCards(mapped);
      setFlipped([true, true, true]);
    }

    hasHydratedFromServer.current = true;
  }, [latestData, deck]);

  useEffect(() => {
    const timer = flipTimerRef;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // The flying card has landed: put it in its slot and turn it over.
  const landCard = useCallback(
    ({ slot, card }) => {
      setDrawnCards((prev) => {
        const next = [...prev];
        next[slot] = card;
        return next;
      });
      setFlight(null);
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      flipTimerRef.current = setTimeout(() => {
        playFlipCardSound();
        setFlipped((prev) => {
          const next = [...prev];
          next[slot] = true;
          return next;
        });
      }, 40);
    },
    [playFlipCardSound]
  );

  // FLIP animation: the flying card is rendered at its slot and animated from where the
  // picked card sat in the fan (position, angle and size).
  useLayoutEffect(() => {
    if (!flight) return undefined;
    const element = flyingRef.current;
    if (!element || !element.animate || prefersReducedMotion()) {
      landCard(flight);
      return undefined;
    }
    const target = element.getBoundingClientRect();
    const dx = flight.from.cx - (target.left + target.width / 2);
    const dy = flight.from.cy - (target.top + target.height / 2);
    const scale = flight.from.width / target.width;
    const animation = element.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(${flight.from.angle}deg) scale(${scale})` },
        {
          transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 36}px) rotate(${
            flight.from.angle * 0.3
          }deg) scale(${(scale + 1) / 2 + 0.06})`,
          offset: 0.5,
        },
        { transform: "none" },
      ],
      { duration: 680, easing: "cubic-bezier(0.3, 0.6, 0.25, 1)" }
    );
    animation.onfinish = () => landCard(flight);
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
  }, [flight, landCard]);

  const hasThreeCards = drawnCards.every((card) => Boolean(card));
  const questionsReady =
    Boolean(currentSituation.trim()) && questions.every((question) => question.trim());
  const filledFlags = [currentSituation, ...questions].map((value) => Boolean(value.trim()));
  const filledCount = filledFlags.filter(Boolean).length;
  const firstEmptyQuestion = questions.findIndex((question) => !question.trim());
  const unusedSuggestions = SUGGESTION_KEYS.map((key) => t(`tarot.ui.${key}`)).filter(
    (text) => !questions.some((question) => question.trim() === text)
  );

  const updateQuestion = (index, value, focusField = false) => {
    setQuestions((previous) => {
      const next = [...previous];
      next[index] = value.replace(/\n/g, " ");
      return next;
    });
    if (focusField) questionRefs.current[index]?.focus();
  };

  // Questions are single sentences: Enter jumps to the next box instead of adding a line.
  const handleQuestionKeyDown = (event, index) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const nextField = questionRefs.current[index + 1];
    if (nextField) nextField.focus();
    else event.currentTarget.blur();
  };

  const handlePick = async (fanIndex) => {
    if (flight || isConsuming || hasThreeCards || pickedFan.has(fanIndex)) return;

    if (!currentSituation.trim()) {
      toast.error(t("tarot.errors.needSituationBeforeDraw"));
      return;
    }

    if (questions.some((question) => !question.trim())) {
      toast.error(t("tarot.errors.needQuestionsBeforeDraw"));
      return;
    }

    if (!hasConsumedEnergyThisRound && isLoadingEnergy) {
      toast.error(t("tarot.errors.loadingEnergy"));
      return;
    }

    if (!hasConsumedEnergyThisRound && energy < energyMax) {
      toast.error(
        t("tarot.errors.needEnergy", { required: energyMax, current: energy })
      );
      return;
    }

    if (!deck.length) {
      toast.error(t("tarot.errors.noDeck"));
      return;
    }

    try {
      if (!hasConsumedEnergyThisRound) {
        await consumeEnergy();
        setHasConsumedEnergyThisRound(true);
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message || t("tarot.errors.consumeFailed")
      );
      return;
    }

    const slot = drawnCards.findIndex((card) => !card);
    if (slot === -1) return;

    const usedNames = drawnCards
      .filter((card) => Boolean(card?.name))
      .map((card) => card?.name);
    const pool = deck.filter((card) => !usedNames.includes(card.name));

    if (!pool.length) {
      toast.error(t("tarot.errors.notEnoughCards"));
      return;
    }

    const idx = Math.floor(Math.random() * pool.length);
    const reversed = Math.random() < 0.5;
    const card = { ...pool[idx], reversed };

    const source = fanCardRefs.current[fanIndex]?.getBoundingClientRect();
    const target = slotRefs.current[slot]?.getBoundingClientRect();

    setPickedFan((prev) => new Set(prev).add(fanIndex));

    if (!source || !target) {
      landCard({ slot, card });
      return;
    }

    setFlight({
      slot,
      card,
      from: {
        cx: source.left + source.width / 2,
        cy: source.top + source.height / 2,
        width: fan.cardWidth,
        angle: fan.angles[fanIndex] ?? 0,
      },
      to: {
        left: target.left,
        top: target.top,
        width: target.width,
        height: target.height,
      },
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!currentSituation.trim()) {
      toast.error(t("tarot.errors.needSituation"));
      return;
    }

    if (questions.some((question) => !question.trim())) {
      toast.error(t("tarot.errors.needQuestions"));
      return;
    }

    if (drawnCards.some((card) => !card)) {
      toast.error(t("tarot.errors.needDrawnCards"));
      return;
    }

    const cards = drawnCards.map((card) => ({
      name: card?.name,
      reversed: Boolean(card?.reversed),
    }));

    requestReading(
      { currentSituation: currentSituation.trim(), questions, cards },
      {
        // Bring the message into view once it is rendered.
        onSuccess: () => {
          setTimeout(() => {
            resultsRef.current?.scrollIntoView({
              behavior: prefersReducedMotion() ? "auto" : "smooth",
              block: "start",
            });
          }, 80);
        },
      }
    );
  };

  const handleClearTable = () => {
    setDrawnCards(EMPTY_SLOTS);
    setFlipped([false, false, false]);
    setQuestions(["", "", ""]);
    setCurrentSituation("");
    setReadingResult(null);
    setHasConsumedEnergyThisRound(false);
    setPickedFan(new Set());
    setFlight(null);
    setDealKey((key) => key + 1);
    clearLatestMutation();
  };

  const handleRefillEnergy = () => {
    refillEnergyMutation(undefined, {
      onError: (err) =>
        toast.error(
          err?.response?.data?.message || t("tarot.errors.refillFailed")
        ),
    });
  };

  const cleanedRawText = useMemo(() => {
    if (!readingResult?.raw) return "";
    return readingResult.raw.replace(/```json|```/gi, "").trim();
  }, [readingResult]);

  const parsedFromRaw = useMemo(() => {
    if (!cleanedRawText) return null;
    try {
      return JSON.parse(cleanedRawText);
    } catch {
      return null;
    }
  }, [cleanedRawText]);

  const displayedReadings = readingResult?.readings?.length
    ? readingResult.readings
    : parsedFromRaw?.readings;

  const overallMessage =
    readingResult?.overall_message ??
    parsedFromRaw?.overall_message ??
    parsedFromRaw?.message ??
    parsedFromRaw?.summary;

  const fallbackText = useMemo(() => {
    if (!cleanedRawText || parsedFromRaw || displayedReadings?.length) return "";
    return cleanedRawText
      .replace(/{|}|\[|\]|"/g, "")
      .replace(/,/g, "\n")
      .replace(/\\n/g, "\n")
      .trim();
  }, [cleanedRawText, parsedFromRaw, displayedReadings]);

  const canShowResults = Boolean(readingResult) && hasThreeCards;
  const energyReady = hasConsumedEnergyThisRound || normalizedEnergy >= energyMax;

  let tableHint = t("tarot.ui.drawHint");
  if (hasThreeCards) tableHint = t("tarot.ui.allDrawn");
  else if (!questionsReady) tableHint = t("tarot.ui.lockedHint");
  else if (!energyReady && !isLoadingEnergy)
    tableHint = t("tarot.errors.needEnergy", { required: energyMax, current: energy });
  if (isConsuming) tableHint = t("tarot.buttons.consuming");

  const fanClass = hasThreeCards ? "is-done" : !questionsReady ? "is-locked" : "";

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* ---------- Header ---------- */}
        <header className="flex flex-col gap-5 rounded-box border border-base-300 bg-base-200 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <img
              src={cardBackImg}
              alt=""
              className="hidden h-[4.5rem] w-12 shrink-0 rotate-[-6deg] rounded-md object-cover shadow-md sm:block"
            />
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">{t("tarot.title")}</h1>
              <p className="mt-1 max-w-md text-sm text-base-content/70">
                {t("tarot.subtitle", { required: energyMax })}
              </p>
            </div>
          </div>
          <div className="w-full sm:w-64" role="group" aria-label={energySummary}>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium">{t("tarot.ui.energy")}</span>
              <span className="text-sm font-semibold tabular-nums">
                {isLoadingEnergy ? "…" : normalizedEnergy}/{energyMax}
              </span>
            </div>
            <div className="mt-2 flex gap-1" aria-hidden="true">
              {Array.from({ length: energyMax }).map((_, index) => (
                <span
                  key={index}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    index < normalizedEnergy ? "bg-primary" : "bg-base-content/15"
                  }`}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-base-content/60">{regenHint}</p>
          </div>
        </header>

        {/* ---------- Situation + questions ---------- */}
        <section className="card border border-base-300 bg-base-200">
          <form
            id={QUESTIONS_FORM_ID}
            onSubmit={handleSubmit}
            className="card-body gap-5 p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold sm:text-2xl">{t("tarot.questions.title")}</h2>
                <p className="mt-1 text-sm text-base-content/70 sm:text-base">
                  {t("tarot.questions.instructions")}
                </p>
              </div>
              <div
                className="flex items-center gap-2 rounded-full border border-base-300 bg-base-100 px-3 py-1.5"
                aria-live="polite"
              >
                <span className="flex gap-1" aria-hidden="true">
                  {filledFlags.map((filled, index) => (
                    <span
                      key={index}
                      className={`size-2 rounded-full transition-colors ${
                        filled ? "bg-primary" : "bg-base-content/20"
                      }`}
                    />
                  ))}
                </span>
                <span className="text-sm font-medium tabular-nums">
                  {t("tarot.ui.filled", { count: filledCount, total: filledFlags.length })}
                </span>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              {/* situation */}
              <div className="flex flex-col">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <label htmlFor="tarot-situation" className="text-base font-semibold">
                    {t("tarot.ui.situationLabel")}
                  </label>
                  <span className="text-xs tabular-nums text-base-content/60">
                    {currentSituation.length}/{SITUATION_MAX}
                  </span>
                </div>
                <textarea
                  id="tarot-situation"
                  className="tarot-field textarea textarea-bordered min-h-40 grow bg-base-100 px-4 py-3 text-base leading-relaxed sm:text-lg lg:min-h-full"
                  rows={6}
                  placeholder={t("tarot.ui.situationPlaceholder")}
                  maxLength={SITUATION_MAX}
                  value={currentSituation}
                  onChange={(event) => setCurrentSituation(event.target.value)}
                />
              </div>

              {/* questions */}
              <div className="flex flex-col gap-4">
                {[0, 1, 2].map((index) => {
                  const value = questions[index];
                  const filled = Boolean(value.trim());
                  const nearLimit = value.length > QUESTION_MAX * 0.8;
                  return (
                    <div key={index}>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <label
                          htmlFor={`tarot-question-${index}`}
                          className="flex items-center gap-2.5 text-base font-semibold"
                        >
                          <span
                            className={`grid size-7 shrink-0 place-items-center rounded-full border font-serif text-xs font-bold transition-colors ${
                              filled
                                ? "border-primary bg-primary text-primary-content"
                                : "border-base-content/25 text-base-content/70"
                            }`}
                            aria-hidden="true"
                          >
                            {filled ? <CheckIcon className="size-3.5" /> : NUMERALS[index]}
                          </span>
                          {t("tarot.questions.label", { number: index + 1 })}
                          <span className="text-xs font-normal text-base-content/55">
                            · {t("tarot.ui.cardSlot", { number: NUMERALS[index] })}
                          </span>
                        </label>
                        {nearLimit && (
                          <span className="text-xs tabular-nums text-base-content/60">
                            {value.length}/{QUESTION_MAX}
                          </span>
                        )}
                      </div>
                      <textarea
                        id={`tarot-question-${index}`}
                        ref={(node) => {
                          questionRefs.current[index] = node;
                        }}
                        className="tarot-field tarot-field--question textarea textarea-bordered w-full bg-base-100 px-4 py-3 text-base leading-snug sm:text-lg"
                        rows={2}
                        placeholder={t(`tarot.ui.questionExample${index + 1}`)}
                        maxLength={QUESTION_MAX}
                        value={value}
                        onKeyDown={(event) => handleQuestionKeyDown(event, index)}
                        onChange={(event) => updateQuestion(index, event.target.value)}
                      />
                    </div>
                  );
                })}

                {firstEmptyQuestion !== -1 && unusedSuggestions.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm text-base-content/65">{t("tarot.ui.suggestions")}</p>
                    <div className="flex flex-wrap gap-2">
                      {unusedSuggestions.map((text) => (
                        <button
                          key={text}
                          type="button"
                          className="btn btn-sm h-auto min-h-9 rounded-full border-base-300 bg-base-100 py-1.5 text-left font-normal normal-case hover:border-primary"
                          onClick={() => updateQuestion(firstEmptyQuestion, text, true)}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </form>
        </section>

        {/* ---------- The table: slots + fanned deck ---------- */}
        <section className="tarot-table rounded-box p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{t("tarot.ui.pickTitle")}</h2>
              <p className="tarot-table-muted text-sm" aria-live="polite">
                {tableHint}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm tarot-table-btn"
                onClick={handleClearTable}
                disabled={isClearing}
              >
                {isClearing ? (
                  <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RotateCcwIcon className="size-4" aria-hidden="true" />
                )}
                {isClearing ? t("tarot.buttons.clearing") : t("tarot.buttons.clear")}
              </button>
              {canRefillEnergy && (
                <button
                  type="button"
                  className="btn btn-sm tarot-table-btn"
                  onClick={handleRefillEnergy}
                  disabled={isRefilling}
                >
                  {isRefilling ? (
                    <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ZapIcon className="size-4" aria-hidden="true" />
                  )}
                  {isRefilling ? t("tarot.buttons.refilling") : t("tarot.buttons.refill")}
                </button>
              )}
            </div>
          </div>

          <div className="tarot-slots mt-6">
            {drawnCards.map((card, index) => (
              <div key={index} className="tarot-slot">
                <div
                  ref={(element) => {
                    slotRefs.current[index] = element;
                  }}
                  className="tarot-slot__frame"
                >
                  {card ? (
                    <div className={`tarot-flip ${flipped[index] ? "is-flipped" : ""}`}>
                      <div className="tarot-face">
                        <img src={cardBackImg} alt="" draggable="false" />
                      </div>
                      <div className="tarot-face tarot-face--front">
                        <img
                          src={card.src}
                          alt={prettyCardName(card.name)}
                          draggable="false"
                          className={card.reversed ? "is-reversed" : ""}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="tarot-slot__empty" aria-hidden="true">
                      {NUMERALS[index]}
                    </div>
                  )}
                </div>
                <div className="min-h-[3.25rem] w-full text-center text-xs leading-snug">
                  {card && flipped[index] ? (
                    <>
                      <p className="tarot-slot__label mb-1">{NUMERALS[index]}</p>
                      <p className="font-semibold">{prettyCardName(card.name)}</p>
                      <p className="tarot-table-muted">
                        {card.reversed ? t("tarot.ui.reversed") : t("tarot.ui.upright")}
                      </p>
                    </>
                  ) : (
                    <p
                      className="tarot-table-muted line-clamp-2"
                      title={questions[index]?.trim() || undefined}
                    >
                      {questions[index]?.trim() || t("tarot.ui.cardSlot", { number: index + 1 })}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div
            ref={fanRef}
            className={`tarot-fan mt-4 ${fanClass}`}
            style={{ height: fan.ready ? fan.height : 0 }}
          >
            {fan.ready &&
              fan.angles.map((angle, index) => (
                <button
                  key={`${dealKey}-${index}`}
                  ref={(element) => {
                    fanCardRefs.current[index] = element;
                  }}
                  type="button"
                  className={`tarot-fan-card ${pickedFan.has(index) ? "is-picked" : ""}`}
                  style={{
                    width: fan.cardWidth,
                    height: fan.cardHeight,
                    left: `calc(50% - ${fan.cardWidth / 2}px)`,
                    top: 24,
                    transformOrigin: `50% ${fan.radius}px`,
                    "--angle": `${angle}deg`,
                    "--deal-delay": `${index * 0.025}s`,
                  }}
                  onClick={() => handlePick(index)}
                  tabIndex={hasThreeCards || pickedFan.has(index) ? -1 : 0}
                  aria-label={t("tarot.ui.pickCard")}
                >
                  <img src={cardBackImg} alt="" draggable="false" />
                </button>
              ))}
          </div>

          <div className="mt-4 flex flex-col items-center gap-2">
            <button
              type="submit"
              form={QUESTIONS_FORM_ID}
              className="btn btn-primary min-w-48"
              disabled={isReadingPending || !hasThreeCards || Boolean(flight)}
            >
              {isReadingPending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
              {isReadingPending ? t("tarot.questions.submitting") : t("tarot.questions.submit")}
            </button>
            {isReadingPending && (
              <p className="tarot-table-muted text-sm" role="status">
                {t("tarot.ui.reading")}
              </p>
            )}
          </div>
        </section>

        {/* card travelling from the fan to its slot */}
        {flight && (
          <div
            ref={flyingRef}
            className="tarot-flying"
            style={{
              left: flight.to.left,
              top: flight.to.top,
              width: flight.to.width,
              height: flight.to.height,
            }}
            aria-hidden="true"
          >
            <img src={cardBackImg} alt="" draggable="false" />
          </div>
        )}

        {/* ---------- The reading ---------- */}
        {canShowResults && (
          <section ref={resultsRef} className="scroll-mt-20 space-y-4" aria-live="polite">
            <h2 className="text-xl font-semibold">{t("tarot.results.title")}</h2>

            {displayedReadings?.length ? (
              <>
                <div className="grid gap-4 lg:grid-cols-3">
                  {displayedReadings.map((item, index) => {
                    const drawn = drawnCards[index];
                    const reversed =
                      drawn?.reversed ?? /\(reversed\)/i.test(String(item.card || ""));
                    return (
                      <article
                        key={index}
                        className="tarot-reading flex flex-col overflow-hidden rounded-box border border-base-300 bg-base-100"
                        style={{ "--delay": `${index * 0.12}s` }}
                      >
                        <header className="flex items-center gap-3 border-b border-base-300 bg-base-200 p-4">
                          {drawn?.src && (
                            <img
                              src={drawn.src}
                              alt=""
                              className={`h-[4.5rem] w-12 shrink-0 rounded object-cover shadow ${
                                reversed ? "rotate-180" : ""
                              }`}
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium uppercase tracking-wider text-base-content/60">
                              {t("tarot.ui.cardSlot", { number: NUMERALS[index] })}
                            </p>
                            <p className="font-semibold leading-tight">
                              {drawn ? prettyCardName(drawn.name) : item.card}
                            </p>
                            <p className="text-xs text-base-content/70">
                              {reversed ? t("tarot.ui.reversed") : t("tarot.ui.upright")}
                            </p>
                          </div>
                        </header>
                        <div className="flex flex-1 flex-col gap-3 p-4">
                          <p className="text-sm font-medium">{item.question}</p>
                          <p className="text-sm leading-relaxed text-base-content/80">
                            {item.message}
                          </p>
                          {item.advice && (
                            <div className="mt-auto rounded-lg bg-base-200 p-3 text-sm">
                              <p className="mb-0.5 text-xs font-semibold uppercase tracking-wider text-base-content/70">
                                {t("tarot.results.adviceLabel")}
                              </p>
                              <p>{item.advice}</p>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {overallMessage && (
                  <div
                    className="tarot-reading rounded-box border border-base-300 border-l-4 border-l-primary bg-base-100 p-5"
                    style={{ "--delay": `${displayedReadings.length * 0.12}s` }}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                      {t("tarot.ui.overall")}
                    </p>
                    <p className="mt-2 leading-relaxed">{overallMessage}</p>
                  </div>
                )}
              </>
            ) : (
              fallbackText && (
                <div className="rounded-box border border-base-300 bg-base-100 p-5">
                  <p className="font-semibold">{t("tarot.results.aiTitle")}</p>
                  <p className="mt-2 whitespace-pre-line text-sm">{fallbackText}</p>
                </div>
              )
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default TarotPage;
