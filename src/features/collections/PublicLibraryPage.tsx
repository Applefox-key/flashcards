import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";

const PB_LIMIT = 20;
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { pbcollectionsApi } from "@/api";
import { useCopyCollection } from "@/features/collections/hooks/useCollections";
import { useCollections } from "@/hooks/useCollectionHooks";
import { useLibraryUiStore } from "@/store/libraryUiStore";
import { FilterDrawer } from "@/features/collections/FilterDrawer";
import { useToast } from "@/hooks/useToast";
import type { Collection } from "@/types";
import { PiShootingStarThin } from "react-icons/pi";

function CardSkeleton() {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col gap-2 animate-pulse">
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
      <div className="flex flex-wrap gap-1 mt-1">
        <div className="h-4 w-16 bg-gray-100 dark:bg-gray-700 rounded-full" />
        <div className="h-4 w-12 bg-gray-100 dark:bg-gray-700 rounded-full" />
      </div>
      <div className="flex items-center gap-2 mt-auto pt-2">
        <div className="h-3 w-12 bg-gray-100 dark:bg-gray-700 rounded" />
      </div>
    </div>
  );
}

function getCategoryName(col: Collection): string | undefined {
  if (!col.category) return undefined;
  if (typeof col.category === "object") return (col.category as { name?: string }).name;
  if (typeof col.category === "string") return col.category || undefined;
  return undefined;
}

function getTagNames(col: Collection): string[] {
  return (col.tags ?? [])
    .map((t): string => {
      if (typeof t === "string") return t;
      if (typeof t === "object" && t !== null) return (t as { name?: string }).name ?? "";
      return "";
    })
    .filter(Boolean);
}

function highlight(text: string | undefined, query: string): React.ReactNode {
  if (!text) return text ?? "";
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-yellow-100 dark:bg-yellow-900/60 text-yellow-800 dark:text-yellow-300 rounded px-0.5">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

function getPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "...")[] = [];
  const push = (n: number | "...") => {
    if (pages[pages.length - 1] !== n) pages.push(n);
  };
  push(1);
  if (current > 3) push("...");
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) push(i);
  if (current < total - 2) push("...");
  push(total);
  return pages;
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
}) {
  const { t } = useTranslation();
  if (totalPages <= 1) return null;
  const pages = getPageNumbers(page, totalPages);
  const btnBase = "h-8 min-w-8 px-2 text-sm rounded-lg border transition-colors";
  const btnInactive =
    "border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800";
  const btnActive = "bg-indigo-600 border-indigo-600 text-white";
  const btnDisabled = "opacity-40 cursor-not-allowed";

  return (
    <div className="flex items-center justify-center gap-1 flex-wrap">
      <button
        onClick={() => onChange(page - 1)}
        disabled={page === 1}
        className={`${btnBase} ${btnInactive} ${page === 1 ? btnDisabled : ""} px-3`}>
        {t("public_library.prev")}
      </button>
      {pages.map((p, i) =>
        p === "..." ? (
          <span key={`e${i}`} className="w-8 text-center text-gray-400 dark:text-gray-500 text-sm select-none">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onChange(p as number)}
            className={`${btnBase} ${p === page ? btnActive : btnInactive}`}>
            {p}
          </button>
        ),
      )}
      <button
        onClick={() => onChange(page + 1)}
        disabled={page === totalPages}
        className={`${btnBase} ${btnInactive} ${page === totalPages ? btnDisabled : ""} px-3`}>
        {t("public_library.next")}
      </button>
    </div>
  );
}

interface CardProps {
  col: Collection;
  search: string;
  isMine: boolean;
  isCopied: boolean;
  onCopy: (col: Collection) => void;
  copyPending: boolean;
}

function PublicCollectionCard({ col, search, isMine, isCopied, onCopy, copyPending }: CardProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const categoryName = getCategoryName(col);
  const tagNames = getTagNames(col);
  const allTags = [...(categoryName ? [categoryName] : []), ...tagNames];

  return (
    <div
      onClick={() => navigate(`/library/public/${col.id}`)}
      className="group relative rounded-xl border border-gray-200/80 dark:border-gray-700 border-l-[5px] border-l-indigo-400 dark:border-l-indigo-500 bg-indigo-50/30 dark:bg-indigo-900/10 hover:ring-2 hover:ring-indigo-200 dark:hover:ring-indigo-700/60 p-4 flex flex-col gap-3 cursor-pointer hover:shadow-xl transition-all duration-150">

      {/* Practice button — slides in on hover */}
      <div className="pointer-events-none absolute top-0 right-0 z-10 overflow-hidden rounded-tr-xl">
        <Link
          to={`/play/flashcard/${col.id}`}
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-1.5 text-sm font-medium bg-indigo-600 text-white px-2.5 py-1.5 rounded-bl-xl rounded-tr-xl translate-x-full -translate-y-full group-hover:translate-x-0 group-hover:translate-y-0 group-hover:delay-150 transition-transform duration-200 ease-out">
          <PiShootingStarThin className="w-4 h-4 shrink-0" />
          <span>{t("collections.practice_btn")}</span>
        </Link>
      </div>

      {/* Ownership badge */}
      <div className="flex items-center pr-6 min-h-[22px]">
        {isMine ? (
          <span className="text-xs font-medium text-indigo-500 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-900/40 px-2 py-0.5 rounded-full">
            {t("public_library.your_collection")}
          </span>
        ) : isCopied ? (
          <span className="text-xs font-medium text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/30 px-2 py-0.5 rounded-full">
            {t("public_library.copied")}
          </span>
        ) : (
          <button
            onClick={(e) => { e.stopPropagation(); onCopy(col); }}
            disabled={copyPending}
            className="text-xs font-medium text-gray-400 dark:text-gray-500 bg-white/70 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-600 hover:border-indigo-300 dark:hover:border-indigo-600 hover:text-indigo-600 dark:hover:text-indigo-400 px-2.5 py-0.5 rounded-lg transition-colors">
            {copyPending ? "…" : t("public_library.copy")}
          </button>
        )}
      </div>

      {/* Name + card count */}
      <div className="pr-6">
        <div className="font-bold text-gray-800 dark:text-gray-100 text-sm uppercase tracking-wide leading-tight truncate">
          {highlight(col.name, search)}
        </div>
        <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
          {t("collections.card_count", { count: col.cardCount ?? 0 })}
        </div>
      </div>

      {/* Tags */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-auto">
          {allTags.map((name) => (
            <span
              key={name}
              className="inline-flex items-center text-xs bg-white/60 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 border border-gray-200/70 dark:border-gray-600/50 px-2 py-0.5 rounded-full">
              {highlight(name, search)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function LibraryTabsBar({ search, onSearch }: { search: string; onSearch: (v: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2 mb-0 border-b border-gray-200 dark:border-gray-700 bg-gray-200 dark:bg-gray-800/60 rounded-t-lg sm:px-3 sm:pt-2">
      <div className="hidden sm:flex shrink-0">
        <Link
          to="/library"
          className="px-5 py-2.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 border-b-2 border-transparent transition-colors">
          {t("collections.my_library")}
        </Link>
        <span className="px-5 py-2.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600 dark:border-indigo-400 -mb-px cursor-default select-none">
          {t("collections.public_library")}
        </span>
      </div>

      <div className="hidden sm:block sm:w-auto sm:ml-auto pb-2">
        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={t("public_library.search_placeholder")}
          className="w-full sm:w-64 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm
                     bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500
                     focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />
      </div>
    </div>
  );
}

export function PublicLibraryPage() {
  const { t } = useTranslation();
  const [filterOpen, setFilterOpen] = useState(false);
  const { publicLibrary, setPublicLibrary } = useLibraryUiStore();
  const search = publicLibrary.search;
  const activeTag = publicLibrary.activeTag;
  const page = publicLibrary.page ?? 1;
  const [copiedIds, setCopiedIds] = useState<Set<number>>(new Set());
  const toast = useToast();
  const copyCollection = useCopyCollection();
  const { data: myCollections = [] } = useCollections();
  const myCollectionIds = new Set(myCollections.map((c) => c.id));

  const { data: collections = [], isLoading } = useQuery({
    queryKey: ["pbcollections", "count"],
    queryFn: pbcollectionsApi.getAllWithCount,
  });

  const allTagNames = useMemo<string[]>(() => {
    const set = new Set<string>();
    for (const col of collections) {
      for (const name of getTagNames(col)) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [collections]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return collections.filter((col) => {
      if (activeTag !== null && !getTagNames(col).includes(activeTag)) return false;
      if (!q) return true;
      if (col.name?.toLowerCase().includes(q)) return true;
      if (getCategoryName(col)?.toLowerCase().includes(q)) return true;
      if (getTagNames(col).some((t) => t.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [collections, search, activeTag]);

  const totalPages = Math.ceil(filtered.length / PB_LIMIT);
  const paged = filtered.slice((page - 1) * PB_LIMIT, page * PB_LIMIT);

  const handleCopy = (col: Collection) => {
    copyCollection.mutate(col.id, {
      onSuccess: () => {
        setCopiedIds((prev) => new Set([...prev, col.id]));
        toast.success(t("public_library.toast_copied", { name: col.name }));
      },
      onError: () => toast.error(t("public_library.toast_copy_error")),
    });
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
      {/* ── Sticky header block ── */}
      <div className="sticky top-0 pt-3 sm:-top-6 z-20 bg-gray-50 dark:bg-gray-900 -mx-3 px-3 sm:mx-0 sm:pt-0 sm:px-0 rounded-t-lg">
        <LibraryTabsBar search={search} onSearch={(v) => setPublicLibrary({ search: v, activeTag: null, page: 1 })} />

        {allTagNames.length > 0 && (
          <div className="hidden sm:flex flex-wrap gap-1.5 py-2 border-b border-slate-200/80 dark:border-slate-700/80 sm:px-3 bg-gray-100 dark:bg-zinc-900/60">
            {allTagNames.map((tag) => (
              <button
                key={tag}
                onClick={() => setPublicLibrary({ activeTag: activeTag === tag ? null : tag, search: "", page: 1 })}
                className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${
                  activeTag === tag
                    ? "bg-violet-600 border-violet-600 text-white"
                    : "border-transparent bg-gray-200 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400 hover:bg-violet-50 dark:hover:bg-violet-900/20 hover:text-violet-600 dark:hover:text-violet-400"
                }`}>
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 sm:px-6">
        {isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <p className="text-center text-gray-400 py-16">
            {search || activeTag !== null
              ? t("public_library.no_results_search")
              : t("public_library.no_results_empty")}
          </p>
        )}

        {!isLoading && filtered.length > 0 && (
          <>
            {totalPages > 1 && (
              <div className="hidden sm:flex justify-center mb-3">
                <Pagination page={page} totalPages={totalPages} onChange={(p) => setPublicLibrary({ page: p })} />
              </div>
            )}
            {totalPages > 1 && (
              <div className="sm:hidden mb-3">
                <Pagination page={page} totalPages={totalPages} onChange={(p) => setPublicLibrary({ page: p })} />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
              {paged.map((col) => (
                <PublicCollectionCard
                  key={col.id}
                  col={col}
                  search={search}
                  isMine={myCollectionIds.has(col.id)}
                  isCopied={copiedIds.has(col.id)}
                  onCopy={handleCopy}
                  copyPending={copyCollection.isPending}
                />
              ))}
            </div>
          </>
        )}
      </div>
      {/* mt-4 */}

      <FilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        onOpen={() => setFilterOpen(true)}
        hasActiveFilters={activeTag !== null}>
        {allTagNames.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
              {t("collections.tags_section")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {allTagNames.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setPublicLibrary({ activeTag: activeTag === tag ? null : tag, search: "" })}
                  className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                    activeTag === tag
                      ? "bg-violet-600 border-violet-600 text-white"
                      : "border-transparent bg-gray-100 dark:bg-gray-800/60 text-gray-400 dark:text-gray-500 hover:bg-violet-50 dark:hover:bg-violet-900/20 hover:text-violet-600 dark:hover:text-violet-400"
                  }`}>
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}
      </FilterDrawer>
    </div>
  );
}
