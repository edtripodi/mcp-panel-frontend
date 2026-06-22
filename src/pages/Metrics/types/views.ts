/** Vista activa en el segmented control de Metrics. */
export type MetricsView = "dev" | "team" | "llm";

export const METRICS_VIEW_VALUES: MetricsView[] = ["dev", "team", "llm"];

export const METRICS_VIEW_LABELS: Record<MetricsView, string> = {
  dev: "Por dev",
  team: "Por team",
  llm: "LLM usage",
};
