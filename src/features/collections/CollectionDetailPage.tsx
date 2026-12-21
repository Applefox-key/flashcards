import { useState, useRef, useEffect, useMemo } from "react";
import Masonry from "react-masonry-css";
import { useTranslation } from "react-i18next";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  useCollectionWithContent,
  useToggleFavorite,
  useTogglePublic,
  useDeleteCollection,
  useDeleteAllCards,
} from "@/hooks/useCollectionHooks";
import { useDeleteCard, useEditCard, useAddCard, useAddCardWithImage } from "@/hooks/useContentHooks";
import { useSetCollectionTags } from "@/features/collections/hooks/useCollectionTags";
import { collectionTagsApi } from "@/api";
import { PasteCardsModal } from "@/features/content/PasteCardsModal";
import { FileImportModal } from "@/features/content/FileImportModal";
import { Reorganizer } from "@/features/content/Reorganizer";
import { VoiceInputButton } from "@/components/VoiceInputButton";
import { TranslateButton } from "@/components/TranslateButton";
import { useUserSettings } from "@/hooks/useUserSettings";
import { ALL_SPEECH_LANGS, type LangCode } from "@/lib/userSettings";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { FlashCardPreview } from "@/components/FlashCardPreview";
import { TagSelect } from "@/components/TagSelect";
import { useToast } from "@/hooks/useToast";
import { useCardImage } from "@/hooks/useCardImage";
import { CollectionProgressBar } from "@/components/CollectionProgressBar";
import type { Content, Collection, CardEditRequest, Category } from "@/types";
import { PiShootingStarThin } from "react-icons/pi";
import { DifficultyFilter, type RateFilter } from "@/features/games/DifficultyFilter";
import { useRecentCollectionsStore } from "@/store/recentCollectionsStore";
import { IoTrashBinOutline } from "react-icons/io5";
import { BsGridFill } from "react-icons/bs";
import { SideDrawer } from "@/components/SideDrawer";
import { FaInfo } from "react-icons/fa6";
import {
  MdOutlineSortByAlpha,
  MdOutlineEdit,
  MdOutlineBarChart,
  MdSwapVert,
  MdContentPaste,
  MdUpload,
  MdDownload,
  MdDeleteSweep,
} from "react-icons/md";
import { RiSortAlphabetAsc, RiSortAlphabetDesc } from "react-icons/ri";
import { LuWrapText } from "react-icons/lu";
import { TbCameraPlus } from "react-icons/tb";

interface CollectionContentResponse {
  collection: Collection;
  content: Content[];
}

// ── Card image component (view only) ────────────────────────────────

function CardImg({ filename, collectionId, alt }: { filename: string | undefined; collectionId: number; alt: string }) {
  const src = useCardImage(filename, collectionId);
  const hasFile = !!filename && filename !== "null" && filename !== "";
  if (!hasFile) return null;
  if (!src)
    return (
      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded animate-pulse mt-2" style={{ height: "6rem" }} />
    );
  return <img src={src} alt={alt} className="mt-2 max-h-40 object-contain rounded border border-gray-100" />;
}

// ── Image upload field ───────────────────────────────────────────────

function ImageUploadField({
  currentFilename,
  collectionId,
  file,
  onFileChange,
  onClear,
}: {
  currentFilename?: string;
  collectionId: number;
  file: File | null;
  onFileChange: (f: File | null) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const existingSrc = useCardImage(!file && currentFilename ? currentFilename : undefined, collectionId);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const hasExisting = !!currentFilename && currentFilename !== "null" && currentFilename !== "" && !file;

  return (
    <div className="flex flex-col gap-1">
      {/* <span className="text-xs text-gray-400 md:hidden">{label}</span> */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
      />
      {file && previewUrl ? (
        <div className="flex items-center gap-2 flex-col items-center">
          <img src={previewUrl} alt="" className="max-h-24 object-contain rounded border border-gray-100" />
          <button
            type="button"
            onClick={() => {
              onFileChange(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
            className="text-xs text-red-400 hover:text-red-600">
            {t("collection_detail.img_cancel")}
          </button>
        </div>
      ) : hasExisting ? (
        <div className="flex items-center gap-2 flex-col items-start w-[103px]">
          {existingSrc && (
            <img src={existingSrc} alt="" className="max-h-24 object-contain rounded border border-gray-100" />
          )}
          <div className="flex flex-col gap-1 md:flex-row md:items-center">
            <button type="button" onClick={onClear} className="text-xs text-red-400 hover:text-red-600">
              {t("collection_detail.img_remove")}
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="text-xs text-indigo-400 hover:text-indigo-600">
              {t("collection_detail.img_replace")}
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          className="max-w-24 flex flex-col items-center justify-between sm:justify-start text-[18px] sm:text-md relative  max-h-24 h-24 p-3 text-center cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors text-xs text-gray-400 dark:text-gray-500">
          {/* <BiImageAdd className="text-[3rem] sm:text-2xl sm:absolute bottom-0 left-0 sm:right-0 sm:left-unset" />{" "} */}
          <TbCameraPlus className="max-w-24 max-h-20 text-[12rem] relative inline-block text-gray-500 hover:text-indigo-600 transition cursor-pointer" />
          {t("collection_detail.img_click_to_add")}
        </div>
      )}
    </div>
  );
}

// ── Edit card modal ─────────────────────────────────────────────────

function EditCardModal({
  card,
  collectionId,
  open,
  onClose,
  layout = "standard",
}: {
  card: Content;
  collectionId: number;
  open: boolean;
  onClose: () => void;
  layout?: "standard" | "document";
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { speechLangs } = useUserSettings();
  const editCard = useEditCard();
  const [question, setQuestion] = useState(card.question);
  const [answer, setAnswer] = useState(card.answer);
  const [note, setNote] = useState(card.note ?? "");
  const [imgQFile, setImgQFile] = useState<File | null>(null);
  const [imgAFile, setImgAFile] = useState<File | null>(null);
  const [clearImgQ, setClearImgQ] = useState(false);
  const [clearImgA, setClearImgA] = useState(false);
  const validLangs = ALL_SPEECH_LANGS.filter((l) => speechLangs.includes(l.code) && l.code !== "");
  const initQLang = validLangs[0]?.code ?? ("en-US" as LangCode);
  const initALang = validLangs[1]?.code ?? validLangs[0]?.code ?? ("en-US" as LangCode);
  const [questionLang, setQuestionLang] = useState<LangCode>(initQLang);
  const [answerLang, setAnswerLang] = useState<LangCode>(initALang);

  useEffect(() => {
    if (open) {
      setQuestion(card.question);
      setAnswer(card.answer);
      setNote(card.note ?? "");
      setImgQFile(null);
      setImgAFile(null);
      setClearImgQ(false);
      setClearImgA(false);
    }
  }, [open, card]);

  function handleSave() {
    const hasImageChange = imgQFile || imgAFile || clearImgQ || clearImgA;
    if (hasImageChange) {
      const fd = new FormData();
      fd.append(
        "data",
        JSON.stringify({
          id: card.id,
          question,
          answer,
          note,
          collectionid: collectionId,
          ...(clearImgQ ? { imgQ: "" } : {}),
          ...(clearImgA ? { imgA: "" } : {}),
        }),
      );
      if (imgQFile) fd.append("imgQfile", imgQFile);
      if (imgAFile) fd.append("imgAfile", imgAFile);
      editCard.mutate(
        { collectionId, data: fd as unknown as CardEditRequest },
        {
          onSuccess: () => {
            toast.success(t("collection_detail.card_updated"));
            onClose();
          },
          onError: () => toast.error(t("collection_detail.card_update_error")),
        },
      );
    } else {
      editCard.mutate(
        {
          collectionId,
          data: { id: card.id, question, answer, note, imgQ: card.imgQ, imgA: card.imgA },
        },
        {
          onSuccess: () => {
            toast.success(t("collection_detail.card_updated"));
            onClose();
          },
          onError: () => toast.error(t("collection_detail.card_update_error")),
        },
      );
    }
  }

  const isDoc = layout === "document";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("collection_detail.edit_card_title")}
      size={isDoc ? "xl" : "lg"}
      mobileFullscreen>
      <div className="flex flex-col gap-3">
        {/* new */}

        {/* old */}
        <div className="border border-gray-200 dark:border-gray-600 rounded-xl p-1 border-l-[5px] border-l-teal-500 dark:border-l-teal-500 focus-within:ring-1 focus-within:ring-teal-400 ">
          <div className="flex items-center justify-between mb-1 ">
            <label className="text-xs text-gray-400">{t("collection_detail.question_label")}</label>
            <VoiceInputButton
              onResult={setQuestion}
              onLangChange={setQuestionLang}
              speakText={question}
              className="p-[2px] bg-gray-200 dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-700"
            />
          </div>
          <div className={`flex gap-2 ${isDoc ? "flex-col" : "flex-row"}`}>
            {!isDoc && (
              <ImageUploadField
                currentFilename={clearImgQ ? undefined : card.imgQ}
                collectionId={collectionId}
                file={imgQFile}
                onFileChange={setImgQFile}
                onClear={() => {
                  setClearImgQ(true);
                  setImgQFile(null);
                }}
              />
            )}
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={isDoc ? 3 : 2}
              autoFocus
              className="w-full border-l border-gray-300 dark:border-gray-600 px-2 py-1.5 text-sm focus:outline-none resize-y bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 leading-relaxed h-[20vh] sm:h-auto"
            />
          </div>
        </div>
        <div className="border border-gray-200 dark:border-gray-600 rounded-lg p-1  border-l-[5px] border-l-violet-500 dark:border-l-violet-500 focus-within:ring-1 focus-within:ring-violet-400 ">
          <div className="flex items-center justify-between mb-1 ">
            <label className="text-xs text-gray-400">{t("collection_detail.answer_label")}</label>
            <div className="flex items-center gap-1 p-[2px] bg-gray-200 dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-700">
              <TranslateButton
                sourceText={question}
                srcLang={questionLang}
                tgtLang={answerLang}
                onResult={setAnswer}
                onError={(m) => toast.error(m)}
              />
              <VoiceInputButton
                onResult={setAnswer}
                defaultLang={initALang}
                onLangChange={setAnswerLang}
                speakText={answer}
              />
            </div>
          </div>
          <div className={`flex gap-2  ${isDoc ? "flex-col" : "flex-row"}`}>
            {!isDoc && (
              <ImageUploadField
                currentFilename={clearImgA ? undefined : card.imgA}
                collectionId={collectionId}
                file={imgAFile}
                onFileChange={setImgAFile}
                onClear={() => {
                  setClearImgA(true);
                  setImgAFile(null);
                }}
              />
            )}
            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              rows={isDoc ? 7 : 2}
              className="w-full border-l border-gray-300 dark:border-gray-600 px-2 py-1.5 text-sm focus:outline-none resize-y bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 leading-relaxed h-[45vh] sm:h-auto"
            />
          </div>
        </div>
        <div>
          <label className="text-xs text-gray-400 block mb-1 ">{t("collection_detail.note_label")}</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100  border-l-[5px] border-l-orange-400 dark:border-l-orange-400"
          />
        </div>
        <div
          className={
            "fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-gray-800 border-t border-gray-200 flex-row-reverse dark:border-gray-700 flex sm:relative sm:gap-3 sm:flex-row sm:justify-end sm:border-0"
          }>
          <Button
            variant="secondary"
            className="flex-1 rounded-none sm:rounded-md sm:flex-none py-3 sm:py-1.5 text-base sm:text-sm px-6 sm:px-3"
            onClick={onClose}>
            {t("collection_detail.cancel_btn")}
          </Button>
          <Button
            className="flex-1 rounded-none sm:rounded-md sm:flex-none py-3 sm:py-1.5 text-base sm:text-sm px-6 sm:px-3"
            onClick={handleSave}
            loading={editCard.isPending}
            disabled={!question.trim() || !answer.trim()}>
            {t("collection_detail.save_btn")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Add card form ───────────────────────────────────────────────────
function AddCardForm({
  collectionId,
  onDone,
  layout = "standard",
}: {
  collectionId: number;
  onDone: () => void;
  layout?: "standard" | "document";
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { speechLangs } = useUserSettings();

  const validLangs = ALL_SPEECH_LANGS.filter((l) => speechLangs.includes(l.code) && l.code !== "");

  const initQLang = validLangs[0]?.code ?? ("en-US" as LangCode);
  const initALang = validLangs[1]?.code ?? validLangs[0]?.code ?? ("en-US" as LangCode);

  const addCard = useAddCard();
  const addCardWithImage = useAddCardWithImage();

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [questionLang, setQuestionLang] = useState<LangCode>(initQLang);
  const [answerLang, setAnswerLang] = useState<LangCode>(initALang);
  const [note, setNote] = useState("");
  const [imgQFile, setImgQFile] = useState<File | null>(null);
  const [imgAFile, setImgAFile] = useState<File | null>(null);

  function handleSave() {
    if (!question.trim() || !answer.trim()) return;

    if (imgQFile || imgAFile) {
      const fd = new FormData();

      fd.append(
        "data",
        JSON.stringify({
          question: question.trim(),
          answer: answer.trim(),
          note: note.trim() || undefined,
        }),
      );

      if (imgQFile) fd.append("imgQfile", imgQFile);
      if (imgAFile) fd.append("imgAfile", imgAFile);

      addCardWithImage.mutate(
        { collectionId, formData: fd },
        {
          onSuccess: () => {
            toast.success(t("collection_detail.card_added"));
            setQuestion("");
            setAnswer("");
            setNote("");
            setImgQFile(null);
            setImgAFile(null);
          },
          onError: () => toast.error(t("collection_detail.card_add_error")),
        },
      );
    } else {
      addCard.mutate(
        {
          collectionId,
          card: {
            question: question.trim(),
            answer: answer.trim(),
            note: note.trim() || undefined,
          },
        },
        {
          onSuccess: () => {
            toast.success(t("collection_detail.card_added"));
            setQuestion("");
            setAnswer("");
            setNote("");
          },
          onError: () => toast.error(t("collection_detail.card_add_error")),
        },
      );
    }
  }

  const isPending = addCard.isPending || addCardWithImage.isPending;

  const isDoc = layout === "document";

  const bodyAdd = (
    <>
      {/* Question */}
      <div className="border border-gray-200 dark:border-gray-600 rounded-xl p-1 border-l-[5px] border-l-teal-500 dark:border-l-teal-500 ">
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs text-gray-400">{t("collection_detail.question_label")}</label>

          <VoiceInputButton onResult={setQuestion} onLangChange={setQuestionLang} speakText={question} />
        </div>

        <div className={`flex gap-2 ${isDoc ? "flex-col" : "flex-row"}`}>
          {!isDoc && (
            <ImageUploadField
              collectionId={collectionId}
              file={imgQFile}
              onFileChange={setImgQFile}
              onClear={() => setImgQFile(null)}
            />
          )}

          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                handleSave();
              }
            }}
            placeholder={t("collection_detail.question_placeholder")}
            rows={isDoc ? 3 : 4}
            autoFocus
            className="w-full h-[20vh] sm:h-auto border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-teal-400 resize-y bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 leading-relaxed"
          />
        </div>
      </div>
      {/* Answer */}
      <div className="border border-gray-200 dark:border-gray-600 rounded-xl p-1 border-l-[5px] border-l-violet-500 dark:border-l-violet-500">
        <div className="flex items-center justify-between mb-1 ">
          <label className="text-xs text-gray-400">{t("collection_detail.answer_label")}</label>

          <div className="flex items-center gap-1">
            <TranslateButton
              sourceText={question}
              srcLang={questionLang}
              tgtLang={answerLang}
              onResult={setAnswer}
              onError={(m) => toast.error(m)}
            />

            <VoiceInputButton
              onResult={setAnswer}
              defaultLang={initALang}
              onLangChange={setAnswerLang}
              speakText={answer}
            />
          </div>
        </div>

        <div className={`flex gap-2 ${isDoc ? "flex-col" : "flex-row"}`}>
          {!isDoc && (
            <ImageUploadField
              collectionId={collectionId}
              file={imgAFile}
              onFileChange={setImgAFile}
              onClear={() => setImgAFile(null)}
            />
          )}

          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                handleSave();
              }
            }}
            placeholder={t("collection_detail.answer_placeholder")}
            rows={isDoc ? 7 : 4}
            className="w-full h-[45vh] sm:h-auto border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-violet-400 resize-y bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 leading-relaxed"
          />
        </div>
      </div>
      {/* Note */}
      <div>
        <label className="text-xs text-gray-400 block mb-1">{t("collection_detail.note_label")}</label>

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("collection_detail.note_placeholder")}
          className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border-l-[5px] border-l-orange-400 dark:border-l-orange-400"
        />
      </div>
    </>
  );
  return (
    <>
      {/* Desktop */}
      <div className="hidden sm:flex flex-col gap-3  border-[5px] border-indigo-300 dark:border-indigo-700 rounded-lg p-4 mb-4">
        {bodyAdd}
        {/* Actions */}
        <div className="flex gap-3 justify-center sm:justify-end">
          <Button
            variant="secondary"
            className="flex-1 sm:flex-none py-3 sm:py-1.5 text-base sm:text-sm px-6 sm:px-3"
            onClick={onDone}>
            {t("collection_detail.cancel_btn")}
          </Button>
          <Button
            className="flex-1 sm:flex-none py-3 sm:py-1.5 text-base sm:text-sm px-6 sm:px-3"
            onClick={handleSave}
            loading={isPending}
            disabled={!question.trim() || !answer.trim()}>
            {t("collection_detail.add_card_btn")}
          </Button>
        </div>
      </div>
      {/* Mobile */}
      <div className="flex sm:hidden flex-col gap-3 p-4 mb-4 absolute top-0 left-0 h-[100vh] w-[100vw] z-[54] bg-white dark:bg-slate-900 shadow-xl w-full flex flex-col rounded-none  mx-0 h-dvh ">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          {t("collection_detail.add_card_btn")}{" "}
        </h2>{" "}
        {bodyAdd}
        {/* Actions */}
        <div className="flex justify-center fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-gray-800 border-t border-gray-200 flex-row dark:border-gray-700">
          <Button variant="secondary" className="flex-1 rounded-none py-3 text-base px-6" onClick={onDone}>
            {t("collection_detail.cancel_btn")}
          </Button>
          <Button
            className="flex-1 py-3 rounded-none text-base  px-6"
            onClick={handleSave}
            loading={isPending}
            disabled={!question.trim() || !answer.trim()}>
            {t("collection_detail.add_card_btn")}
          </Button>
        </div>
      </div>
    </>
  );
}
// ── Card item ───────────────────────────────────────────────────────

function highlightNote(note: string, question: string, answer: string) {
  const terms = [question, answer].map((t) => t.trim()).filter(Boolean);
  if (!terms.length) return <>{note}</>;
  const pattern = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const parts = note.split(pattern);
  return (
    <>
      {parts.map((part, i) =>
        pattern.test(part) ? (
          <strong className="underline" key={i}>
            {part}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

function ratingBorderClass(rate?: number): string {
  switch (rate) {
    case 5:
      return "border-l-[5px] border-l-green-500 dark:border-l-green-500";
    case 4:
      return "border-l-[5px] border-l-green-300 dark:border-l-green-300";
    case 3:
      return "border-l-[5px] border-l-amber-400 dark:border-l-amber-400";
    case 2:
      return "border-l-[5px] border-l-sky-300 dark:border-l-sky-300";
    case 1:
      return "border-l-[5px] border-l-violet-400 dark:border-l-violet-400";
    default:
      return "border-l-[5px] border-l-gray-200 dark:border-l-gray-200";
  }
}
function cardNoteClass(rate?: number): string {
  switch (rate) {
    case 5:
      return "bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300 ";
    case 4:
      return "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300 ";
    case 3:
      return "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 ";
    case 2:
      return "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300";
    case 1:
      return "bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-900/50 dark:hover:bg-slate-900 dark:text-slate-300";
  }
}
function CardListRow({
  card,
  collectionId,
  index,
  onView,
  onDelete,
  layout,
  compact = true,
}: {
  card: Content;
  collectionId: number;
  index: number;
  onView: (card: Content, mode: "flashcard" | "document") => void;
  onDelete: (id: number) => void;
  layout?: "standard" | "document";
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [rowMenuOpen, setRowMenuOpen] = useState(false);
  const rowMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rowMenuOpen) return;
    function handleClick(e: MouseEvent) {
      if (rowMenuRef.current && !rowMenuRef.current.contains(e.target as Node)) {
        setRowMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [rowMenuOpen]);

  return (
    <>
      <EditCardModal
        card={card}
        collectionId={collectionId}
        open={editing}
        onClose={() => setEditing(false)}
        layout={layout}
      />
      <div
        onClick={() => onView(card, "document")}
        className={`sm:w-[75vw] sm:m-auto sm:max-w-full group bg-white dark:bg-gray-800 px-4 py-2.5 flex   ${layout === "standard" ? "items-start gap-3" : "flex-col gap-0 items-end"} hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer ${ratingBorderClass(card.rate)}`}>
        <div className="flex items-start gap-3 flex-1 min-w-0 ">
          <span className="text-xs text-gray-300 dark:text-gray-600 font-mono mt-0.5 w-5 shrink-0 text-right">
            {index}
          </span>
          <div className="flex sm:flex-1 flex-col sm:flex-row min-w-0 sm:grid sm:grid-cols-2 gap-x-4 gap-y-0.5">
            <span
              className={`text-sm text-gray-900 dark:text-gray-100${compact ? " truncate" : " whitespace-pre-wrap"}`}>
              {card.question}
            </span>
            <span
              className={`text-sm text-gray-600 dark:text-gray-300 ps-3 italic ${compact ? " truncate" : " whitespace-pre-wrap"}`}>
              {card.answer}
            </span>
            {card.note && (
              <span
                className={`sm:col-span-2 text-xs w-fit max-w-full ms-5 italic ${cardNoteClass(card.rate)} ${compact ? " truncate" : " whitespace-pre-wrap"}`}>
                {highlightNote(card.note, card.question, card.answer)}
              </span>
            )}
          </div>
        </div>
        {/* Desktop: hover buttons */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="hidden sm:flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            onClick={() => onView(card, "document")}
            className="text-xs text-gray-400 hover:text-indigo-600 transition-colors px-2 py-1 border border-gray-200 hover:border-indigo-400 rounded bg-gray-50 hover:bg-indigo-50 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-indigo-900/30 dark:hover:border-indigo-500">
            {t("collection_detail.view_btn")}
          </button>
          <button
            onClick={() => onView(card, "flashcard")}
            className="text-xs text-gray-400 hover:text-indigo-600 transition-colors px-2 py-1 border border-gray-200 hover:border-indigo-400 rounded bg-gray-50 hover:bg-indigo-50 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-indigo-900/30 dark:hover:border-indigo-500">
            {t("collection_detail.view_flash_btn")}
          </button>
          <button
            onClick={() => setEditing(true)}
            className="text-xs text-indigo-400 hover:text-indigo-600 transition-colors px-2 py-1 border border-indigo-200 hover:border-indigo-400 rounded bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/20 dark:border-indigo-700 dark:hover:bg-indigo-900/40">
            {t("collection_detail.edit_btn")}
          </button>
          <button
            onClick={() => onDelete(card.id)}
            title={t("collection_detail.delete_btn")}
            className="p-1.5 rounded text-red-400 hover:text-red-600 border border-red-200 hover:border-red-400 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:border-red-700 dark:hover:bg-red-900/40 transition-colors">
            <IoTrashBinOutline className="text-base" />
          </button>
        </div>
        {/* Mobile: ··· kebab menu */}
        <div onClick={(e) => e.stopPropagation()} className="relative sm:hidden shrink-0" ref={rowMenuRef}>
          <button
            onClick={() => setRowMenuOpen((v) => !v)}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-sm leading-none">
            •••
          </button>
          {rowMenuOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg min-w-[140px] py-1">
              <button
                onClick={() => {
                  setRowMenuOpen(false);
                  onView(card, "document");
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                {t("collection_detail.view_btn")}
              </button>
              <button
                onClick={() => {
                  setRowMenuOpen(false);
                  onView(card, "flashcard");
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                {t("collection_detail.view_flash_btn")}
              </button>
              <button
                onClick={() => {
                  setRowMenuOpen(false);
                  setEditing(true);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                {t("collection_detail.edit_btn")}
              </button>
              <div className="border-t border-gray-100 dark:border-gray-700 my-0.5" />
              <button
                onClick={() => {
                  setRowMenuOpen(false);
                  onDelete(card.id);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                {t("collection_detail.delete_btn")}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function CardItem({
  card,
  collectionId,
  onView,
  onDelete,
  layout,
}: {
  card: Content;
  collectionId: number;
  onView: (card: Content, mode: "flashcard" | "document") => void;
  onDelete: (id: number) => void;
  layout?: "standard" | "document";
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const editCard = useEditCard();
  const [editing, setEditing] = useState(false);
  const [hoverRate, setHoverRate] = useState(0);

  const displayRate = hoverRate || card.rate || 0;

  function handleRate(star: number) {
    const newRate = card.rate === star ? 0 : star;
    editCard.mutate(
      {
        collectionId,
        data: {
          id: card.id,
          question: card.question,
          answer: card.answer,
          note: card.note,
          rate: newRate,
          imgQ: card.imgQ,
          imgA: card.imgA,
        },
      },
      { onError: () => toast.error(t("collection_detail.rating_update_error")) },
    );
  }

  return (
    <>
      <EditCardModal
        card={card}
        collectionId={collectionId}
        open={editing}
        onClose={() => setEditing(false)}
        layout={layout}
      />
      {/* <div className="bg-gray-100 dark:bg-gray-900 flex align-center justify-center p-2 rounded-lg"> */}
      <div
        // onClick={() => onView(card)}
        className={`justify-start bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg p-4 flex flex-col gap-3 hover:border-indigo-200 dark:hover:border-indigo-700 transition-colors group cursor-pointer ${ratingBorderClass(card.rate)}`}>
        <div className="sm:flex sm:items-start sm:gap-3">
          <div className="sm:flex-1 sm:min-w-0">
            <p className="text-xs text-gray-400 mb-1">{t("collection_detail.question_label")}</p>
            <p className="font-medium text-gray-900 dark:text-gray-100 whitespace-pre-line">{card.question}</p>
          </div>
          {card.imgQ && card.imgQ !== "null" && card.imgQ !== "" ? (
            <div className="sm:shrink-0 sm:w-32">
              <CardImg filename={card.imgQ} collectionId={collectionId} alt="question" />
            </div>
          ) : null}
        </div>
        <div className="border-t border-gray-100 dark:border-gray-700" />
        <div className="sm:flex sm:items-start sm:gap-3">
          <div className="sm:flex-1 sm:min-w-0">
            <p className="text-xs text-gray-400 mb-1">{t("collection_detail.answer_label")}</p>
            <p className="text-gray-800 dark:text-gray-200 whitespace-pre-line">{card.answer}</p>
          </div>
          {card.imgA && card.imgA !== "null" && card.imgA !== "" ? (
            <div className="sm:shrink-0 sm:w-32">
              <CardImg filename={card.imgA} collectionId={collectionId} alt="answer" />
            </div>
          ) : null}
        </div>
        {card.note && (
          <p className="text-xs text-gray-400 italic">{highlightNote(card.note, card.question, card.answer)}</p>
        )}
        <div className="flex items-center justify-between mt-auto">
          <div onClick={(e) => e.stopPropagation()} className="flex gap-0.5" onMouseLeave={() => setHoverRate(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => handleRate(star)}
                onMouseEnter={() => setHoverRate(star)}
                disabled={editCard.isPending}
                className={`text-base leading-none transition-colors disabled:opacity-40 ${
                  star <= displayRate ? "text-yellow-400" : "text-gray-200 dark:text-gray-600 hover:text-yellow-300"
                }`}>
                ★
              </button>
            ))}
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => onView(card, "flashcard")}
              className="text-xs text-gray-400 hover:text-indigo-600 transition-colors px-2 py-1 -my-1 border border-gray-200 hover:border-indigo-400 rounded bg-gray-50 hover:bg-indigo-50 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-indigo-900/30 dark:hover:border-indigo-500">
              {t("collection_detail.view_flash_btn")}
            </button>
            <button
              onClick={() => onView(card, "document")}
              className="text-xs text-gray-400 hover:text-indigo-600 transition-colors px-2 py-1 -my-1 border border-gray-200 hover:border-indigo-400 rounded bg-gray-50 hover:bg-indigo-50 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-indigo-900/30 dark:hover:border-indigo-500">
              {t("collection_detail.view_btn")}
            </button>
            <button
              onClick={() => setEditing(true)}
              className="text-xs text-indigo-400 hover:text-indigo-600 transition-colors px-2 py-1 -my-1 border border-indigo-200 hover:border-indigo-400 rounded bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/20 dark:border-indigo-700 dark:hover:bg-indigo-900/40">
              {t("collection_detail.edit_btn")}
            </button>
            <button
              onClick={() => onDelete(card.id)}
              className="text-xs text-red-400 hover:text-red-600 transition-colors px-2 py-1 -my-1 border border-red-200 hover:border-red-400 rounded bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:border-red-700 dark:hover:bg-red-900/40">
              {t("collection_detail.delete_btn")}
            </button>
          </div>
        </div>
      </div>
      {/* </div> */}
    </>
  );
}

// ── Compact card item ───────────────────────────────────────────────

function CardItemCompact({
  card,
  collectionId,
  onView,
  onDelete,
  layout,
}: {
  card: Content;
  collectionId: number;
  onView: (card: Content, mode: "flashcard" | "document") => void;
  onDelete: (id: number) => void;
  layout?: "standard" | "document";
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const editCard = useEditCard();
  const [editing, setEditing] = useState(false);
  const [hoverRate, setHoverRate] = useState(0);

  const displayRate = hoverRate || card.rate || 0;

  function handleRate(star: number) {
    const newRate = card.rate === star ? 0 : star;
    editCard.mutate(
      {
        collectionId,
        data: {
          id: card.id,
          question: card.question,
          answer: card.answer,
          note: card.note,
          rate: newRate,
          imgQ: card.imgQ,
          imgA: card.imgA,
        },
      },
      { onError: () => toast.error(t("collection_detail.rating_update_error")) },
    );
  }

  return (
    <>
      <EditCardModal
        card={card}
        collectionId={collectionId}
        open={editing}
        onClose={() => setEditing(false)}
        layout={layout}
      />
      <div
        // onClick={() => onView(card)}
        className={`relative justify-between bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg p-3 flex flex-col gap-2 hover:border-indigo-200 dark:hover:border-indigo-700 transition-colors group cursor-pointer ${ratingBorderClass(card.rate)}`}>
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => onView(card, "flashcard")}
            className="text-xs text-gray-400 hover:text-indigo-600 transition-colors px-2 py-0.5 border border-gray-200 hover:border-indigo-400 rounded bg-gray-50 hover:bg-indigo-50 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-indigo-900/30 dark:hover:border-indigo-500">
            {t("collection_detail.view_flash_btn")}
          </button>
        </div>
        <div className="sm:flex sm:items-start sm:gap-2">
          <div className="sm:flex-1 sm:min-w-0">
            <p className="text-xs text-gray-400 mb-0.5">{t("collection_detail.question_label")}</p>
            <p className="font-medium text-sm text-gray-900 dark:text-gray-100 line-clamp-2 whitespace-pre-line min-h-[2.625rem]">
              {card.question}
            </p>
          </div>
          {card.note && (
            <p
              className={`absolute top-1 right-1 py-1 px-3  rounded-lg text-xs transition-all truncate max-w-[45%] hover:max-w-full hover:whitespace-normal hover:shadow-md cursor-pointer  hover:top-0 hover:right-0  hover:border hover:border-indigo-200 dark:hover:border-indigo-700 hover:text-lg ${cardNoteClass(card.rate)}`}>
              {highlightNote(card.note, card.question, card.answer)}
            </p>
          )}
          {card.imgQ && card.imgQ !== "null" && card.imgQ !== "" ? (
            <div className="mt-1 sm:mt-0 sm:shrink-0 sm:w-20">
              <CardImg filename={card.imgQ} collectionId={collectionId} alt="question" />
            </div>
          ) : null}
        </div>
        <div className="border-t border-gray-100 dark:border-gray-700" />
        <div className="sm:flex sm:items-start sm:gap-2">
          <div className="sm:flex-1 sm:min-w-0">
            <p className="text-xs text-gray-400 mb-0.5">{t("collection_detail.answer_label")}</p>
            <p className="p-1 text-sm text-gray-800 dark:text-gray-200 line-clamp-2 whitespace-pre-line min-h-[2.625rem]">
              {card.answer}
            </p>
          </div>
          {card.imgA && card.imgA !== "null" && card.imgA !== "" ? (
            <div className="mt-1 sm:mt-0 sm:shrink-0 sm:w-20">
              <CardImg filename={card.imgA} collectionId={collectionId} alt="answer" />
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between">
          <div onClick={(e) => e.stopPropagation()} className="flex gap-0.5" onMouseLeave={() => setHoverRate(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => handleRate(star)}
                onMouseEnter={() => setHoverRate(star)}
                disabled={editCard.isPending}
                className={`text-base leading-none transition-colors disabled:opacity-40 ${
                  star <= displayRate ? "text-yellow-400" : "text-gray-200 dark:text-gray-600 hover:text-yellow-300"
                }`}>
                ★
              </button>
            ))}
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => onDelete(card.id)}
              className="text-xs text-red-400 hover:text-red-600 transition-colors px-2 py-1 -my-1 border border-red-200 hover:border-red-400 rounded bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:border-red-700 dark:hover:bg-red-900/40">
              {t("collection_detail.delete_btn")}
            </button>
            <button
              onClick={() => setEditing(true)}
              className="text-xs text-indigo-400 hover:text-indigo-600 transition-colors px-2 py-1 -my-1 border border-indigo-200 hover:border-indigo-400 rounded bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/20 dark:border-indigo-700 dark:hover:bg-indigo-900/40">
              {t("collection_detail.edit_btn")}
            </button>
            <button
              onClick={() => onView(card, "document")}
              className="text-xs text-gray-400 hover:text-indigo-600 transition-colors px-2 py-1 -my-1 border border-gray-200 hover:border-indigo-400 rounded bg-gray-50 hover:bg-indigo-50 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-indigo-900/30 dark:hover:border-indigo-500">
              {t("collection_detail.view_btn")}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Skeleton ────────────────────────────────────────────────────────

function CardSkeleton() {
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 animate-pulse">
      <div className="h-3 w-16 bg-gray-200 dark:bg-gray-700 rounded mb-2" />
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 mb-4" />
      <div className="border-t border-gray-100 dark:border-gray-700 mb-3" />
      <div className="h-3 w-16 bg-gray-100 dark:bg-gray-700 rounded mb-2" />
      <div className="h-4 bg-gray-100 dark:bg-gray-700 rounded w-1/2" />
    </div>
  );
}

// ── Main page ───────────────────────────────────────────────────────

export function CollectionDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const collectionId = Number(id);
  const toast = useToast();
  const trackVisit = useRecentCollectionsStore((s) => s.trackVisit);

  const { data: rawData, isLoading, isError } = useCollectionWithContent(collectionId);

  useEffect(() => {
    if (collectionId) trackVisit(collectionId);
  }, [collectionId]); // eslint-disable-line react-hooks/exhaustive-deps
  const deleteCard = useDeleteCard();
  const toggleFavorite = useToggleFavorite();
  const togglePublic = useTogglePublic();
  const deleteCollection = useDeleteCollection();
  const deleteAllCards = useDeleteAllCards();

  const [search, setSearch] = useState((location.state as { cardSearch?: string } | null)?.cardSearch ?? "");
  const [displayMode, setDisplayMode] = useState<"cards" | "list">("cards");
  const [compact, setCompact] = useState(true);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [sortField, setSortField] = useState<"question" | "answer" | "note" | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [addingCard, setAddingCard] = useState(false);
  const [viewCard, setViewCard] = useState<{ card: Content; mode: "flashcard" | "document" } | null>(null);
  function handleViewCard(card: Content, mode: "flashcard" | "document") {
    setViewCard({ card, mode });
  }
  const [pasteOpen, setPasteOpen] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);
  const [reorgMode, setReorgMode] = useState(false);
  const [editingTags, setEditingTags] = useState(false);
  const [editedTagIds, setEditedTagIds] = useState<number[] | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [addCardDropdownOpen, setAddCardDropdownOpen] = useState(false);
  const [editDropdownOpen, setEditDropdownOpen] = useState(false);
  const [rateFilter, setRateFilter] = useState<RateFilter>(null);
  const tagPopoverMobileRef = useRef<HTMLDivElement>(null);
  const tagPopoverDesktopRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const addCardDropdownRef = useRef<HTMLDivElement>(null);
  const editDropdownRef = useRef<HTMLDivElement>(null);

  const compactMenuRef = useRef<HTMLDivElement>(null);

  const setCollectionTags = useSetCollectionTags();
  const { data: collectionTags = [] } = useQuery({
    queryKey: ["collection-tags", "collection", collectionId],
    queryFn: () => collectionTagsApi.getByCollection(collectionId),
    enabled: !!collectionId,
  });

  const serverTagIds = useMemo(() => collectionTags.map((t) => t.id), [collectionTags]);
  const pendingTagIds = editedTagIds ?? serverTagIds;

  useEffect(() => {
    if (!editingTags) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as Node;
      const inMobile = tagPopoverMobileRef.current?.contains(target);
      const inDesktop = tagPopoverDesktopRef.current?.contains(target);
      if (!inMobile && !inDesktop) {
        setEditingTags(false);
        setEditedTagIds(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [editingTags, collectionTags]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handleClick(e: MouseEvent) {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!sortMenuOpen) return;
    function handleClick(e: MouseEvent) {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [sortMenuOpen]);

  useEffect(() => {
    if (!compactMenuOpen) return;
    function handleClick(e: MouseEvent) {
      if (compactMenuRef.current && !compactMenuRef.current.contains(e.target as Node)) {
        setCompactMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [compactMenuOpen]);

  useEffect(() => {
    if (!addCardDropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (addCardDropdownRef.current && !addCardDropdownRef.current.contains(e.target as Node)) {
        setAddCardDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [addCardDropdownOpen]);

  useEffect(() => {
    if (!editDropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (editDropdownRef.current && !editDropdownRef.current.contains(e.target as Node)) {
        setEditDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [editDropdownOpen]);

  const parsed = rawData as unknown as CollectionContentResponse[] | undefined;
  const collectionData = parsed?.[0];
  const collection = collectionData?.collection;
  const cards: Content[] = collectionData?.content ?? [];

  const filtered = cards.filter((c) => {
    const matchesSearch =
      c.question?.toLowerCase().includes(search.toLowerCase()) ||
      c.answer?.toLowerCase().includes(search.toLowerCase());
    const matchesRate =
      rateFilter === null ? true : rateFilter === "not5" ? (c.rate ?? 0) < 5 : (c.rate ?? 0) === rateFilter;
    return matchesSearch && matchesRate;
  });

  const sorted = sortField
    ? [...filtered].sort((a, b) => {
        const va = (a[sortField] ?? "").toLowerCase();
        const vb = (b[sortField] ?? "").toLowerCase();
        return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      })
    : filtered;

  function handleDelete(cardId: number) {
    if (!confirm(t("collection_detail.confirm_delete_card"))) return;
    deleteCard.mutate(
      { cardId, collectionId },
      { onError: () => toast.error(t("collection_detail.toast_delete_card_error")) },
    );
  }

  function handleDeleteAllCards() {
    if (!confirm(t("collection_detail.confirm_clear_cards", { count: cards.length, name: collection?.name }))) return;
    deleteAllCards.mutate(collectionId, {
      onSuccess: () => toast.success(t("collection_detail.toast_cards_cleared")),
      onError: () => toast.error(t("collection_detail.toast_cards_clear_error")),
    });
  }

  function handleDeleteCollection() {
    if (!confirm(t("collection_detail.confirm_delete_collection", { name: collection?.name }))) return;
    deleteCollection.mutate(collectionId, {
      onSuccess: () => {
        toast.success(t("collection_detail.toast_collection_deleted"));
        navigate("/library");
      },
      onError: () => toast.error(t("collection_detail.toast_collection_delete_error")),
    });
  }

  if (isError) {
    return (
      <div className="text-center py-16 text-red-500">
        <p>{t("collection_detail.load_error")}</p>
        <Button variant="secondary" size="sm" onClick={() => navigate(-1)} className="mt-4">
          {t("collection_detail.go_back")}
        </Button>
      </div>
    );
  }

  function handleExport() {
    const name = collection?.name ?? `collection_${collectionId}`;
    const rows = cards.map((c) => [c.question, c.answer, c.note ?? ""].join(";"));
    const blob = new Blob([rows.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (reorgMode) {
    return <Reorganizer cards={cards} collectionId={collectionId} onClose={() => setReorgMode(false)} />;
  }

  return (
    <div className="sm:pt-0">
      {/* ── Sticky header + action bar ── */}
      <div className="sticky top-0 sm:-top-6 z-20 bg-gray-50 dark:bg-gray-900 -mx-3 px-3 sm:-mx-6 sm:px-6 mb-2">
        <div className="mb-2 pt-3">
          {/* Title row */}
          <div className="flex items-center gap-3 mb-2 border-b border-gray-200 dark:border-gray-700 sm:border-none sm:mb-0">
            <button
              onClick={() => navigate(-1)}
              className="p-2 -ml-2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 shrink-0">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M11 5L2 12l9 7v-4h11V9H11V5z" />
              </svg>
            </button>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 min-w-0 truncate flex-1">
              {isLoading ? (
                <span className="inline-block h-6 w-48 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
              ) : (
                <Link
                  to={`/collections/${id}/edit`}
                  className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer">
                  {collection?.name ?? `Collection #${id}`}
                </Link>
              )}
            </h1>{" "}
            {/* ── Search — desktop only  ──*/}
            <div className="hidden sm:flex items-center gap-2 flex-wrap ml-8">
              {/* Search — desktop only */}
              {cards.length > 4 && (
                <input
                  type="search"
                  placeholder={t("collection_detail.search_placeholder")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="hidden sm:block flex-1 min-w-[300px] border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              )}{" "}
              {/* Actions + search + view toggle (sticky on mobile) */}
              {!isLoading && (
                //    {/* Desktop action buttons */}
                <div className="flex items-center gap-2 py-2 min-h-[54px]">
                  <div className="hidden sm:flex items-center gap-2 flex-wrap ml-6">
                    {/* Split button: left = Edit collection, right = dropdown */}
                    <Link to={`/collections/${id}/stats`} title={t("stats.title")}>
                      <Button className="rounded-lg" size="sm" variant="secondary">
                        <MdOutlineBarChart className="w-4 h-4 mr-1.5" />
                        {t("stats.title")}
                      </Button>
                    </Link>{" "}
                    <div className="relative flex" ref={editDropdownRef}>
                      <div className="flex">
                        <button
                          onClick={() => navigate(`/collections/${id}/edit`)}
                          className="inline-flex items-center px-3 py-1.5 text-sm font-medium bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors rounded-l-lg">
                          {t("collection_detail.edit_collection_btn")}
                        </button>
                        <button
                          onClick={() => setEditDropdownOpen((v) => !v)}
                          className="inline-flex items-center px-2 py-1.5 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-l-0 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors rounded-r-lg">
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                            <path
                              d="M2 4l4 4 4-4"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              fill="none"
                            />
                          </svg>
                        </button>
                        {/* ── DESKTOP Practice──*/}
                        <Link to={`/play/${id}`}>
                          <Button className="rounded-lg mx-2" size="sm">
                            <PiShootingStarThin className="w-4 h-4 mr-2" /> {t("collection_detail.practice_btn")}
                          </Button>
                        </Link>
                        {!addingCard && (
                          <>
                            {/* Split button: left = Add card, right = dropdown arrow */}
                            <div className="relative hidden sm:flex" ref={addCardDropdownRef}>
                              <div className="flex rounded-lg overflow-visible">
                                <button
                                  onClick={() => setAddingCard(true)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-colors rounded-l-lg border border-indigo-600">
                                  {t("collection_detail.add_card_btn_short")}
                                </button>
                                <button
                                  onClick={() => setAddCardDropdownOpen((v) => !v)}
                                  className="inline-flex items-center px-2 py-1.5 bg-indigo-600 text-white hover:bg-indigo-700 transition-colors rounded-r-lg border-l border-indigo-500">
                                  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                                    <path
                                      d="M2 4l4 4 4-4"
                                      stroke="currentColor"
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      fill="none"
                                    />
                                  </svg>
                                </button>
                              </div>
                              {addCardDropdownOpen && (
                                <div className="absolute left-0 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg min-w-[160px] py-1">
                                  <button
                                    onClick={() => {
                                      setAddCardDropdownOpen(false);
                                      setPasteOpen(true);
                                    }}
                                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                                    <MdContentPaste className="w-4 h-4 text-gray-400" />{" "}
                                    {t("collection_detail.paste_list_btn")}
                                  </button>
                                  <button
                                    onClick={() => {
                                      setAddCardDropdownOpen(false);
                                      setFileOpen(true);
                                    }}
                                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                                    <MdUpload className="w-4 h-4 text-gray-400" />{" "}
                                    {t("collection_detail.import_file_btn")}
                                  </button>
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                      {editDropdownOpen && !isLoading && (
                        <div className="absolute left-0 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg min-w-[170px] py-1">
                          {cards.length > 0 && (
                            <button
                              onClick={() => {
                                setEditDropdownOpen(false);
                                setReorgMode(true);
                              }}
                              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                              <MdSwapVert className="w-4 h-4 text-gray-400" /> {t("collection_detail.reorganize_btn")}
                            </button>
                          )}
                          {cards.length > 0 && (
                            <button
                              onClick={() => {
                                setEditDropdownOpen(false);
                                handleExport();
                              }}
                              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                              <MdDownload className="w-4 h-4 text-gray-400" /> {t("collection_detail.export_btn")}
                            </button>
                          )}
                          <div className="border-t border-gray-100 dark:border-gray-700 my-0.5" />
                          {cards.length > 0 && (
                            <button
                              onClick={() => {
                                setEditDropdownOpen(false);
                                handleDeleteAllCards();
                              }}
                              disabled={deleteAllCards.isPending}
                              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-40">
                              <MdDeleteSweep className="w-4 h-4 text-red-300" />{" "}
                              {t("collection_detail.clear_cards_btn")}
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setEditDropdownOpen(false);
                              handleDeleteCollection();
                            }}
                            disabled={deleteCollection.isPending}
                            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-40">
                            <IoTrashBinOutline className="w-4 h-4 text-red-300" />
                            {t("collection_detail.delete_btn_short")}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {/* Search — mobile only */}
                  {cards.length > 4 && (
                    <input
                      type="search"
                      placeholder="Search cards..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="sm:hidden ml-12 flex-1 min-w-0 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                  )}
                </div>
              )}{" "}
            </div>
            {/* menu... button — mobile only */}
            <div className="relative sm:hidden" ref={mobileMenuRef}>
              <button
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-base leading-none">
                •••
              </button>
              {mobileMenuOpen && (
                <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg min-w-[250px] py-1.5">
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate(`/collections/${id}/edit`);
                    }}
                    className="flex items-center gap-2 w-full px-5 py-3 text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    <MdOutlineEdit className="w-6 h-6 text-gray-400" /> {t("collection_detail.edit_collection_btn")}
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate(`/collections/${id}/stats`);
                    }}
                    className="flex items-center gap-2 w-full px-5 py-3 text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    <MdOutlineBarChart className="w-6 h-6 text-gray-400" />
                    {t("stats.title")}
                  </button>
                  {cards.length > 1 && (
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setReorgMode(true);
                      }}
                      className="flex items-center gap-2 w-full px-5 py-3 text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      <MdSwapVert className="w-6 h-6 text-gray-400" /> {t("collection_detail.reorganize_btn")}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setPasteOpen(true);
                    }}
                    className="flex items-center gap-2 w-full px-5 py-3 text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    <MdContentPaste className="w-6 h-6 text-gray-400" /> {t("collection_detail.paste_list_btn")}
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setFileOpen(true);
                    }}
                    className="flex items-center gap-2 w-full px-5 py-3 text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    <MdUpload className="w-6 h-6 text-gray-400" /> {t("collection_detail.import_file_btn")}
                  </button>
                  {cards.length > 0 && (
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleExport();
                      }}
                      className="flex items-center gap-2 w-full px-5 py-3 text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      <MdDownload className="w-6 h-6 text-gray-400" /> {t("collection_detail.export_cards_btn")}
                    </button>
                  )}
                  <div className="border-t border-gray-100 dark:border-gray-700 my-1" />
                  {cards.length > 0 && (
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleDeleteAllCards();
                      }}
                      disabled={deleteAllCards.isPending}
                      className="flex items-center gap-2 w-full px-5 py-3 text-base text-red-400 hover:bg-red-50 transition-colors disabled:opacity-40">
                      <MdDeleteSweep className="w-6 h-6 text-red-300" /> {t("collection_detail.clear_cards_btn")}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleDeleteCollection();
                    }}
                    disabled={deleteCollection.isPending}
                    className="flex items-center gap-2 w-full px-5 py-3 text-base text-red-400 hover:bg-red-50 transition-colors disabled:opacity-40">
                    <IoTrashBinOutline className="w-6 h-6 text-red-300" />
                    {t("collection_detail.delete_collection_btn")}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Meta row— desktop only (sm and above) */}
          {!isLoading && (
            <div className="hidden sm:flex gap-3 mb-2 text-sm text-gray-400">
              <div className="flex items-center flex-rows gap-1.5 justify-center">
                <span className="px-1.5 py-0.5 rounded-full pl-3  bg-stone-100 dark:bg-stone-700/30 border border border-stone-200 dark:border-stone-700">
                  • {t("collection_detail.card", { count: cards.length })}
                </span>

                {collection?.category && (
                  <span className="px-1.5 py-0.5 rounded-full pl-3  bg-stone-100 dark:bg-stone-700/30 border border border-stone-200 dark:border-stone-700">
                    📁{" "}
                    {typeof collection.category === "object"
                      ? (collection.category as Category).name
                      : (collection.category as unknown as string)}
                  </span>
                )}
              </div>
              <div className="border-l ps-3 flex flex-rows gap-1.5 justify-center items-center">
                <button
                  onClick={() =>
                    toggleFavorite.mutate(
                      { id: collectionId, isFavorite: !collection?.isFavorite },
                      { onError: () => toast.error(t("collection_detail.toast_fav_error")) },
                    )
                  }
                  disabled={toggleFavorite.isPending}
                  title={
                    collection?.isFavorite
                      ? t("collection_detail.fav_remove_title")
                      : t("collection_detail.fav_add_title")
                  }
                  className={`px-1.5 py-0.5 rounded-full pl-3 transition-colors disabled:opacity-40 
                    bg-amber-50 dark:bg-amber-900/30 border border border-amber-200 dark:border-amber-700
                    ${
                      collection?.isFavorite
                        ? "text-rose-400 hover:text-rose-300"
                        : "text-gray-300 dark:text-gray-600 hover:text-rose-400"
                    }`}>
                  ♥ {collection?.isFavorite ? t("collection_detail.fav_label") : t("collection_detail.fav_add_label")}
                </button>
                <button
                  onClick={() =>
                    togglePublic.mutate(
                      { id: collectionId, isPublic: !collection?.isPublic },
                      { onError: () => toast.error(t("collection_detail.toast_visibility_error")) },
                    )
                  }
                  disabled={togglePublic.isPending}
                  title={
                    collection?.isPublic
                      ? t("collection_detail.make_private_title")
                      : t("collection_detail.make_public_title")
                  }
                  className={`px-1.5 py-0.5 rounded-full  border-l
                    bg-amber-50 dark:bg-amber-900/30 border border border-amber-200 dark:border-amber-700
                    pl-3 transition-colors disabled:opacity-40 ${
                      collection?.isPublic
                        ? "text-green-500 hover:text-red-400"
                        : "text-gray-300 dark:text-gray-600 hover:text-green-500"
                    }`}>
                  {collection?.isPublic
                    ? `🔓 ${t("collection_detail.public_label")}`
                    : `🔒 ${t("collection_detail.private_label")}`}
                </button>
                {collection?.layout === "document" && (
                  <span className="border-l border-gray-200 dark:border-gray-700 pl-3 text-teal-600 dark:text-teal-400 text-sm">
                    📄 {t("collection_detail.layout_document_badge")}
                  </span>
                )}
              </div>
              {/* Tags */}
              <div
                className="border-l ms-3 flex border-gray-200 dark:border-gray-700 pl-3 relative"
                ref={tagPopoverDesktopRef}>
                <div className="flex items-center gap-2 flex-wrap ">
                  {collectionTags.length > 0 ? (
                    <>
                      {collectionTags.map((tag) => (
                        <span
                          key={tag.id}
                          className="text-xs px-3 bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-700 px-1.5 py-0.5 rounded-full">
                          🏷️{tag.name}
                        </span>
                      ))}{" "}
                      <button
                        onClick={() => setEditingTags(true)}
                        title={t("collection_detail.edit_tags_title")}
                        className="text-xs text-gray-400 hover:text-indigo-600 transition-colors">
                        ✏️
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setEditingTags(true)}
                      title={t("collection_detail.edit_tags_title")}
                      className="text-xs bg-stone-100 dark:bg-stone-700/30 border border border-stone-200 dark:border-stone-700 px-1.5 py-0.5 rounded-full hover:text-indigo-600 transition-colors">
                      + {t("collection_detail.no_tags")}
                    </button>
                  )}
                </div>
                {editingTags && (
                  <div className="absolute left-0 top-6 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg p-4 min-w-[280px] max-w-sm">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                        {t("collection_detail.edit_tags_heading")}
                      </span>
                      <button
                        onClick={() => {
                          setEditingTags(false);
                          setEditedTagIds(null);
                        }}
                        className="text-gray-400 hover:text-gray-600 text-lg leading-none">
                        ×
                      </button>
                    </div>
                    <TagSelect value={pendingTagIds} onChange={setEditedTagIds} />
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() =>
                          setCollectionTags.mutate(
                            { collectionId, tagIds: pendingTagIds },
                            {
                              onSuccess: () => {
                                toast.success(t("collection_detail.toast_tags_updated"));
                                setEditingTags(false);
                              },
                              onError: () => toast.error(t("collection_detail.toast_tags_error")),
                            },
                          )
                        }
                        disabled={setCollectionTags.isPending}
                        className="text-xs px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                        {t("collection_detail.save_btn")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        {/* Actions + search + view toggle (sticky on mobile) */}

        {/* Progress bar + controls */}
        {!isLoading && cards.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-4">
            <div className="flex items-center justify-end gap-2 shrink-0 sm:order-last">
              {/* Sort button */}
              <div className="relative" ref={sortMenuRef}>
                <button
                  onClick={() => setSortMenuOpen((v) => !v)}
                  title="Sort cards"
                  className={`flex items-center text-[18px] sm:text-[14px] gap-1 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                    sortField
                      ? "border-indigo-300 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400"
                      : "border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
                  }`}>
                  {sortDir === null ? (
                    <MdOutlineSortByAlpha className="text-[18px] sm:text-[14px]" />
                  ) : sortDir === "asc" ? (
                    <RiSortAlphabetAsc className="text-[18px] sm:text-[14px]" />
                  ) : (
                    <RiSortAlphabetDesc className="text-[18px] sm:text-[14px]" />
                  )}
                  {sortField ? (
                    <span>{sortField === "question" ? "Q" : sortField === "answer" ? "A" : "N"} </span>
                  ) : (
                    <span className="hidden lg:inline">{t("collection_detail.sort_btn")}</span>
                  )}
                </button>
                {sortMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg min-w-[160px] py-1">
                    {(["question", "answer", "note"] as const).map((field) => (
                      <button
                        key={field}
                        onClick={() => {
                          setSortField(field);
                          setSortMenuOpen(false);
                        }}
                        className={`flex items-center justify-between w-full px-3 py-2 text-sm transition-colors ${
                          sortField === field
                            ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                            : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                        }`}>
                        <span className="capitalize">{t(`collection_detail.sort_${field}`)}</span>
                        {sortField === field && <span className="text-xs">{sortDir === "asc" ? "↑" : "↓"}</span>}
                      </button>
                    ))}
                    <div className="border-t border-gray-100 dark:border-gray-700 my-0.5" />
                    <button
                      onClick={() => {
                        setSortDir("asc");
                        setSortMenuOpen(false);
                      }}
                      className={`flex items-center gap-2 w-full px-3 py-2 text-sm transition-colors ${
                        sortDir === "asc"
                          ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                          : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                      }`}>
                      <RiSortAlphabetAsc className="text-lg" /> {t("collection_detail.sort_asc")}
                    </button>
                    <button
                      onClick={() => {
                        setSortDir("desc");
                        setSortMenuOpen(false);
                      }}
                      className={`flex items-center gap-2 w-full px-3 py-2 text-sm transition-colors ${
                        sortDir === "desc"
                          ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                          : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                      }`}>
                      <RiSortAlphabetDesc className="text-lg" /> {t("collection_detail.sort_desc")}
                    </button>
                    {sortField && (
                      <>
                        <div className="border-t border-gray-100 dark:border-gray-700 my-0.5" />
                        <button
                          onClick={() => {
                            setSortField(null);
                            setSortMenuOpen(false);
                          }}
                          className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                          {t("collection_detail.sort_clear")}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
              {/* Rate filter button */}
              <DifficultyFilter value={rateFilter} onChange={setRateFilter} />

              <button
                onClick={() => setDisplayMode((prev) => (prev === "list" ? "cards" : "list"))}
                title={t("collection_detail.view_list") + "/" + t("collection_detail.view_cards")}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                <span className="relative shrink-0">
                  <BsGridFill
                    className={`text-[18px] sm:text-[14px] ${displayMode !== "list" ? "text-indigo-600 dark:text-indigo-400" : "text-gray-600 dark:text-gray-300"}`}
                  />
                </span>
              </button>

              <button
                onClick={() => setCompact((prev) => !prev)}
                title={t("collection_detail.view_list") + "/" + t("collection_detail.view_cards")}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                <span className="relative shrink-0">
                  <LuWrapText
                    className={`text-[18px] sm:text-[14px] ${!compact ? "text-indigo-600 dark:text-indigo-400" : "text-gray-600 dark:text-gray-500"}`}
                  />
                </span>
              </button>
            </div>
            <CollectionProgressBar
              stats={collection?.stats}
              variant="compact"
              size="md"
              className="sm:flex-1 min-w-0"
            />
          </div>
        )}
      </div>

      {/* Inline add form */}
      {addingCard && (
        <AddCardForm collectionId={collectionId} onDone={() => setAddingCard(false)} layout={collection?.layout} />
      )}

      {/* Loading */}
      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-3 2xl:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && cards.length === 0 && !addingCard && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-4">{t("collection_detail.empty_title")}</p>
          <div className="flex gap-2 justify-center flex-wrap">
            <Button size="sm" onClick={() => setAddingCard(true)}>
              {t("collection_detail.add_card_btn")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPasteOpen(true)}>
              {t("collection_detail.paste_list_btn")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setFileOpen(true)}>
              {t("collection_detail.import_file_btn")}
            </Button>
          </div>
        </div>
      )}

      {/* Cards */}
      {!isLoading && sorted.length > 0 && displayMode === "cards" && !compact && (
        <Masonry
          breakpointCols={{ default: 3, 640: 1 }}
          className="flex gap-3 pb-36 sm:pb-0 sm:max-w-[1700px] m-auto"
          columnClassName="flex flex-col gap-3">
          {sorted.map((card) => (
            <CardItem
              key={card.id}
              card={card}
              collectionId={collectionId}
              onView={handleViewCard}
              onDelete={handleDelete}
              layout={collection?.layout}
            />
          ))}
        </Masonry>
      )}
      {!isLoading && sorted.length > 0 && displayMode === "cards" && compact && (
        <Masonry
          breakpointCols={{ default: 3, 640: 1 }}
          className="flex gap-3 pb-36 sm:pb-0 sm:max-w-[1700px] m-auto"
          columnClassName="flex flex-col gap-3">
          {sorted.map((card) => (
            <CardItemCompact
              key={card.id}
              card={card}
              collectionId={collectionId}
              onView={handleViewCard}
              onDelete={handleDelete}
              layout={collection?.layout}
            />
          ))}
        </Masonry>
      )}
      {!isLoading && sorted.length > 0 && displayMode === "list" && (
        <div className="flex flex-col divide-y space-y-[0.5px] border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden pb-36 sm:pb-0">
          {sorted.map((card, idx) => (
            <CardListRow
              key={card.id}
              card={card}
              collectionId={collectionId}
              index={idx + 1}
              onView={handleViewCard}
              onDelete={handleDelete}
              layout={collection?.layout}
              compact={compact}
            />
          ))}
        </div>
      )}

      {/* No search/filter results */}
      {!isLoading && cards.length > 0 && filtered.length === 0 && (
        <div className="text-center text-gray-400 py-8">
          <p>
            {search && rateFilter !== null
              ? t("collection_detail.no_search_filter_results")
              : search
                ? t("collection_detail.no_search_results")
                : t("collection_detail.no_filter_results")}
          </p>
          {rateFilter !== null && (
            <button
              onClick={() => setRateFilter(null)}
              className="mt-2 text-xs text-indigo-400 hover:text-indigo-600 transition-colors">
              {t("collection_detail.filter_clear")}
            </button>
          )}
        </div>
      )}

      {/* Collection info drawer — mobile only */}

      <SideDrawer
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        onOpen={() => setInfoOpen(true)}
        topValue="top-[70px]"
        tabLabel=""
        tabIcon={<FaInfo />}
        title={collection?.name ?? `Collection #${id}`}>
        {!isLoading && (
          <>
            <div>
              <p className="text-lg font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
                {t("collection_detail.drawer_details")}
              </p>

              <div className="flex flex-col flex-wrap gap-3">
                {collection?.category && (
                  <span className="text-lg uppercase bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 rounded-full px-3 py-1">
                    {t("category_collections.category_label")}{" "}
                    {typeof collection.category === "object"
                      ? (collection.category as Category).name
                      : (collection.category as unknown as string)}
                  </span>
                )}{" "}
                <span className="text-lg bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 rounded-full px-3 py-1">
                  {t("collection_detail.card", { count: cards.length })}
                </span>
                <span
                  className={`text-lg px-3 py-1 rounded-full ${
                    collection?.layout === "document"
                      ? "bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-800"
                      : "bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                  }`}>
                  {collection?.layout === "document"
                    ? `📄 ${t("collection_detail.layout_document_badge")}`
                    : `🃏 ${t("collection_detail.layout_standard_badge")}`}
                </span>
              </div>
            </div>

            <div>
              <p className="text-lg font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
                {t("collection_detail.drawer_settings")}
              </p>
              <div className="flex flex-wrap gap-3 flex-col">
                <button
                  onClick={() =>
                    togglePublic.mutate(
                      { id: collectionId, isPublic: !collection?.isPublic },
                      { onError: () => toast.error(t("collection_detail.toast_visibility_error")) },
                    )
                  }
                  disabled={togglePublic.isPending}
                  className={`text-lg px-3 py-1.5 rounded-full border transition-colors disabled:opacity-40 ${
                    collection?.isPublic
                      ? "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800"
                      : "bg-gray-50 dark:bg-gray-700 text-gray-400 border-gray-200 dark:border-gray-600"
                  }`}>
                  {collection?.isPublic
                    ? `🔓 ${t("collection_detail.public_collection")}`
                    : `🔒 ${t("collection_detail.private_collection")}`}
                </button>
                <button
                  onClick={() =>
                    toggleFavorite.mutate(
                      { id: collectionId, isFavorite: !collection?.isFavorite },
                      { onError: () => toast.error(t("collection_detail.toast_fav_error")) },
                    )
                  }
                  disabled={toggleFavorite.isPending}
                  className={`text-lg px-3 py-1.5 rounded-full border transition-colors disabled:opacity-40 ${
                    collection?.isFavorite
                      ? "bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800"
                      : "bg-gray-50 dark:bg-gray-700 text-gray-400 border-gray-200 dark:border-gray-600"
                  }`}>
                  {collection?.isFavorite
                    ? `♥ ${t("collection_detail.fav_label")}`
                    : `♥ ${t("collection_detail.fav_add_label")}`}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-lg font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                  {t("collection_detail.drawer_tags")}
                </p>
                {!editingTags && (
                  <button
                    onClick={() => setEditingTags(true)}
                    className="text-lg text-indigo-400 hover:text-indigo-600 transition-colors">
                    {t("collection_detail.edit_btn")}
                  </button>
                )}
              </div>
              {!editingTags ? (
                <div className="flex flex-wrap gap-2">
                  {collectionTags.map((tag) => (
                    <span
                      key={tag.id}
                      className="text-lg bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-700 px-2.5 py-1 rounded-full">
                      {tag.name}
                    </span>
                  ))}
                  {collectionTags.length === 0 && (
                    <span className="text-sm text-gray-300 dark:text-gray-600">{t("collection_detail.no_tags")}</span>
                  )}
                </div>
              ) : (
                <div ref={tagPopoverMobileRef}>
                  <TagSelect value={pendingTagIds} onChange={setEditedTagIds} />
                  <div className="mt-3 flex gap-2 justify-end">
                    <button
                      onClick={() => {
                        setEditingTags(false);
                        setEditedTagIds(null);
                      }}
                      className="text-sm px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      {t("collection_detail.cancel_btn")}
                    </button>
                    <button
                      onClick={() =>
                        setCollectionTags.mutate(
                          { collectionId, tagIds: pendingTagIds },
                          {
                            onSuccess: () => {
                              toast.success(t("collection_detail.toast_tags_updated"));
                              setEditingTags(false);
                            },
                            onError: () => toast.error(t("collection_detail.toast_tags_error")),
                          },
                        )
                      }
                      disabled={setCollectionTags.isPending}
                      className="text-sm px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                      {t("collection_detail.save_btn")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </SideDrawer>

      {/* Modals */}
      <PasteCardsModal open={pasteOpen} onClose={() => setPasteOpen(false)} collectionId={collectionId} />
      <FileImportModal open={fileOpen} onClose={() => setFileOpen(false)} collectionId={collectionId} />

      {/* Card preview modal */}
      <Modal
        open={!!viewCard}
        onClose={() => {
          setViewCard(null);
        }}
        size="xxl">
        {viewCard && <FlashCardPreview card={viewCard.card} collectionId={collectionId} viewMode={viewCard.mode} />}
      </Modal>

      {/* FAB — mobile only */}
      {!isLoading && !addingCard && (
        <button
          onClick={() => {
            setAddingCard(true);
            document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="fixed bottom-[72px] right-3 z-50 sm:hidden w-14 h-14 rounded-full bg-indigo-600 text-white font-light shadow-lg hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2h6z" />
          </svg>
        </button>
      )}
    </div>
  );
}
