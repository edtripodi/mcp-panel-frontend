import type { IdeaStatus } from "../../../api/types";

type ChipColor =
  | "default" | "primary" | "secondary" | "success" | "warning" | "danger";

export const STATUS_LABEL: Record<IdeaStatus, string> = {
  raw:       "Sin triage",
  triaging:  "En triage",
  promoted:  "Promovida",
  discarded: "Descartada",
  duplicate: "Duplicada",
};

export const STATUS_COLOR: Record<IdeaStatus, ChipColor> = {
  raw:       "default",
  triaging:  "primary",
  promoted:  "success",
  discarded: "danger",
  duplicate: "warning",
};
