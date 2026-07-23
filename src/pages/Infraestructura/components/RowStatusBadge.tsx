import { Rocket, Server } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export type RowStatusBadgeIcon = "prod" | "sbx";
export type RowStatusBadgeTone = "warning" | "primary";

export interface RowStatusBadgeItem {
  /** Semántica del marcador: `prod` → cohete, `sbx` → server. */
  icon: RowStatusBadgeIcon;
  /** Tono del pill. Default: `prod` → warning, `sbx` → primary. En los
   *  paneles que ya son de Producción el "corre ahora" se pinta `primary`
   *  (ahí warning no contrasta con nada), de ahí el override. */
  tone?: RowStatusBadgeTone;
  title: string;
}

const ICONS = { prod: Rocket, sbx: Server } as const;

const TONES: Record<RowStatusBadgeTone, string> = {
  warning: "bg-warning-100 text-warning-700",
  primary: "bg-primary-100 text-primary-700",
};

const DEFAULT_TONE: Record<RowStatusBadgeIcon, RowStatusBadgeTone> = {
  prod: "warning",
  sbx: "primary",
};

/** Marcadores icon-only que cuelgan del borde izquierdo de una fila de
 *  listado (`<tr>` o `<li>`) para señalizar "corre en Prod" / "corre en el
 *  Sandbox" sin gastar una columna.
 *
 *  ⚠ CONTRATO DE LAYOUT — el pill sobresale **8px hacia afuera** del borde
 *  izquierdo de la fila (`left-0 -translate-x-1/2` sobre un pill de 16px).
 *  Para que se vea hacen falta dos cosas:
 *
 *  1. La fila host debe ser `relative` (el pill ancla ahí, no al `<td>`).
 *  2. El scroll container ancestro más cercano — cualquiera con `overflow`
 *     distinto de `visible` en algún eje — debe tener **≥ 8px de
 *     padding-left**, porque el clipping ocurre en su *padding box*. Con
 *     `p-4` sobra; con `pr-1` y nada a la izquierda el pill desaparece
 *     entero (no "medio tapado"). Si la columna no puede llevar padding
 *     real, el truco es `-ml-3 pl-3`: extiende el clip box sin mover el
 *     contenido.
 *
 *  Sin `z-index` a propósito: así queda por encima del fondo de la fila
 *  (mismo stacking context, tree order) pero **por debajo** del `<th
 *  sticky top-0 z-10>`, que si no se le monta encima al scrollear. */
export function RowStatusBadges({ badges }: { badges: RowStatusBadgeItem[] }) {
  if (badges.length === 0) return null;
  return (
    <span className="absolute top-1/2 -translate-y-1/2 left-0 -translate-x-1/2 inline-flex flex-col gap-0.5">
      {badges.map((b) => {
        const Icon = ICONS[b.icon];
        return (
          <AppTooltip
            key={b.icon}
            variant="action"
            title={b.title}
            placement="right"
          >
            <span
              className={`inline-flex items-center justify-center rounded-full w-4 h-4 cursor-help ${
                TONES[b.tone ?? DEFAULT_TONE[b.icon]]
              }`}
            >
              <Icon size={10} />
            </span>
          </AppTooltip>
        );
      })}
    </span>
  );
}
