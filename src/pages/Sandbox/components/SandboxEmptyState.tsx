import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import {
  AlertCircle,
  Bot,
  KeyRound,
  Layers,
  MousePointer2,
  Server,
} from "lucide-react";
import { Fragment, useMemo } from "react";
import type { LocalDev } from "../../../api/types";
import { DevName } from "../../../components/DevName";
import type { ServiceDetailTab } from "./ServiceDetailTabs";
import type { ServiceRow } from "./ServiceRow";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";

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
    <div className="h-full w-full overflow-y-auto">
      <div className="w-full py-6 px-4 flex flex-col gap-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="inline-flex items-center gap-2 text-default-600">
            <MousePointer2 size={16} />
            <p className="text-sm font-medium">
              Elegí un service para ver su detalle.
            </p>
          </div>
          <p className="text-xs text-default-500 max-w-xl">
            Podés hacerlo desde el sidebar de la izquierda o directamente
            desde el strip global de abajo — cada bloque es un sandbox.
          </p>
        </div>

        {total > 0 && (
          <section
            aria-labelledby="sandbox-strip-title"
            className="flex flex-col gap-2"
          >
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <h3
                id="sandbox-strip-title"
                className="text-sm font-semibold text-foreground"
              >
                Panorama del catálogo
              </h3>
              <span className="text-xs text-default-500">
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
            <StatusLegend buckets={buckets} />
          </section>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Counter
            icon={<Layers size={16} />}
            label={hasFilters ? "Visibles" : "Services"}
            value={total}
          />
          <Counter
            icon={<KeyRound size={16} />}
            label="Con lease activo"
            value={leasedRows.length}
            tone={leasedRows.length > 0 ? "primary" : "default"}
          />
          <Counter
            icon={<Bot size={16} />}
            label="Auto-feature en curso"
            value={autoFeatureRows.length}
            tone={autoFeatureRows.length > 0 ? "warning" : "default"}
          />
          <Counter
            icon={<AlertCircle size={16} />}
            label="Sin inicializar"
            value={uninitializedRows.length}
            tone={uninitializedRows.length > 0 ? "danger" : "default"}
          />
        </div>

        {autoFeatureRows.length > 0 && (
          <Section
            title="Auto-features en curso"
            icon={<Bot size={14} />}
            hint="Cada card salta directo a la tab Pipeline del service."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {autoFeatureRows.map((r) => (
                <AutoFeatureCard
                  key={r.service.slug}
                  row={r}
                  onOpen={() => onSelectSlug(r.service.slug, "pipeline")}
                />
              ))}
            </div>
          </Section>
        )}

        {leasedRows.length > 0 && (
          <Section
            title="Sandboxes con lease activo"
            icon={<KeyRound size={14} />}
            hint="Coordiná antes de tomar el mount si alguien ya lo tiene."
          >
            <ul className="flex flex-col divide-y divide-divider rounded-md border border-divider bg-content1">
              {leasedRows.map((r) => (
                <li key={r.service.slug}>
                  <LeaseRow
                    row={r}
                    devsById={devsById}
                    onOpen={() => onSelectSlug(r.service.slug)}
                  />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {uninitializedRows.length > 0 && (
          <Section
            title="Sandboxes sin inicializar"
            icon={<AlertCircle size={14} />}
            tone="danger"
            hint="Requieren un mount inicial para poder correr worktrees."
          >
            <ul className="flex flex-wrap gap-1.5">
              {uninitializedRows.map((r) => (
                <li key={r.service.slug}>
                  <button
                    type="button"
                    onClick={() => onSelectSlug(r.service.slug)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-danger-200 bg-danger-50 hover:bg-danger-100 transition px-2 py-1 text-xs"
                  >
                    <Server size={12} className="text-danger" />
                    <code className="text-danger-700">{r.service.slug}</code>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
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
      className="w-full flex h-16 rounded-lg overflow-hidden border border-divider bg-content1"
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
}

function StatusLegend({ buckets }: StatusLegendProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-default-600">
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
        <span>Con auto-feature en curso</span>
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
      className="text-left rounded-md border border-divider bg-content1 hover:border-primary hover:bg-primary-50 transition p-3 flex flex-col gap-1"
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

interface LeaseRowProps {
  row: ServiceRow;
  devsById: Map<number, LocalDev>;
  onOpen: () => void;
}

function LeaseRow({ row, devsById, onOpen }: LeaseRowProps) {
  const mount = row.mount!;
  const applied = mount.applied_label ?? "canonical";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left px-3 py-2 flex items-center gap-3 hover:bg-default-100 transition"
    >
      <div className="min-w-0 flex-1">
        <code className="text-xs font-semibold text-foreground block truncate">
          {row.service.slug}
        </code>
        <span className="text-xs text-default-500 block truncate">
          {row.service.name || "Service sin nombre"}
        </span>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <DevName devId={mount.held_by_dev_id!} devsById={devsById} />
        <code className="text-xs text-warning-700 bg-warning-50 rounded px-1.5 py-0.5">
          {applied}
        </code>
      </div>
    </button>
  );
}

interface CounterProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone?: "default" | "primary" | "warning" | "danger";
}

function Counter({ icon, label, value, tone = "default" }: CounterProps) {
  const toneClass =
    tone === "primary"
      ? "text-primary"
      : tone === "warning"
        ? "text-warning"
        : tone === "danger"
          ? "text-danger"
          : "text-foreground";
  return (
    <div className="flex flex-col items-start gap-1 rounded-md border border-divider p-3 bg-content1">
      <div className="flex items-center gap-1.5 text-default-500 text-xs uppercase tracking-wide">
        {icon}
        <span>{label}</span>
      </div>
      <span className={"text-2xl font-semibold leading-none " + toneClass}>
        {value}
      </span>
    </div>
  );
}
