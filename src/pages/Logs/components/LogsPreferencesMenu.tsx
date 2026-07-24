import type { TableColumnSpec, TableColumnVisibility } from "../../../lib/tableColumns";
import {
  FEED_ZOOM_LEVELS, FEED_ZOOM_ORDER, type LogsFeedZoom,
} from "../utils/feedZoom";
import type { LogColumnKey } from "../utils/logColumns";
import { MenuItem } from "./LogsMenuBar";

export interface LogsPreferencesMenuProps {
  /** Pegar el scroll al final cuando entran líneas nuevas. */
  follow: boolean;
  onToggleFollow: () => void;
  /** Envolver los mensajes largos en varias líneas. */
  wrap: boolean;
  onToggleWrap: () => void;
  /** Tamaño de la letra del feed de ESTE terminal. */
  textZoom: LogsFeedZoom;
  onTextZoomChange: (next: LogsFeedZoom) => void;
  /** Columnas del feed: el catálogo y la preferencia GUARDADA. */
  columns: ReadonlyArray<TableColumnSpec<LogColumnKey>>;
  columnsValue: TableColumnVisibility<LogColumnKey>;
  onColumnsChange: (next: TableColumnVisibility<LogColumnKey>) => void;
  /** Vuelve a anclar la ventana del histórico al ahora y refetchea. */
  onReload: () => void;
  isFetching: boolean;
  /** Vacía lo que está en pantalla sin tocar la conexión ni los filtros. */
  onClear: () => void;
  /** Baja el buffer visible como `.log`. */
  onDownload: () => void;
  canDownload: boolean;
  isZoomed?: boolean;
  onToggleZoom?: () => void;
  /** Ausente ⇒ el terminal no se puede cerrar (es el único). */
  onClose?: () => void;
}

/** Contenido del menú **Preferencias**: todo lo que antes era una hilera de
 *  icon buttons a la derecha del terminal.
 *
 *  **Menos el tail en vivo y la pausa**, que se quedan afuera como botones:
 *  son los dos controles que se tocan en el medio de una sesión —"pará que
 *  quiero leer esto"— y esconderlos detrás de dos clicks los volvería
 *  inútiles. El resto son ajustes que se eligen una vez y se olvidan, que es
 *  exactamente lo que va en un menú.
 *
 *  Las tres secciones se separan con divisores porque responden a preguntas
 *  distintas: cómo se ve el feed, qué columnas tiene, y qué hago con lo que
 *  hay en pantalla. */
export function LogsPreferencesMenu({
  follow, onToggleFollow, wrap, onToggleWrap,
  textZoom, onTextZoomChange,
  columns, columnsValue, onColumnsChange,
  onReload, isFetching, onClear, onDownload, canDownload,
  isZoomed = false, onToggleZoom, onClose,
}: LogsPreferencesMenuProps) {
  const toggleColumn = (key: LogColumnKey) =>
    onColumnsChange({ ...columnsValue, [key]: columnsValue[key] === false });

  // `alwaysVisible` no se ofrece: sin el mensaje la fila no dice nada.
  const optional = columns.filter((c) => !c.alwaysVisible);

  return (
    <>
      <MenuItem
        label="Seguir el final"
        checked={follow}
        onSelect={onToggleFollow}
      />
      <MenuItem
        label="Envolver mensajes largos"
        checked={wrap}
        onSelect={onToggleWrap}
        dividerAfter
      />

      {/* El zoom es de cada terminal: con cuatro abiertos, el que mirás de
          cerca puede ir grande y los otros tres compactos. Arrastra el alto
          de fila y el ancho de las columnas fijas — ver `feedZoom.ts`. */}
      <MenuItem
        label="Zoom del feed"
        hint={FEED_ZOOM_LEVELS[textZoom].label}
        submenuClass="min-w-[190px]"
        submenu={
          <>
            {FEED_ZOOM_ORDER.map((z) => (
              <MenuItem
                key={z}
                label={FEED_ZOOM_LEVELS[z].label}
                checked={textZoom === z}
                hint={FEED_ZOOM_LEVELS[z].text.replace("text-[", "").replace("]", "")}
                onSelect={() => onTextZoomChange(z)}
              />
            ))}
          </>
        }
        dividerAfter
      />

      {/* El menú de columnas muestra y escribe la preferencia GUARDADA, no la
          efectiva: el ancho del terminal puede estar ocultando alguna, pero
          persistir eso dejaría la preferencia cambiada sin que nadie lo pida.
          Ver `columnsForWidth`. */}
      <MenuItem
        label="Columnas"
        hint={`${optional.filter((c) => columnsValue[c.key] !== false).length}/${optional.length}`}
        submenuClass="min-w-[200px]"
        submenu={
          <>
            {optional.map((c) => (
              <MenuItem
                key={c.key}
                label={c.label}
                checked={columnsValue[c.key] !== false}
                onSelect={() => toggleColumn(c.key)}
              />
            ))}
          </>
        }
        dividerAfter
      />

      <MenuItem
        label={isFetching ? "Recargando…" : "Recargar el histórico"}
        isDisabled={isFetching}
        onSelect={onReload}
      />
      <MenuItem label="Vaciar la consola" onSelect={onClear} />
      <MenuItem
        label="Descargar como .log"
        isDisabled={!canDownload}
        onSelect={onDownload}
        dividerAfter={Boolean(onToggleZoom || onClose)}
      />

      {onToggleZoom && (
        <MenuItem
          label="Maximizar el terminal"
          checked={isZoomed}
          onSelect={onToggleZoom}
        />
      )}
      {onClose && (
        <MenuItem
          label="Cerrar el terminal"
          shortcut="Esc Esc"
          onSelect={onClose}
        />
      )}
    </>
  );
}
