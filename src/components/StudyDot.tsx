import { useTranslation } from "react-i18next";
import type { CollectionStats } from "@/types";

interface StudyDotProps {
  stats: CollectionStats | undefined;
  className?: string;
  /** Show a gray placeholder dot when stats are unavailable (e.g. in list rows before data loads) */
  showFallback?: boolean;
}

type StatusColor = "gray" | "orange" | "violet" | "teal" | "green";

export function getStatusColor(stats: CollectionStats | undefined): StatusColor {
  if (!stats) return "gray";
  const total = stats.toLearn + stats.inProgress + stats.learned;
  if (total === 0) return "gray";
  const pct = (stats.learned / total) * 100;
  if (pct === 0) return "gray";
  if (pct < 36) return "orange";
  if (pct < 70) return "violet";
  if (pct < 100) return "teal";
  return "green";
}

const DOT_COLOR: Record<StatusColor, string> = {
  gray: "bg-gray-300 dark:bg-gray-500",
  orange: "bg-orange-400",
  violet: "bg-violet-500",
  teal: "bg-teal-500",
  green: "bg-green-400",
};

const BORDER_COLOR: Record<StatusColor, string> = {
  gray:   "border-l-gray-200 dark:border-l-gray-600",
  orange: "border-l-orange-200 dark:border-l-orange-200",
  violet: "border-l-violet-300 dark:border-l-violet-300",
  teal:   "border-l-teal-300 dark:border-l-teal-300",
  green:  "border-l-green-200 dark:border-l-green-200",
};

const SIDE_BORDER_COLOR: Record<StatusColor, string> = {
  gray:   "border-l-gray-200 dark:border-l-gray-600   border-r-gray-200 dark:border-r-gray-600",
  orange: "border-l-orange-200 dark:border-l-orange-200 border-r-orange-200 dark:border-r-orange-200",
  violet: "border-l-violet-300 dark:border-l-violet-300 border-r-violet-300 dark:border-r-violet-300",
  teal:   "border-l-teal-300 dark:border-l-teal-300   border-r-teal-300 dark:border-r-teal-300",
  green:  "border-l-green-200 dark:border-l-green-200  border-r-green-200 dark:border-r-green-200",
};

const BG_COLOR: Record<StatusColor, string> = {
  gray: "bg-gray-50 dark:bg-gray-800",
  orange: "bg-orange-50 dark:bg-orange-950/25",
  violet: "bg-violet-50 dark:bg-violet-950/25",
  teal: "bg-teal-50 dark:bg-teal-950/25",
  green: "bg-green-50 dark:bg-green-950/25",
};

const ICON_BADGE: Record<StatusColor, string> = {
  gray: "bg-gray-100 dark:bg-gray-700/60 text-gray-400 dark:text-gray-500",
  orange: "bg-orange-100 dark:bg-orange-900/40 text-orange-500 dark:text-orange-400",
  violet: "bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400",
  teal: "bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400",
  green: "bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400",
};

export function getAccentBorderClass(stats: CollectionStats | undefined): string {
  return BORDER_COLOR[getStatusColor(stats)];
}

export function getAccentSideBorderClass(stats: CollectionStats | undefined): string {
  return SIDE_BORDER_COLOR[getStatusColor(stats)];
}

export function getAccentBgClass(stats: CollectionStats | undefined): string {
  return BG_COLOR[getStatusColor(stats)];
}

export function getAccentIconBadgeClass(stats: CollectionStats | undefined): string {
  return ICON_BADGE[getStatusColor(stats)];
}

const HOVER_RING: Record<StatusColor, string> = {
  gray:   "hover:ring-[3px] hover:ring-gray-300 dark:hover:ring-gray-500",
  orange: "hover:ring-[3px] hover:ring-orange-300 dark:hover:ring-orange-400/70",
  violet: "hover:ring-[3px] hover:ring-violet-300 dark:hover:ring-violet-400/70",
  teal:   "hover:ring-[3px] hover:ring-teal-300 dark:hover:ring-teal-400/70",
  green:  "hover:ring-[3px] hover:ring-green-300 dark:hover:ring-green-400/70",
};

export function getAccentHoverRingClass(stats: CollectionStats | undefined): string {
  return HOVER_RING[getStatusColor(stats)];
}

const BUTTON: Record<StatusColor, string> = {
  gray:   "bg-indigo-600 hover:bg-indigo-500",
  orange: "bg-orange-500 hover:bg-orange-400",
  violet: "bg-violet-600 hover:bg-violet-500",
  teal:   "bg-teal-600   hover:bg-teal-500",
  green:  "bg-green-600  hover:bg-green-500",
};

export function getAccentButtonClass(stats: CollectionStats | undefined): string {
  return BUTTON[getStatusColor(stats)];
}

function getDotConfig(stats: CollectionStats | undefined, t: ReturnType<typeof useTranslation>["t"]) {
  if (!stats) return null;
  const total = stats.toLearn + stats.inProgress + stats.learned;
  if (total === 0) return null;
  const color = DOT_COLOR[getStatusColor(stats)];
  const pct = Math.round((stats.learned / total) * 100);
  const label =
    pct === 0
      ? t("collections.dot_not_studied")
      : pct === 100
        ? t("collections.dot_fully_learned")
        : t("collections.dot_in_progress", { learned: stats.learned, total });
  return { color, label };
}

export function StudyDot({ stats, className = "", showFallback = false }: StudyDotProps) {
  const { t } = useTranslation();
  const dot =
    getDotConfig(stats, t) ??
    (showFallback ? { color: "bg-gray-200 dark:bg-gray-600", label: t("collections.dot_no_data") } : null);
  if (!dot) return null;
  return <span title={dot.label} className={`rounded-full ${dot.color} ${className}`} />;
}
