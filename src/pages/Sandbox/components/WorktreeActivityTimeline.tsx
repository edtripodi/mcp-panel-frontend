import { Tooltip } from "@heroui/tooltip";
import { useMemo } from "react";
import type { MountWorktreeItem } from "../../../api/types";
import {
  CHART_TOOLTIP_CLASSES,
  ChartTooltipCard,
} from "../../../components/ChartTooltipCard";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WINDOW_MS = 7 * DAY_MS;

const TICKS_MS = [
  { at: 7 * DAY_MS, label: "hace 7d" },
  { at: 1 * DAY_MS, label: "hace 1d" },
  { at: 60 * 60 * 1000, label: "hace 1h" },
  { at: 0, label: "ahora" },
];

type Variant = "full" | "thumbnail";

interface Metrics {
  wrapperClass: string;
  baselineTopPct: number;
  dotSize: number;
  haloSize: number;
  ringSize: number;
  minGapPct: number;
  labelSize: string;
  showLabels: boolean;
  showAxisLabels: boolean;
}

const VARIANT_METRICS: Record<Variant, Metrics> = {
  full: {
    wrapperClass: "h-24",
    baselineTopPct: 45,
    dotSize: 12,
    haloSize: 24,
    ringSize: 18,
    minGapPct: 10,
    labelSize: "text-[10px]",
    showLabels: true,
    showAxisLabels: true,
  },
  thumbnail: {
    wrapperClass: "h-8",
    baselineTopPct: 50,
    dotSize: 8,
    haloSize: 18,
    ringSize: 12,
    minGapPct: 6,
    labelSize: "text-[9px]",
    showLabels: false,
    showAxisLabels: false,
  },
};

/** Colapsa ticks que caen a menos de este % del eje. Con eje log, "hace 1h" y
 *  "ahora" quedan a ~2% de distancia y sus labels se pisan; ocultamos el más
 *  antiguo cuando pasa esto. */
const TICK_MIN_GAP_PCT = 8;

const KIND_BG: Record<PlottedDot["kind"], string> = {
  canonical: "bg-primary",
  lease: "bg-secondary",
  other: "bg-default-500",
};
const KIND_BORDER: Record<PlottedDot["kind"], string> = {
  canonical: "border-primary",
  lease: "border-secondary",
  other: "border-default-500",
};

const RELATIVE_FMT = new Intl.RelativeTimeFormat("es-AR", { numeric: "auto" });

export interface WorktreeActivityTimelineProps {
  worktrees: MountWorktreeItem[];
  appliedLabel: string | null;
  variant?: Variant;
  /** Ventana temporal a mostrar. Default 7 días. */
  windowMs?: number;
  /** Override del "ahora" para tests / mocks. */
  now?: number;
  className?: string;
}

interface PlottedDot {
  key: string;
  wt: MountWorktreeItem;
  /** Posición horizontal 0-100 (%). Más a la derecha = más reciente. */
  posPct: number;
  elapsedMs: number;
  outOfWindow: boolean;
  isApplied: boolean;
  isDirty: boolean;
  kind: "canonical" | "lease" | "other";
  labelAbove: boolean;
}

/** Timeline horizontal de "quién tocó cada worktree y desde cuándo". Escala
 *  logarítmica sobre `windowMs` (default 7d) — el presente ocupa ~60% del
 *  ancho, el pasado se comprime. Layout híbrido: HTML absoluto para todo
 *  (dots, halos, ejes, labels) — evita que la tipografía SVG se distorsione
 *  cuando el contenedor cambia de ancho.
 *
 *  Charts hand-rolled (regla §7 del proyecto): CSS + tokens HeroUI, sin
 *  librería. Consumido por Resumen (`variant="full"`) y por la tab Worktrees
 *  (`variant="thumbnail"`). */
export function WorktreeActivityTimeline(
  {
    worktrees, appliedLabel, variant = "full", windowMs = DEFAULT_WINDOW_MS,
    now: nowOverride, className,
  }: WorktreeActivityTimelineProps,
) {
  const metrics = VARIANT_METRICS[variant];
  const now = nowOverride ?? Date.now();

  const dots = useMemo<PlottedDot[]>(
    () => plotDots(worktrees, appliedLabel, now, windowMs, metrics),
    [worktrees, appliedLabel, now, windowMs, metrics],
  );

  if (dots.length === 0) {
    return (
      <div
        className={
          "border-t border-divider pt-2 space-y-1 " + (className ?? "")
        }
      >
        <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
          Actividad reciente por worktree
        </p>
        <p className="text-xs text-default-400 italic">
          Sin actividad reciente en el sandbox (el host git no respondió o no hay
          worktrees).
        </p>
      </div>
    );
  }

  const ariaSummary = describeForAria(dots);

  return (
    <div
      className={
        (variant === "full"
          ? "border-t border-divider pt-2 space-y-2 "
          : "space-y-1 ") + (className ?? "")
      }
    >
      {variant === "full" && (
        <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
          Actividad reciente por worktree
        </p>
      )}
      <div
        role="img"
        aria-label={ariaSummary}
        className={"relative w-full px-3 " + metrics.wrapperClass}
      >
        <TimelineAxis
          metrics={metrics}
          windowMs={windowMs}
          variant={variant}
        />
        {dots.map((d) => (
          <DotMarker key={d.key} dot={d} metrics={metrics} variant={variant} />
        ))}
      </div>
      {variant === "full" && (
        <TimelineLegend hasDirty={dots.some((d) => d.isDirty)} />
      )}
    </div>
  );
}

function TimelineAxis(
  { metrics, windowMs, variant }: {
    metrics: Metrics;
    windowMs: number;
    variant: Variant;
  },
) {
  // Filtramos ticks fuera de ventana y luego colapsamos vecinos muy cercanos
  // (priorizando el más reciente, que está más a la derecha).
  const eligible = TICKS_MS
    .filter((t) => t.at <= windowMs)
    .map((t) => ({ ...t, pos: posPctForElapsedMs(t.at, windowMs) }))
    .sort((a, b) => b.pos - a.pos); // derecha (más reciente) primero
  const ticks: typeof eligible = [];
  for (const t of eligible) {
    const collides = ticks.some(
      (kept) => Math.abs(kept.pos - t.pos) < TICK_MIN_GAP_PCT,
    );
    if (!collides) ticks.push(t);
  }
  return (
    <>
      {/* Baseline */}
      <div
        className="absolute left-3 right-3 h-px bg-default-200"
        style={{ top: `${metrics.baselineTopPct}%` }}
        aria-hidden
      />
      {/* Ticks */}
      {ticks.map((t) => {
        return (
          <div
            key={t.label}
            className="absolute -translate-x-1/2 flex flex-col items-center"
            style={{
              left: `calc(0.75rem + (100% - 1.5rem) * ${t.pos / 100})`,
              top: `${metrics.baselineTopPct}%`,
            }}
            aria-hidden
          >
            <div className="w-px h-1.5 bg-default-300 -mt-0.5" />
            {variant === "full" && metrics.showAxisLabels && (
              <span
                className={
                  "mt-1 " + metrics.labelSize + " text-default-500 " +
                  "whitespace-nowrap"
                }
              >
                {t.label}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}

function DotMarker(
  { dot, metrics, variant }: {
    dot: PlottedDot;
    metrics: Metrics;
    variant: Variant;
  },
) {
  const git = dot.wt.git;
  const opacityClass = dot.outOfWindow ? "opacity-50" : "opacity-100";

  const tooltipRows = [
    {
      label: "Autor",
      value: git?.head_author ?? "—",
    },
    {
      label: "Hace",
      value: formatRelative(dot.elapsedMs),
    },
    ...(git?.ref ? [{ label: "Ref", value: git.ref }] : []),
    ...(git?.head_short ? [{ label: "HEAD", value: git.head_short }] : []),
    ...(dot.isDirty
      ? [{ label: "Estado", value: "modificado", color: "bg-warning" }]
      : []),
  ];

  const bgCls = KIND_BG[dot.kind];
  const borderCls = KIND_BORDER[dot.kind];

  const labelOffset = variant === "full"
    ? (dot.labelAbove ? "-top-4" : "top-3")
    : "";

  return (
    <Tooltip
      content={
        <ChartTooltipCard
          title={dot.wt.label}
          subtitle={
            dot.isApplied
              ? "worktree activo"
              : dot.kind === "canonical"
                ? "canonical"
                : dot.kind === "lease"
                  ? "lease"
                  : undefined
          }
          rows={tooltipRows}
          footer={git?.head_subject}
        />
      }
      classNames={CHART_TOOLTIP_CLASSES}
      placement="top"
      delay={150}
    >
      <div
        tabIndex={0}
        className={
          "absolute -translate-x-1/2 -translate-y-1/2 " +
          "flex items-center justify-center cursor-default " +
          opacityClass + " transition-opacity focus:opacity-100"
        }
        style={{
          left: `calc(0.75rem + (100% - 1.5rem) * ${dot.posPct / 100})`,
          top: `${metrics.baselineTopPct}%`,
        }}
      >
        {/* Halo warning si dirty */}
        {dot.isDirty && (
          <span
            aria-hidden
            className="absolute rounded-full bg-warning/25 border-2 border-warning"
            style={{ width: metrics.haloSize, height: metrics.haloSize }}
          />
        )}
        {/* Ring del kind si es applied */}
        {dot.isApplied && (
          <span
            aria-hidden
            className={"absolute rounded-full border-2 " + borderCls}
            style={{ width: metrics.ringSize, height: metrics.ringSize }}
          />
        )}
        {/* Dot principal */}
        <span
          aria-hidden
          className={"rounded-full " + bgCls}
          style={{ width: metrics.dotSize, height: metrics.dotSize }}
        />
        {/* Label del worktree (variante full) */}
        {metrics.showLabels && (
          <span
            className={
              "absolute " + labelOffset + " " + metrics.labelSize +
              " whitespace-nowrap px-1 " +
              (dot.isApplied
                ? "font-semibold text-foreground"
                : "text-default-600")
            }
          >
            {truncate(dot.wt.label, 16)}
          </span>
        )}
      </div>
    </Tooltip>
  );
}

function TimelineLegend({ hasDirty }: { hasDirty: boolean }) {
  return (
    <div className="flex items-center gap-3 text-[10px] text-default-500 flex-wrap px-3">
      <span className="flex items-center gap-1">
        <span
          aria-hidden
          className="rounded-full bg-primary"
          style={{ width: 8, height: 8 }}
        />
        canonical
      </span>
      <span className="flex items-center gap-1">
        <span
          aria-hidden
          className="rounded-full bg-secondary"
          style={{ width: 8, height: 8 }}
        />
        lease
      </span>
      {hasDirty && (
        <span className="flex items-center gap-1">
          <span
            aria-hidden
            className="rounded-full bg-warning/20 border border-warning"
            style={{ width: 10, height: 10 }}
          />
          con cambios sin commitear
        </span>
      )}
      <span className="ml-auto italic">
        eje log 7d — hover para detalle
      </span>
    </div>
  );
}

/** Escala logarítmica: elapsedMs [0, windowMs] → posición 0-100 (izq a der).
 *  Con log10 el presente ocupa la mayor parte del ancho. */
function posPctForElapsedMs(elapsedMs: number, windowMs: number): number {
  const ratio = Math.min(1, Math.max(0, elapsedMs / windowMs));
  const xFromRight = Math.log10(1 + 9 * ratio); // 0 → 0, 1 → 1
  return (1 - xFromRight) * 100;
}

function plotDots(
  worktrees: MountWorktreeItem[],
  appliedLabel: string | null,
  now: number,
  windowMs: number,
  metrics: Metrics,
): PlottedDot[] {
  const raw = worktrees
    .map<Omit<PlottedDot, "labelAbove"> | null>((wt) => {
      const git = wt.git;
      if (!git || !git.head_at) return null;
      const t = Date.parse(git.head_at);
      if (Number.isNaN(t)) return null;
      const elapsedMs = Math.max(0, now - t);
      const outOfWindow = elapsedMs > windowMs;
      const kind: PlottedDot["kind"] =
        wt.kind === "canonical" || wt.label === "canonical"
          ? "canonical"
          : wt.kind === "lease"
            ? "lease"
            : "other";
      return {
        key: wt.label,
        wt,
        posPct: posPctForElapsedMs(
          Math.min(elapsedMs, windowMs),
          windowMs,
        ),
        elapsedMs,
        outOfWindow,
        isApplied: appliedLabel != null && wt.label === appliedLabel,
        isDirty: !!git.dirty,
        kind,
      };
    })
    .filter((d): d is Omit<PlottedDot, "labelAbove"> => d !== null)
    .sort((a, b) => a.posPct - b.posPct);

  // Collision resolver: si dos dots están a menos de minGapPct, alterno label
  // arriba/abajo del baseline para que no se pisen.
  const result: PlottedDot[] = [];
  for (let i = 0; i < raw.length; i++) {
    const prev = result[i - 1];
    const collision = prev != null &&
      (raw[i].posPct - prev.posPct) < metrics.minGapPct;
    result.push({
      ...raw[i],
      labelAbove: collision ? !prev.labelAbove : true,
    });
  }
  return result;
}

function describeForAria(dots: PlottedDot[]): string {
  const applied = dots.find((d) => d.isApplied) ?? dots[0];
  const author = applied.wt.git?.head_author;
  const parts: string[] = [
    `Timeline con ${dots.length} worktree${dots.length === 1 ? "" : "s"}.`,
  ];
  if (author) {
    parts.push(
      `Actividad más reciente en ${applied.wt.label} por ${author}, ${
        formatRelative(applied.elapsedMs)
      }${applied.isDirty ? ", con cambios sin commitear" : ""}.`,
    );
  }
  return parts.join(" ");
}

function formatRelative(elapsedMs: number): string {
  if (elapsedMs < 60_000) return "hace segundos";
  const min = Math.floor(elapsedMs / 60_000);
  if (min < 60) return RELATIVE_FMT.format(-min, "minute");
  const hr = Math.floor(min / 60);
  if (hr < 24) return RELATIVE_FMT.format(-hr, "hour");
  const day = Math.floor(hr / 24);
  if (day < 7) return RELATIVE_FMT.format(-day, "day");
  const week = Math.floor(day / 7);
  return RELATIVE_FMT.format(-week, "week");
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}
