import type { SprintsFiltersState } from "./filters";

/** Identidad estable de un pane, viva mientras dure la sesión de URL. String
 *  corto (`a`, `b`, …, `z`, `aa`, …) generado por `nextPaneId`. Va literal en
 *  la URL: los params de un pane son `view:a`, `status:a`, etc., y la lista
 *  `panes=` mantiene el orden posicional.
 *
 *  Nunca se recicla dentro de la misma sesión de URL: si cerrás `c` y creás
 *  otro, entra como `d`. Evita que un link `zoom=c` compartido reabra un pane
 *  distinto al original. */
export type PaneId = string;

/** Todo lo que hace único a un pane de sprints: identidad, nombre visible, si
 *  está minimizado y sus filtros. El **estado interno del Gantt** (expansión
 *  de sub-sprints, grupos colapsados) vive en `useState` local a la instancia
 *  y NO es parte de la identidad — al reordenar, React reconcilia por
 *  `key={id}` y el estado interno viaja con el contenido. */
export interface PaneIdentity {
  id: PaneId;
  /** Nombre visible en la barra de ventana. Vacío ⇒ default derivado de la
   *  posición actual (`Sprints N`). El default no viaja a URL. */
  name: string;
  minimized: boolean;
  filters: SprintsFiltersState;
}

/** Techo de panes simultáneos. Mismo criterio que Logs: partir la pantalla en
 *  más de 4 vuelve inútil cada pane. */
export const MAX_SPRINT_PANES = 4;
