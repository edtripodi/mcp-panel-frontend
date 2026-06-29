/** Vista activa en el segmented control de Metrics. */
export type MetricsView = "general" | "dev" | "team" | "llm" | "activity";

export const METRICS_VIEW_VALUES: MetricsView[] = [
  "general", "dev", "team", "llm", "activity",
];

export const METRICS_VIEW_LABELS: Record<MetricsView, string> = {
  general: "General",
  dev: "Por dev",
  team: "Por team",
  llm: "LLM usage",
  activity: "Actividad",
};
