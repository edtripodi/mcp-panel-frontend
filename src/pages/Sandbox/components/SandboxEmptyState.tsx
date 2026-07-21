import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import {
  AlertCircle,
  Bot,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Server,
} from "lucide-react";
import { Fragment, useCallback, useMemo, useRef } from "react";
import type { LocalDev } from "../../../api/types";
import { DevName } from "../../../components/DevName";
import type { ServiceDetailTab } from "../types/serviceDetailTab";
import type { ServiceRow } from "./ServiceRow";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";
import { LeaseGraph } from "./lease-graph/LeaseGraph";

export interface SandboxEmptyStateProps {
  rows: ServiceRow[];
  hasFilters: boolean;
  devsById: Map<number, LocalDev>;
  /** Callback para abrir el detalle de un service. `tab` opcional para
   *  saltar directo a una tab distinta a "summary" (ej. auto-feature card
   *  → pipeline). */
  onSelectSlug: (slug: string, tab?: ServiceDetailTab) => void;
}

type SandboxStatus = "canonical" | "leased" | "queued" | "uninitialized";

const STATUS_ORDER: SandboxStatus[] = [
  "canonical", "leased", "queued", "uninitialized",
];

/** Metadata visual + copy corto por estado. Los colores empatan con el `dot`
 *  de `CompactServiceCard` para preservar la consistencia visual entre el
 *  sidebar de la izquierda y el strip global. */
const STATUS_META: Record<
  SandboxStatus,
  { label: string; bg: string; text: string; ring: string; blurb: string }
> = {
  canonical: {
    label: "Canonical libre",
    bg: "bg-success",
    text: "text-success-700",
    ring: "ring-success-300",
    blurb: "El worktree canonical está aplicado y nadie tiene lease.",
  },
  leased: {
    label: "Con lease",
    bg: "bg-warning",
    text: "text-warning-700",
    ring: "ring-warning-300",
    blurb:
      "Un dev o el auto-fixer tomó el sandbox — no hagas flips concurrentes.",
  },
  queued: {
    label: "Con cola",
    bg: "bg-danger",
    text: "text-danger-700",
    ring: "ring-danger-300",
    blurb: "Hay pedidos esperando: el próximo mount espera a que se libere.",
  },
  uninitialized: {
    label: "Sin inicializar",
    bg: "bg-default-300",
    text: "text-default-600",
    ring: "ring-default-200",
    blurb: "El sandbox no se creó en disco todavía.",
  },
};

function statusOf(row: ServiceRow): SandboxStatus {
  const m = row.mount;
  if (!m || !m.initialized) return "uninitialized";
  if (m.queue_length > 0) return "queued";
  if (m.held_by_dev_id != null) return "leased";
  return "canonical";
}

/** Placeholder del pane derecho cuando no hay service seleccionado. Layout
 *  full-width, sin cap de ancho: strip global con un bloque por service,
 *  counters, y drill-downs por sección (auto-features, con lease,
 *  sin inicializar). */
export function SandboxEmptyState(
  { rows, hasFilters, devsById, onSelectSlug }: SandboxEmptyStateProps,
) {
  const total = rows.length;

  const buckets = useMemo(() => {
    const acc: Record<SandboxStatus, ServiceRow[]> = {
      canonical: [], leased: [], queued: [], uninitialized: [],
    };
    for (const r of rows) acc[statusOf(r)].push(r);
    return acc;
  }, [rows]);

  const autoFeatureRows = rows.filter((r) => r.linkedFeatureJob != null);
  const leasedRows = buckets.leased;
  const uninitializedRows = buckets.uninitialized;

  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      <div className="w-full py-3 px-4 flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto">
        {total > 0 && (
          <section
            aria-labelledby="sandbox-strip-title"
            className="flex flex-col gap-1"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3
                id="sandbox-strip-title"
                className="text-[11px] uppercase tracking-wide font-semibold text-default-500"
              >
                Panorama del catálogo
              </h3>
              <span className="text-[11px] text-default-500">
                {hasFilters
                  ? `${total} services visibles con el filtro actual`
                  : `${total} sandboxes en total`}
              </span>
            </div>
            <SandboxStrip
              rows={rows}
              devsById={devsById}
              onSelectSlug={onSelectSlug}
            />
            <StatusLegend
              buckets={buckets}
              autoFeatureCount={autoFeatureRows.length}
            />
          </section>
        )}

        {autoFeatureRows.length > 0 && (
          <Section
            title="Auto-features en curso"
            icon={<Bot size={14} />}
            hint="Cada card salta directo a la tab Pipeline del service."
          >
            <AutoFeatureCarousel
              rows={autoFeatureRows}
              onOpen={(slug) => onSelectSlug(slug, "pipeline")}
            />
          </Section>
        )}

        <section className="flex flex-col gap-2 md:flex-1 md:min-h-0">
          <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <KeyRound size={14} />
              <h3 className="text-sm font-semibold">
                Sandboxes con lease activo
              </h3>
            </span>
            <span className="text-xs text-default-400">
              — Pasá el mouse sobre un sandbox para explorar sus worktrees; clickeá para abrir el detalle completo.
            </span>
          </div>
          <div className="md:flex-1 md:min-h-0">
            <LeaseGraph
              rows={leasedRows}
              devsById={devsById}
              onSelectSlug={(slug) => onSelectSlug(slug)}
            />
          </div>
        </section>

        {uninitializedRows.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap rounded-md border border-danger-200 bg-danger-50 px-3 py-1.5">
            <Tooltip
              content="Requieren un mount inicial para poder correr worktrees."
              placement="top"
              delay={150}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-danger cursor-help">
                <AlertCircle size={12} />
                Sin inicializar ({uninitializedRows.length}):
              </span>
            </Tooltip>
            <div className="flex flex-wrap gap-1">
              {uninitializedRows.map((r) => (
                <button
                  key={r.service.slug}
                  type="button"
                  onClick={() => onSelectSlug(r.service.slug)}
                  className="inline-flex items-center gap-1 rounded border border-danger-200 bg-content1 hover:bg-danger-100 transition px-1.5 py-0.5 text-[11px]"
                >
                  <Server size={10} className="text-danger" />
                  <code className="text-danger-700">{r.service.slug}</code>
                </button>
              ))}
            </div>
          </div>
        )}

        {hasFilters && (
          <p className="text-xs text-default-400 text-center">
            El strip, los contadores y las secciones reflejan sólo los
            services que pasan los filtros actuales.
          </p>
        )}
      </div>
    </div>
  );
}

interface SandboxStripProps {
  rows: ServiceRow[];
  devsById: Map<number, LocalDev>;
  onSelectSlug: (slug: string, tab?: ServiceDetailTab) => void;
}

/** Strip full-width unificado: barra apilada + squares. Cada bloque es un
 *  service — flex-1 uniforme, color por status, ordenados por status +
 *  alfabético. Gap sutil entre grupos de status para leer la barra apilada
 *  a ojo. Ring azul en services con auto-feature en curso. */
function SandboxStrip(
  { rows, devsById, onSelectSlug }: SandboxStripProps,
) {
  const sorted = useMemo(() => {
    const statusIdx = (r: ServiceRow) => STATUS_ORDER.indexOf(statusOf(r));
    return [...rows].sort((a, b) => {
      const di = statusIdx(a) - statusIdx(b);
      if (di !== 0) return di;
      return a.service.slug.localeCompare(b.service.slug);
    });
  }, [rows]);

  return (
    <div
      role="list"
      aria-label="Sandboxes del catálogo, agrupados por estado"
      className="w-full flex h-12 rounded-lg overflow-hidden border border-divider bg-content1"
    >
      {sorted.map((row, i) => {
        const status = statusOf(row);
        const prevStatus = i > 0 ? statusOf(sorted[i - 1]) : null;
        const isNewGroup = prevStatus !== null && prevStatus !== status;
        return (
          <Fragment key={row.service.slug}>
            {isNewGroup && (
              <div
                aria-hidden
                className="w-1 flex-shrink-0 bg-content1"
              />
            )}
            <StripBlock
              row={row}
              status={status}
              devsById={devsById}
              onSelect={() => onSelectSlug(row.service.slug)}
            />
          </Fragment>
        );
      })}
    </div>
  );
}

interface StripBlockProps {
  row: ServiceRow;
  status: SandboxStatus;
  devsById: Map<number, LocalDev>;
  onSelect: () => void;
}

function StripBlock({ row, status, devsById, onSelect }: StripBlockProps) {
  const isAutoFeature = row.linkedFeatureJob != null;
  const meta = STATUS_META[status];
  return (
    <Tooltip
      content={<BlockTooltipContent row={row} status={status} devsById={devsById} />}
      placement="top"
      delay={150}
    >
      <button
        type="button"
        role="listitem"
        onClick={onSelect}
        aria-label={`${row.service.slug} — ${meta.label}`}
        className={
          "flex-1 min-w-0 h-full flex items-center justify-center " +
          "relative transition hover:brightness-110 focus:outline-none " +
          "focus-visible:ring-2 focus-visible:ring-primary focus-visible:z-10 " +
          meta.bg
        }
      >
        <span className="px-1.5 text-[11px] font-semibold text-white truncate drop-shadow-sm mix-blend-luminosity">
          {row.service.slug}
        </span>
        {isAutoFeature && (
          <span
            aria-hidden
            className="absolute inset-0 pointer-events-none rounded-none ring-2 ring-inset ring-primary"
          />
        )}
      </button>
    </Tooltip>
  );
}

interface BlockTooltipContentProps {
  row: ServiceRow;
  status: SandboxStatus;
  devsById: Map<number, LocalDev>;
}

function BlockTooltipContent(
  { row, status, devsById }: BlockTooltipContentProps,
) {
  const mount = row.mount;
  const applied = mount?.applied_label ?? "canonical";
  const holder = mount?.held_by_dev_id != null
    ? devsById.get(mount.held_by_dev_id)
    : null;
  const job = row.linkedFeatureJob;
  const meta = STATUS_META[status];
  return (
    <div className="flex flex-col gap-1 p-1 min-w-[220px]">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-divider">
        <code className="text-sm font-semibold text-foreground">
          {row.service.slug}
        </code>
        <span className={"text-[10px] uppercase font-semibold " + meta.text}>
          {meta.label}
        </span>
      </div>
      <span className="text-xs text-default-600">
        {row.service.name || "Service sin nombre"}
      </span>
      {row.service.stack && (
        <span className="text-[11px] text-default-500">
          Stack:{" "}
          <span className="text-foreground">{row.service.stack}</span>
        </span>
      )}
      <div className="flex flex-col gap-0.5 text-[11px] mt-0.5">
        <TooltipRow
          label="Applied label"
          value={<code className="text-foreground">{applied}</code>}
        />
        {holder && (
          <TooltipRow
            label="Holder"
            value={<span className="text-foreground">{holder.name || holder.email}</span>}
          />
        )}
        {mount?.expires_in_sec != null && (
          <TooltipRow
            label="TTL"
            value={<span className="text-foreground">{formatLeaseTtl(mount.expires_in_sec)}</span>}
          />
        )}
        {mount && mount.queue_length > 0 && (
          <TooltipRow
            label="Cola"
            value={<span className="text-danger">{mount.queue_length}</span>}
          />
        )}
        {mount && mount.worktrees_count > 0 && (
          <TooltipRow
            label="Worktrees"
            value={<span className="text-foreground">{mount.worktrees_count}</span>}
          />
        )}
        {job && (
          <TooltipRow
            label="Auto-feature"
            value={
              <span className="text-primary">
                #{job.id} · plan #{job.plan_id} · {job.status}
              </span>
            }
          />
        )}
      </div>
      <p className="text-[11px] text-default-500 italic border-t border-divider pt-1 mt-0.5">
        {meta.blurb}
      </p>
      <p className="text-[10px] text-default-400 mt-0.5">
        Click para abrir el detalle.
      </p>
    </div>
  );
}

function TooltipRow(
  { label, value }: { label: string; value: React.ReactNode },
) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-default-500">{label}</span>
      {value}
    </div>
  );
}

interface StatusLegendProps {
  buckets: Record<SandboxStatus, ServiceRow[]>;
  autoFeatureCount: number;
}

/** Doble propósito: legend de colores del strip + counters por status.
 *  Reemplaza al grid de `Counter` cards para bajar altura vertical. */
function StatusLegend({ buckets, autoFeatureCount }: StatusLegendProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-default-600">
      {STATUS_ORDER.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span
            className={"inline-block w-2.5 h-2.5 rounded-sm " + STATUS_META[s].bg}
          />
          <span>
            {STATUS_META[s].label} ({buckets[s].length})
          </span>
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block w-2.5 h-2.5 rounded-sm bg-default-100 ring-2 ring-primary" />
        <span>
          Auto-feature en curso ({autoFeatureCount})
        </span>
      </span>
    </div>
  );
}

interface SectionProps {
  title: string;
  icon: React.ReactNode;
  hint?: string;
  tone?: "default" | "danger";
  children: React.ReactNode;
}

function Section({ title, icon, hint, tone = "default", children }: SectionProps) {
  const titleClass = tone === "danger" ? "text-danger" : "text-foreground";
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={"inline-flex items-center gap-1.5 " + titleClass}>
          {icon}
          <h3 className="text-sm font-semibold">{title}</h3>
        </span>
        {hint && (
          <span className="text-xs text-default-400">— {hint}</span>
        )}
      </div>
      {children}
    </section>
  );
}

interface AutoFeatureCarouselProps {
  rows: ServiceRow[];
  onOpen: (slug: string) => void;
}

/** Grid cuando <=3 cards; carousel horizontal cuando >3. El carousel usa
 *  scroll nativo con snap + scrollbar oculta y muestra flechas sutiles
 *  a los lados que llaman `scrollBy` sobre el ancho de una card. */
function AutoFeatureCarousel({ rows, onOpen }: AutoFeatureCarouselProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const scrollByCard = useCallback((dir: "left" | "right") => {
    const container = containerRef.current;
    if (!container) return;
    const first = container.firstElementChild;
    const width = first instanceof HTMLElement
      ? first.offsetWidth + 8
      : container.clientWidth / 3;
    container.scrollBy({
      left: dir === "left" ? -width : width,
      behavior: "smooth",
    });
  }, []);

  if (rows.length <= 3) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
        {rows.map((r) => (
          <AutoFeatureCard
            key={r.service.slug}
            row={r}
            onOpen={() => onOpen(r.service.slug)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        role="list"
        aria-label={`Auto-features en curso (${rows.length})`}
        className={
          "flex overflow-x-auto snap-x snap-mandatory gap-2 " +
          "scroll-smooth [scrollbar-width:none] " +
          "[-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        }
      >
        {rows.map((r) => (
          <div
            key={r.service.slug}
            role="listitem"
            className={
              "flex-none snap-start " +
              "basis-full md:basis-[calc(50%-4px)] xl:basis-[calc(33.333%-6px)]"
            }
          >
            <AutoFeatureCard
              row={r}
              onOpen={() => onOpen(r.service.slug)}
            />
          </div>
        ))}
      </div>

      <Button
        isIconOnly
        size="sm"
        variant="flat"
        aria-label="Auto-features anteriores"
        onPress={() => scrollByCard("left")}
        className={
          "absolute left-1 top-1/2 -translate-y-1/2 z-10 " +
          "min-w-7 w-7 h-7 rounded-full bg-content1/80 backdrop-blur-sm " +
          "border border-divider shadow-sm opacity-70 hover:opacity-100"
        }
      >
        <ChevronLeft size={14} />
      </Button>
      <Button
        isIconOnly
        size="sm"
        variant="flat"
        aria-label="Auto-features siguientes"
        onPress={() => scrollByCard("right")}
        className={
          "absolute right-1 top-1/2 -translate-y-1/2 z-10 " +
          "min-w-7 w-7 h-7 rounded-full bg-content1/80 backdrop-blur-sm " +
          "border border-divider shadow-sm opacity-70 hover:opacity-100"
        }
      >
        <ChevronRight size={14} />
      </Button>
    </div>
  );
}

interface AutoFeatureCardProps {
  row: ServiceRow;
  onOpen: () => void;
}

function AutoFeatureCard({ row, onOpen }: AutoFeatureCardProps) {
  const job = row.linkedFeatureJob!;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full h-full text-left rounded-md border border-divider bg-content1 hover:border-primary hover:bg-primary-50 transition p-3 flex flex-col gap-1"
    >
      <div className="flex items-center justify-between gap-2">
        <code className="text-sm font-semibold text-foreground truncate">
          {row.service.slug}
        </code>
        <Chip size="sm" variant="flat" color="warning">
          #{job.id}
        </Chip>
      </div>
      <span className="text-xs text-default-500 truncate">
        {row.service.name || "Service sin nombre"}
      </span>
      <div className="flex items-center justify-between gap-2 mt-0.5">
        <span className="text-xs text-default-600">
          plan #{job.plan_id}
        </span>
        <Chip size="sm" variant="flat">
          {job.status}
        </Chip>
      </div>
    </button>
  );
}

