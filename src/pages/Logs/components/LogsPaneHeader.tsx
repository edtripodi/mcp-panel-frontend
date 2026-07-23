import { Chip } from "@heroui/chip";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import type { SourceSelection } from "../types/filters";
import { sourceColor } from "../utils/sourceColor";
import { parseLogKey } from "../utils/serializeFilters";

export interface LogsPaneHeaderProps {
  /** Número visible del terminal. */
  index: number;
  /** Qué mira este terminal. Vacía = todo el entorno. */
  selection: SourceSelection;
  /** Acciones del terminal (la toolbar de iconos). */
  actions?: React.ReactNode;
}

/** Cuántas fuentes se nombran antes de resumir. Cuatro chips de ~90px ya se
 *  comen la mitad del ancho de un terminal en grilla. */
const MAX_CHIPS = 3;

/** Encabezado de UN terminal: su número, qué mira y qué se le puede hacer.
 *
 *  Absorbe la fila que antes era sólo de la toolbar: los contadores y el
 *  estado bajaron a la status line, así que acá entran las fuentes — que es
 *  lo que uno necesita saber de un vistazo cuando hay cuatro terminales
 *  abiertos y todos se parecen. */
export function LogsPaneHeader({
  index, selection, actions,
}: LogsPaneHeaderProps) {
  const labels = selection.map(describeKey).filter((l): l is string => l !== null);
  const shown = labels.slice(0, MAX_CHIPS);
  const rest = labels.length - shown.length;

  return (
    <div className="flex-shrink-0 flex items-center gap-1.5 min-w-0">
      <span
        aria-label={`Terminal ${index}`}
        className="shrink-0 font-mono text-[11px] font-semibold text-default-500 tabular-nums"
      >
        [{index}]
      </span>

      <div className="flex items-center gap-1 min-w-0 overflow-hidden">
        {labels.length === 0 ? (
          <span className="font-mono text-[11px] text-default-500 truncate">
            todo el entorno
          </span>
        ) : (
          shown.map((label) => (
            <span
              key={label}
              className={`font-mono text-[11px] truncate ${sourceColor(label)}`}
            >
              {label}
            </span>
          ))
        )}
        {rest > 0 && (
          <AppTooltip
            variant="dense"
            title={`${labels.length} fuentes seleccionadas`}
            subtitle={labels.join(" · ")}
          >
            <span tabIndex={0} className="shrink-0 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Chip size="sm" variant="flat" color="default">
                +{rest}
              </Chip>
            </span>
          </AppTooltip>
        )}
      </div>

      {actions && <div className="ml-auto shrink-0">{actions}</div>}
    </div>
  );
}

/** `logs.sandbox.gotita.celery_worker` → `gotita/celery_worker`; el comodín
 *  de slug se muestra como el proyecto entero. */
function describeKey(key: string): string | null {
  const parsed = parseLogKey(key);
  if (!parsed) return null;
  if (parsed.slug === "*") return `todo ${parsed.env}`;
  return parsed.component === "*"
    ? parsed.slug
    : `${parsed.slug}/${parsed.component}`;
}
