import type { NoteStatus, PlanPriority } from "../../../api/types";

type ChipColor =
  | "default" | "primary" | "secondary" | "success" | "warning" | "danger";

// Reusamos el mapeo de prioridades de Plans (mismo enum).
export const PRIORITY_COLOR: Record<PlanPriority, ChipColor> = {
  low: "default",
  med: "default",
  high: "warning",
  critical: "danger",
};

export const STATUS_COLOR: Record<NoteStatus, ChipColor> = {
  open: "primary",
  archived: "default",
};
