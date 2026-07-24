import type { LogsFiltersState } from "./filters";

/** Identidad estable de un terminal, viva mientras dure la sesión de URL.
 *  String corto (`a`, `b`, …, `z`, `aa`, …) generado por `nextTerminalId`. Va
 *  literal en la URL: los params de un terminal son `env:a`, `src:a`, etc., y
 *  la lista `panes=` mantiene el orden posicional.
 *
 *  Nunca se recicla dentro de la misma sesión de URL: si cerrás `c` y creás
 *  otro, entra como `d` — evita que un link `zoom=c` compartido en su momento
 *  reabra un terminal distinto al original.  */
export type TerminalId = string;

/** Todo lo que hace único a un terminal: identidad, nombre visible, si está
 *  minimizado, y sus filtros. El **estado interno** (histórico cargado, pausa,
 *  selección, corte de "limpiar") vive en el `useState<ConsoleState>` de la
 *  instancia y NO es parte de la identidad — al reordenar, React reconcilia
 *  por `key={id}` y el estado interno viaja con el contenido. */
export interface TerminalIdentity {
  id: TerminalId;
  /** Nombre visible en la barra de ventana. Vacío ⇒ default derivado de la
   *  posición actual (`Terminal N`). El default no viaja a URL. */
  name: string;
  minimized: boolean;
  filters: LogsFiltersState;
}
