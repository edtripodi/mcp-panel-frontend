import { AppTooltip, type ChartTooltipRow } from "../../../../../components/ChartTooltipCard";

/** Un segmento del strip. El consumidor ya trae las clases resueltas — el
 *  componente no conoce paletas ni dimensiones. */
export interface ProportionSegment {
  key: string;
  label: string;
  /** Peso del segmento. La proporción se calcula sobre la suma de todos. */
  value: number;
  /** Clase `bg-*` del segmento y de su swatch en la legend. */
  bg: string;
  /** Valor formateado para mostrar (US$, duración, lo que sea). */
  display: string;
  /** Filas extra del tooltip. */
  rows?: ChartTooltipRow[];
}

interface Props {
  segments: ProportionSegment[];
  /** Total contra el que se calculan las proporciones. Si se omite, es la suma
   *  de los segmentos. Se pasa explícito cuando el strip representa una parte
   *  de un todo mayor (ej. agent+idle sobre el wall). */
  total?: number;
  ariaLabel: string;
  /** Nota al pie, siempre visible. */
  footnote?: string;
}

/** Ancho mínimo en % para que un segmento chico siga siendo clickeable y
 *  visible. Sin esto, una rebanada del 0,2% (haiku frente a sonnet: rango de
 *  30×) se renderiza como una línea de sub-píxel y el tooltip queda como
 *  único acceso al dato — que es exactamente el problema por el que este
 *  chart NO es una dona. */
const MIN_SEGMENT_PCT = 1.5;

/** Strip proporcional horizontal: barra apilada full-width + legend debajo.
 *
 *  Es el primitivo compartido de dos charts que parecen distintos pero son la
 *  misma forma:
 *  - **Costo por modelo**: rango de 30× entre sonnet y haiku. En una dona la
 *    rebanada de haiku es invisible; acá tiene piso de ancho.
 *  - **Composición del tiempo**: parte-todo con semántica de tiempo (agent vs
 *    idle sobre el wall).
 *
 *  La legend va **full-width sin `max-w-*`**: recortarla es lo que empuja los
 *  valores a una segunda línea y rompe la lectura de la tabla implícita. */
export function PipelineCostProportionStrip({
  segments, total, ariaLabel, footnote,
}: Props) {
  const sum = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const denom = total != null && total > 0 ? total : sum;

  if (segments.length === 0 || denom <= 0) {
    return (
      <p className="text-xs text-default-400">Sin datos para este período.</p>
    );
  }

  const withPct = segments.map((s) => {
    const rawPct = (Math.max(0, s.value) / denom) * 100;
    return {
      ...s,
      rawPct,
      // El piso sólo se aplica a segmentos con valor real: uno en 0 no debe
      // ocupar ancho (si no, "haiku sin usar" se vería igual que "haiku poco
      // usado", que es información distinta).
      drawPct: s.value > 0 ? Math.max(rawPct, MIN_SEGMENT_PCT) : 0,
    };
  });

  const drawn = withPct.reduce((acc, s) => acc + s.drawPct, 0);
  // Si los pisos empujaron la suma sobre 100, se re-normaliza: el strip nunca
  // desborda su contenedor.
  const scale = drawn > 100 ? 100 / drawn : 1;
  // Hueco restante cuando los segmentos no cubren el total (ej. wall > agent+idle
  // por un resto no atribuido). Se dibuja como track vacío, no se estira nada.
  const remainder = Math.max(0, 100 - drawn * scale);

  return (
    <div className="space-y-2">
      <div
        className="flex w-full h-6 rounded-md overflow-hidden bg-default-100"
        role="img"
        aria-label={ariaLabel}
      >
        {withPct.map((s) =>
          s.drawPct <= 0 ? null : (
            <AppTooltip
              key={s.key}
              variant="dense"
              title={s.label}
              rows={[
                { label: "Valor", value: s.display, color: s.bg },
                { label: "Participación", value: `${s.rawPct.toFixed(1)}%` },
                ...(s.rows ?? []),
              ]}
              placement="top"
            >
              <div
                className={`${s.bg} h-full cursor-default transition-opacity hover:opacity-80`}
                style={{ width: `${s.drawPct * scale}%` }}
              />
            </AppTooltip>
          ),
        )}
        {remainder > 0.01 && (
          <div className="h-full" style={{ width: `${remainder}%` }} />
        )}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {withPct.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5 min-w-0">
            <span
              className={`inline-block w-2.5 h-2.5 rounded-sm flex-shrink-0 ${s.bg}`}
              aria-hidden
            />
            <span className="text-xs text-default-600 truncate">{s.label}</span>
            <span className="text-xs text-foreground font-medium tabular-nums">
              {s.display}
            </span>
            <span className="text-[11px] text-default-400 tabular-nums">
              {s.rawPct.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>

      {footnote && (
        <p className="text-[11px] text-default-400 leading-snug">{footnote}</p>
      )}
    </div>
  );
}
