import type { PaneId } from "./pane";

/** Cómo se reparten la pantalla los panes visibles. Mismo eje que `/logs`. */
export type SprintsLayoutMode = "tabs" | "grid";

export const SPRINTS_LAYOUT_MODES = new Set<string>(["tabs", "grid"]);

/** Estado global del workspace (fuera de cada pane). */
export interface SprintsViewState {
  layout: SprintsLayoutMode;
  /** ID del pane maximizado (todos los demás pasan a rail de 24px), o `""`
   *  si no hay zoom. */
  zoom: PaneId | "";
}

export const DEFAULT_SPRINTS_VIEW: SprintsViewState = {
  layout: "tabs",
  zoom: "",
};
