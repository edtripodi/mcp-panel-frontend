import { ArrowUpDown, Check, Minus } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

interface Props {
  /** Tag inferido como "montado ahora" en el sandbox del FP. */
  sbxTag: string | null;
  /** Tag corriendo en producción según `getProdStatus.remote.current_tag`. */
  prodTag: string | null;
  className?: string;
}

type State = "no-push" | "sync" | "drift";

/** Ícono compacto para posar sobre la línea divisoria entre las columnas
 *  Sandbox y Producción del FE Tab. Indica at-a-glance el estado del par
 *  Sbx↔Prod sin ocupar espacio en los banners:
 *   - `no-push` (Minus, default) → ni Sbx ni Prod tienen tag.
 *   - `sync`    (Check, success) → mismo tag en ambos lados.
 *   - `drift`   (ArrowUpDown, warning) → tags distintos (uno o los dos).
 *
 *  El border `border-content1` genera un anillo que "cortea" la línea
 *  divisoria y hace visualmente evidente que el ícono está sobre ella. */
export function FeDriftDividerIcon({
  sbxTag,
  prodTag,
  className = "",
}: Props) {
  const state = computeState(sbxTag, prodTag);
  const cfg = CONFIG[state];
  const Icon = cfg.Icon;
  return (
    <AppTooltip
      variant="action"
      title={cfg.tooltip(sbxTag, prodTag)}
      placement="bottom"
    >
      <span
        className={`inline-flex items-center justify-center w-6 h-6 rounded-full border-2 border-content1 shadow-sm cursor-help ${cfg.bg} ${cfg.fg} ${className}`}
        aria-label={cfg.aria}
      >
        <Icon size={12} strokeWidth={2.5} />
      </span>
    </AppTooltip>
  );
}

function computeState(sbxTag: string | null, prodTag: string | null): State {
  if (!sbxTag && !prodTag) return "no-push";
  if (sbxTag && prodTag && sbxTag === prodTag) return "sync";
  return "drift";
}

const CONFIG: Record<
  State,
  {
    Icon: typeof Minus;
    bg: string;
    fg: string;
    aria: string;
    tooltip: (sbx: string | null, prod: string | null) => string;
  }
> = {
  "no-push": {
    Icon: Minus,
    bg: "bg-default-100",
    fg: "text-default-500",
    aria: "Sin push",
    tooltip: () => "Sin push registrado en Sandbox ni en Producción",
  },
  sync: {
    Icon: Check,
    bg: "bg-success-100",
    fg: "text-success-700",
    aria: "En sync",
    tooltip: (sbx) =>
      `Sandbox y Producción corren el mismo tag (${sbx ?? "?"})`,
  },
  drift: {
    Icon: ArrowUpDown,
    bg: "bg-warning-100",
    fg: "text-warning-700",
    aria: "Drift entre Sandbox y Producción",
    tooltip: (sbx, prod) => `sbx=${sbx ?? "—"} · prod=${prod ?? "—"}`,
  },
};
