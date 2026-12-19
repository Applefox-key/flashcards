import { useState, useEffect, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { contentApi } from "@/api";
import { shuffle, weightedRandom } from "@/utils/gameUtils";
import { FlashCardFace } from "@/components/FlashCardFace";
import { useIsDemo } from "@/hooks/useIsDemo";
import { useDemoStore } from "@/demo/demoStore";
import { useEditCard } from "@/hooks/useContentHooks";
import { useToast } from "@/hooks/useToast";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/Button";
import { useGameProbs } from "./useGameProbs";
import { ResultEndless } from "./ResultEndless";
import { ResultOneshotCards } from "./ResultOneshotCards";
import type { Content } from "@/types";
import { GrEdit } from "react-icons/gr";

interface Props {
  cards: Content[];
  collectionId: number;
  answerFirst: boolean;
  isShuffled: boolean;
  mode: "browse" | "mastery" | "oneshot";
  layout?: "standard" | "document";
}

const FADE_OUT = 300;
const FADE_IN = 300;
const MASTERY_THRESHOLD = 3;

// ── Main component ──────────────────────────────────────────────────

export function FlashcardGame({
  cards: initialCards,
  collectionId,
  answerFirst,
  isShuffled,
  mode,
  layout = "standard",
}: Props) {
  const { t } = useTranslation();
  const isDemo = useIsDemo();
  const demoStore = useDemoStore();
  const editCard = useEditCard();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [cards, setCards] = useState<Content[]>(() => (isShuffled ? shuffle([...initialCards]) : [...initialCards]));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [visible, setVisible] = useState(true);
  const [ratingMap, setRatingMap] = useState<Record<number, number>>(() => {
    const m: Record<number, number> = {};
    initialCards.forEach((c) => {
      if (c.rate) m[c.id] = c.rate;
    });
    return m;
  });

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editQuestion, setEditQuestion] = useState("");
  const [editAnswer, setEditAnswer] = useState("");
  const [editNote, setEditNote] = useState("");

  // Mastery probability tracking
  const { probs, setProb, resetProb, resetAllProbs, saveProbs, resetSaved } = useGameProbs(
    initialCards,
    answerFirst ? "flashcard1" : "flashcard0",
  );

  // Mastery reset confirmation
  const [confirmReset, setConfirmReset] = useState(false);

  // Oneshot mode tracking
  const [oneshotDone, setOneshotDone] = useState(false);
  const [oneshotGrades, setOneshotGrades] = useState<Record<number, "again" | "hard" | "good" | "easy">>({});

  const masteredCount = useMemo(
    () => initialCards.filter((c) => (probs[c.id] ?? 10) <= MASTERY_THRESHOLD).length,
    [initialCards, probs],
  );
  const probsLoaded = Object.keys(probs).length > 0;
  const allMastered = mode === "mastery" && probsLoaded && masteredCount === initialCards.length;

  const card = cards[index];

  const navigateTo = useCallback(
    (nextIndex: number) => {
      if (!visible) return;
      setVisible(false);
      setTimeout(() => {
        setFlipped(false);
        setIndex(nextIndex);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setVisible(true);
          });
        });
      }, FADE_OUT);
    },
    [visible],
  );

  const goNext = useCallback(() => {
    if (index < cards.length - 1) navigateTo(index + 1);
  }, [index, cards.length, navigateTo]);

  const goPrev = useCallback(() => {
    if (index > 0) navigateTo(index - 1);
  }, [index, navigateTo]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editOpen) return;
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
        return;
      }
      if (mode === "mastery" || mode === "oneshot") return;
      if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, editOpen, mode]);

  function handleMasteryGrade(grade: "again" | "hard" | "good" | "easy") {
    if (!card || isNavigating) return;
    const deltas: Record<string, number> = { again: 4, hard: 2, good: -1, easy: -3 };
    const currentProb = probs[card.id] ?? 10;
    const newProb = Math.max(1, Math.min(20, currentProb + deltas[grade]));
    setProb(card.id, newProb);

    const updatedProbs = { ...probs, [card.id]: newProb };
    const unmastered = cards.filter((c) => (updatedProbs[c.id] ?? 10) > MASTERY_THRESHOLD);

    if (unmastered.length === 0) {
      saveProbs();
      return; // allMastered derived from probs triggers completion screen
    }

    const weights = unmastered.map((c) => updatedProbs[c.id] ?? 10);
    const nextLocalIdx = weightedRandom(weights);
    const nextCard = unmastered[nextLocalIdx];
    const nextGlobalIdx = cards.findIndex((c) => c.id === nextCard.id);
    navigateTo(nextGlobalIdx);
  }

  function handleOneshotGrade(grade: "again" | "hard" | "good" | "easy") {
    if (!card || isNavigating) return;
    const deltas: Record<string, number> = { again: 4, hard: 2, good: -1, easy: -3 };
    const currentProb = probs[card.id] ?? 10;
    const newProb = Math.max(1, Math.min(20, currentProb + deltas[grade]));
    setProb(card.id, newProb);

    const newGrades = { ...oneshotGrades, [card.id]: grade };
    setOneshotGrades(newGrades);

    if (index === cards.length - 1) {
      saveProbs();
      setOneshotDone(true);
      return;
    }
    navigateTo(index + 1);
  }

  function handleOneshotPlayAgain() {
    setOneshotDone(false);
    setOneshotGrades({});
    setIndex(0);
    setFlipped(false);
    resetSaved();
    if (isShuffled) setCards(shuffle([...initialCards]));
  }

  function handleRate(cardId: number, star: number) {
    const newRate = ratingMap[cardId] === star ? 0 : star;
    setRatingMap((prev) => ({ ...prev, [cardId]: newRate }));
    if (isDemo) {
      demoStore.updateCardRate(cardId, collectionId, newRate);
    } else {
      const ratedCard = cards.find((c) => c.id === cardId);
      contentApi
        .edit({ id: cardId, rate: newRate, imgQ: ratedCard?.imgQ, imgA: ratedCard?.imgA })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["collections"] });
          queryClient.invalidateQueries({ queryKey: ["playlists"] });
        })
        .catch(() => {});
    }
  }

  function openEditModal() {
    if (!card) return;
    setEditQuestion(card.question);
    setEditAnswer(card.answer);
    setEditNote(card.note ?? "");
    setEditOpen(true);
  }

  function handleEditSave() {
    if (!card || !editQuestion.trim() || !editAnswer.trim()) return;
    editCard.mutate(
      {
        collectionId,
        data: {
          id: card.id,
          question: editQuestion,
          answer: editAnswer,
          note: editNote || undefined,
          imgQ: card.imgQ,
          imgA: card.imgA,
        },
      },
      {
        onSuccess: () => {
          setCards((prev) =>
            prev.map((c) =>
              c.id === card.id ? { ...c, question: editQuestion, answer: editAnswer, note: editNote || undefined } : c,
            ),
          );
          toast.success(t("collection_detail.card_updated"));
          setEditOpen(false);
        },
        onError: () => toast.error(t("collection_detail.card_update_error")),
      },
    );
  }

  if (!card && !oneshotDone) return <p className="text-gray-400 text-center py-16">{t("flashcard_game.no_cards")}</p>;

  const isNavigating = !visible;

  // Mastery completion screen
  if (allMastered) {
    return (
      <div className="mx-auto flex flex-col items-center gap-6 py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            width="32"
            height="32"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-green-500">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-1">
            {t("flashcard_game.mastery_complete_title")}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("flashcard_game.mastery_complete_subtitle")}</p>
        </div>
        {confirmReset ? (
          <div className="flex flex-col items-center gap-3">
            <p className="text-sm text-gray-600 dark:text-gray-400">{t("flashcard_game.mastery_reset_confirm")}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition-colors">
                {t("flashcard_game.mastery_reset_cancel")}
              </button>
              <button
                onClick={() => {
                  resetAllProbs();
                  setConfirmReset(false);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors">
                {t("flashcard_game.mastery_reset_yes")}
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmReset(true)}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors">
            {t("flashcard_game.mastery_reset")}
          </button>
        )}
      </div>
    );
  }

  // Oneshot completion screen
  if (oneshotDone) {
    const counts = { again: 0, hard: 0, good: 0, easy: 0 };
    Object.values(oneshotGrades).forEach((g) => counts[g]++);
    const oneshotRows = cards.map((c) => {
      const grade = oneshotGrades[c.id] ?? "again";
      const variantMap = { easy: "green", good: "teal", hard: "orange", again: "red" } as const;
      return { cardId: c.id, label: t(`flashcard_game.grade_${grade}`), variant: variantMap[grade] };
    });
    return (
      <div className="mx-auto flex flex-col items-center gap-6 py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            width="32"
            height="32"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-indigo-500">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-1">
            {t("flashcard_game.oneshot_complete_title")}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t("flashcard_game.oneshot_complete_subtitle", { total: cards.length })}
          </p>
        </div>
        <div className="grid grid-cols-4 gap-3 w-full max-w-xs">
          <div className="flex flex-col items-center gap-1 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg py-2 px-1">
            <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400">{counts.easy}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">{t("flashcard_game.grade_easy")}</span>
          </div>
          <div className="flex flex-col items-center gap-1 bg-teal-50 dark:bg-teal-900/20 rounded-lg py-2 px-1">
            <span className="text-lg font-bold text-teal-600 dark:text-teal-400">{counts.good}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">{t("flashcard_game.grade_good")}</span>
          </div>
          <div className="flex flex-col items-center gap-1 bg-orange-50 dark:bg-orange-900/20 rounded-lg py-2 px-1">
            <span className="text-lg font-bold text-orange-600 dark:text-orange-400">{counts.hard}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">{t("flashcard_game.grade_hard")}</span>
          </div>
          <div className="flex flex-col items-center gap-1 bg-red-50 dark:bg-red-900/20 rounded-lg py-2 px-1">
            <span className="text-lg font-bold text-red-600 dark:text-red-400">{counts.again}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">{t("flashcard_game.grade_again")}</span>
          </div>
        </div>
        <ResultOneshotCards cards={cards} rows={oneshotRows} />
        <button
          onClick={handleOneshotPlayAgain}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors">
          {t("flashcard_game.oneshot_play_again")}
        </button>
      </div>
    );
  }

  const questionLabel = t("collection_detail.question_label");
  const answerLabel = t("collection_detail.answer_label");
  const frontLabel = answerFirst ? answerLabel : questionLabel;
  const backLabel = answerFirst ? questionLabel : answerLabel;
  const frontText = answerFirst ? card!.answer : card!.question;
  const backText = answerFirst ? card!.question : card!.answer;
  const frontImg = answerFirst ? card!.imgA : card!.imgQ;
  const backImg = answerFirst ? card!.imgQ : card!.imgA;

  return (
    <div className="mx-0 sm:mx-auto flex flex-col gap-3 flex-1 min-h-0">
      {/* Progress — mobile only, above card */}
      <div className="shrink-0 sm:hidden flex items-center gap-2 px-4 pt-3">
        {mode === "mastery" ? (
          <>
            <span className="text-xs text-gray-400 shrink-0 whitespace-nowrap">
              {t("flashcard_game.mastery_progress", { count: masteredCount, total: initialCards.length })}
            </span>
            <div className="flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
              <div
                className="bg-green-500 rounded-full h-full transition-all duration-500"
                style={{ width: `${initialCards.length > 0 ? (masteredCount / initialCards.length) * 100 : 0}%` }}
              />
            </div>
          </>
        ) : (
          <>
            <span className="text-xs text-gray-400 tabular-nums shrink-0">
              {index + 1}/{cards.length}
            </span>
            <div className="flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
              <div
                className="bg-indigo-500 rounded-full h-full transition-all duration-300"
                style={{ width: `${((index + 1) / cards.length) * 100}%` }}
              />
            </div>
          </>
        )}
      </div>

      {/* Card wrapper */}
      <div
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? "scale(1)" : "scale(0.97)",
          transition: `opacity ${visible ? FADE_IN : FADE_OUT}ms ease, transform ${visible ? FADE_IN : FADE_OUT}ms ease`,
        }}
        onClick={() => {
          if (!isNavigating) setFlipped((f) => !f);
        }}
        className="mx-4 cursor-pointer select-none flex-1 flex flex-col">
        <FlashCardFace
          frontLabel={frontLabel}
          backLabel={backLabel}
          frontText={frontText}
          backText={backText}
          frontImg={frontImg}
          backImg={backImg}
          note={card!.note}
          collectionId={collectionId}
          flipped={flipped}
          animated={visible}
          layout={layout}
          fillHeight
        />
      </div>

      {/* Browse mode: nav with stars inline */}
      {mode === "browse" && (
        <div className="shrink-0 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 sm:border-t-0 sm:bg-transparent sm:dark:bg-transparent flex items-center  gap-2 px-3 py-3 sm:px-0 sm:py-0 sm:gap-1.5">
          <button
            onClick={goPrev}
            disabled={index === 0 || isNavigating}
            className="hidden sm:block px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0">
            {t("flashcard_game.prev_btn")}
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={(e) => {
                  e.stopPropagation();
                  handleRate(card!.id, star);
                }}
                className={`text-4xl sm:text-xl leading-none transition-colors ${
                  (ratingMap[card!.id] ?? 0) >= star
                    ? "text-yellow-400"
                    : "text-gray-200 dark:text-gray-600 hover:text-yellow-300"
                }`}>
                ★
              </button>
            ))}{" "}
            <button
              onClick={openEditModal}
              title={t("collection_detail.edit_card_title")}
              className="sm:hidden shrink-0 p-0 pt-2 ms-4 text-gray-300 hover:text-indigo-500 dark:text-gray-600 dark:hover:text-indigo-400 transition-colors">
              <GrEdit className="text-2xl" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 flex-1 min-w-0">
            <span className="text-xs text-gray-400 tabular-nums shrink-0">
              {index + 1}/{cards.length}
            </span>
            <div className="flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
              <div
                className="bg-indigo-500 rounded-full h-full transition-all duration-300"
                style={{ width: `${((index + 1) / cards.length) * 100}%` }}
              />
            </div>
          </div>
          <div className="flex-1 sm:hidden" />
          <button
            onClick={openEditModal}
            title={t("collection_detail.edit_card_title")}
            className="hidden sm:block shrink-0 p-2 text-gray-300 hover:text-indigo-500 dark:text-gray-600 dark:hover:text-indigo-400 transition-colors">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
              <path d="M11.5 1.5a1.5 1.5 0 0 1 2.121 2.121l-8.5 8.5a.5.5 0 0 1-.192.121l-3 1a.5.5 0 0 1-.636-.636l1-3a.5.5 0 0 1 .121-.192l8.5-8.5z" />
            </svg>
          </button>

          <button
            onClick={goPrev}
            disabled={index === 0 || isNavigating}
            className="sm:hidden min-w-[90px] px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-lg font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0">
            {t("flashcard_game.prev_btn")}
          </button>
          <button
            onClick={goNext}
            disabled={index === cards.length - 1 || isNavigating}
            className="px-3 py-2.5 min-w-[90px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-lg font-medium text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0">
            {t("flashcard_game.next_btn")}
          </button>
        </div>
      )}

      {/* Mastery mode controls */}
      {mode === "mastery" && (
        <div className="shrink-0 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 sm:border-t-0 sm:bg-transparent sm:dark:bg-transparent flex flex-col gap-3 px-3 pt-3 pb-3 sm:px-0 sm:pt-0 sm:pb-0">
          <div className="grid grid-cols-4 gap-2">
            <button
              onClick={() => handleMasteryGrade("again")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_again")}
            </button>
            <button
              onClick={() => handleMasteryGrade("hard")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 dark:hover:bg-orange-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_hard")}
            </button>
            <button
              onClick={() => handleMasteryGrade("good")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_good")}
            </button>
            <button
              onClick={() => handleMasteryGrade("easy")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_easy")}
            </button>
          </div>
          {/* {flipped ? (
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => handleMasteryGrade("again")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_again")}
              </button>
              <button
                onClick={() => handleMasteryGrade("hard")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 dark:hover:bg-orange-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_hard")}
              </button>
              <button
                onClick={() => handleMasteryGrade("good")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_good")}
              </button>
              <button
                onClick={() => handleMasteryGrade("easy")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_easy")}
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-gray-400 dark:text-gray-500 py-1">
              {t("flashcard_game.mastery_flip_hint")}
            </p>
          )} */}
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-xs text-gray-400 shrink-0 whitespace-nowrap">
              {t("flashcard_game.mastery_progress", { count: masteredCount, total: initialCards.length })}
            </span>
            <div className="flex-1 bg-gray-300 dark:bg-gray-700 rounded-full h-1.5">
              <div
                className="bg-green-500 rounded-full h-full transition-all duration-500"
                style={{ width: `${initialCards.length > 0 ? (masteredCount / initialCards.length) * 100 : 0}%` }}
              />
            </div>
            <ResultEndless playableCards={initialCards} probs={probs} onResetCard={resetProb} />
          </div>
        </div>
      )}

      {/* Oneshot mode controls */}
      {mode === "oneshot" && (
        <div className="shrink-0 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 sm:border-t-0 sm:bg-transparent sm:dark:bg-transparent flex flex-col gap-3 px-3 pt-3 pb-3 sm:px-0 sm:pt-0 sm:pb-0">
          <div className="grid grid-cols-4 gap-2">
            <button
              onClick={() => handleOneshotGrade("again")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_again")}
            </button>
            <button
              onClick={() => handleOneshotGrade("hard")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 dark:hover:bg-orange-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_hard")}
            </button>
            <button
              onClick={() => handleOneshotGrade("good")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_good")}
            </button>
            <button
              onClick={() => handleOneshotGrade("easy")}
              disabled={!flipped}
              className="py-2.5 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-40 transition-colors">
              {t("flashcard_game.grade_easy")}
            </button>
          </div>
          {/* {flipped ? (
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => handleOneshotGrade("again")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_again")}
              </button>
              <button
                onClick={() => handleOneshotGrade("hard")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 dark:hover:bg-orange-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_hard")}
              </button>
              <button
                onClick={() => handleOneshotGrade("good")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_good")}
              </button>
              <button
                onClick={() => handleOneshotGrade("easy")}
                disabled={isNavigating}
                className="py-2.5 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-40 transition-colors">
                {t("flashcard_game.grade_easy")}
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-gray-400 dark:text-gray-500 py-1">
              {t("flashcard_game.mastery_flip_hint")}
            </p>
          )} */}
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-sm text-gray-400 shrink-0">
              {index + 1}/{cards.length}
            </span>
            <div className="flex-1 bg-gray-300 dark:bg-gray-700 rounded-full h-1.5">
              <div
                className="bg-indigo-500 rounded-full h-full transition-all duration-300"
                style={{ width: `${((index + 1) / cards.length) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Edit modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("collection_detail.edit_card_title")}
        size="lg">
        <div className="flex flex-col gap-4">
          <div>
            <label className="text-xs text-gray-400 block mb-1">{t("collection_detail.question_label")}</label>
            <textarea
              value={editQuestion}
              onChange={(e) => setEditQuestion(e.target.value)}
              rows={3}
              className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">{t("collection_detail.answer_label")}</label>
            <textarea
              value={editAnswer}
              onChange={(e) => setEditAnswer(e.target.value)}
              rows={3}
              className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">{t("collection_detail.note_label")}</label>
            <input
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(false)}>
              {t("collection_detail.cancel_btn")}
            </Button>
            <Button
              size="sm"
              onClick={handleEditSave}
              loading={editCard.isPending}
              disabled={!editQuestion.trim() || !editAnswer.trim()}>
              {t("collection_detail.save_btn")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
