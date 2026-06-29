import type { PlanKind, PlanPriority, PlanStatus } from "../../../api/types";

// Mapeo enums → color semántico HeroUI. Vive separado del componente para
// poder reusarlo desde el modal de detail (F3) y desde el badge del sidebar
// si lo necesitamos.

type ChipColor =
  | "default" | "primary" | "secondary" | "success" | "warning" | "danger";

export const KIND_COLOR: Record<PlanKind, ChipColor> = {
  directive: "warning",
  plan: "primary",
  task: "secondary",
  bug: "danger",
  feature_request: "success",
};

export const STATUS_COLOR: Record<PlanStatus, ChipColor> = {
  draft: "default",
  open: "default",
  in_progress: "primary",
  ready_review: "warning",
  need_human: "danger",
  done: "success",
  fixed: "success",
  cancelled: "default",
};

export const PRIORITY_COLOR: Record<PlanPriority, ChipColor> = {
  low: "default",
  med: "default",
  high: "warning",
  critical: "danger",
};
