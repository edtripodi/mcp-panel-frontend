import type { PlanKind, PlanPriority, PlanStatus } from "../../../api/types";

// Mapeo enums → color semántico HeroUI. Vive separado del componente para
// poder reusarlo desde el modal de detail (F3) y desde el badge del sidebar
// si lo necesitamos.

type ChipColor =
  | "default" | "primary" | "secondary" | "success" | "warning" | "danger";
type ChipVariant = "flat" | "bordered";

export const KIND_COLOR: Record<PlanKind, ChipColor> = {
  directive: "warning",
  plan: "primary",
  task: "secondary",
  bug: "danger",
  feature_request: "success",
};

// 8 statuses sobre 6 colores HeroUI: usamos color + variant para que
// `draft`, `open` y `cancelled` no colisionen en el mismo "gris" visual.
// `draft` = bordered gris (estado pre-vida), `cancelled` = flat gris
// (terminal abandonado), `open` = secondary flat (disponible para tomar).
export interface StatusChipProps { color: ChipColor; variant: ChipVariant }

// `triaging` y `answered` son estados que emite el pipeline de auto-fix:
// `triaging` ocurre apenas se crea un bug y el clasificador AI lo procesa;
// `answered` es el outcome cuando el bot responde sin tocar código (no_fix_needed).
// Distinción visual con `bordered` para no colisionar con los flats existentes:
// triaging = warning bordered (analyzing); answered = success bordered
// (resolución liviana sin commit, distinta del done/fixed flat).
export const STATUS_CHIP_PROPS: Record<PlanStatus, StatusChipProps> = {
  draft:        { color: "default",   variant: "bordered" },
  triaging:     { color: "warning",   variant: "bordered" },
  open:         { color: "secondary", variant: "flat" },
  in_progress:  { color: "primary",   variant: "flat" },
  ready_review: { color: "warning",   variant: "flat" },
  need_human:   { color: "danger",    variant: "flat" },
  answered:     { color: "success",   variant: "bordered" },
  done:         { color: "success",   variant: "flat" },
  fixed:        { color: "success",   variant: "flat" },
  cancelled:    { color: "default",   variant: "flat" },
};

/** Defiende contra statuses desconocidos del back (default gris flat). */
export function statusChipProps(s: string): StatusChipProps {
  return (STATUS_CHIP_PROPS as Record<string, StatusChipProps>)[s]
    ?? { color: "default", variant: "flat" };
}

export const PRIORITY_COLOR: Record<PlanPriority, ChipColor> = {
  low: "default",
  med: "default",
  high: "warning",
  critical: "danger",
};
