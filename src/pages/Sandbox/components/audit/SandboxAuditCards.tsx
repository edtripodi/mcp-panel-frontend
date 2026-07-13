import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import {
  AlertTriangle, Bot, GitBranch, GitCommitHorizontal, KeyRound,
  MessageSquare, Settings2, ShieldCheck, Timer, User, Users, Workflow,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  PLAN_PENDING_KIND_VALUES,
  type LocalDev, type PlanPendingKind, type PlanPriority,
  type PlanScopeSummaryRow,
} from "../../../../api/types";
import {
  PLAN_PENDING_KIND_LABELS, PLAN_PRIORITY_LABELS,
} from "../../../../api/labels";
import { AUTO_FIXER_DEV_ID } from "../../../../api/constants";
import { DevName } from "../../../../components/DevName";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatLeaseTtl } from "../../utils/formatLeaseTtl";
import { formatRelative } from "../../utils/formatRelative";
import type { AuditRow } from "../../utils/auditRows";
import {
  appliedDiffersFromCanonical, needsHumanAttention,
  pickHeadGit,
} from "../../utils/auditRows";

const PLAN_PRIORITY_ORDER: PlanPriority[] = ["critical", "high", "med", "low"];

const PRIORITY_DOT_CLASS: Record<PlanPriority | "none", string> = {
  critical: "bg-danger",
  high: "bg-warning",
  med: "bg-primary",
  low: "bg-default-400",
  none: "bg-default-300",
};

/** Alineado con `PENDING_KIND_DOT_CLASS` de PlansSummaryTable (mismo mapa
 *  color-por-categoría UX). Se duplica local a este componente para no
 *  cruzar dependencias entre módulos. */
const PENDING_KIND_DOT_CLASS: Record<PlanPendingKind, string> = {
  question: "bg-primary",
  approval: "bg-warning",
  attention: "bg-danger",
};

const PENDING_KIND_CHIP_COLOR: Record<
  PlanPendingKind,
  "primary" | "warning" | "danger"
> = {
  question: "primary",
  approval: "warning",
  attention: "danger",
};

function PendingKindIcon({ kind }: { kind: PlanPendingKind }) {
  if (kind === "attention") return <AlertTriangle size={12} />;
  if (kind === "approval") return <ShieldCheck size={12} />;
  return <MessageSquare size={12} />;
}

const HEAD_SUBJECT_MAX_CHARS = 90;
/** TTL como ratio del máximo esperado (30 minutos) para pintar la barra
 *  del lease. Valor conservador: leases más largos capean al 100%. */
const TTL_MAX_SEC = 30 * 60;

export interface SandboxAuditCardsProps {
  rows: AuditRow[];
  devsById: Map<number, LocalDev>;
  selectedSlug: string | null;
  onSelectSlug: (slug: string) => void;
  onRequestMount: (row: AuditRow) => void;
  isLoading: boolean;
  hasFilters: boolean;
  /** Click en el chip pipeline "plan #N" → abre el modal de detalle del plan. */
  onOpenPlan?: (planId: number) => void;
  /** Feature requests con acción humana pendiente por service.slug. Alimenta
   *  el bloque "FRs pendientes" de cada card. `undefined` cuando el fetch aún
   *  no llegó — el bloque se oculta sin ruido. */
  frPendingBySlug?: Map<string, PlanScopeSummaryRow>;
}

/** Vista "cards" del dashboard de auditoría. Grid responsive (1/2/3 col
 *  según viewport). Cada card muestra el estado rico del sandbox y expone
 *  los cross-links accionables ("Ver detalle" abre el panel derecho;
 *  "Gestionar" navega a /sandbox?view=services&slug=<>; "Pedir mount" abre
 *  el modal cuando el sandbox está libre y el user puede tomar leases).
 *  Gates de management: mismo criterio que `MountActionsBar` (staff-BE del
 *  slug o admin, via `useWorkspace().has`). */
export function SandboxAuditCards({
  rows, devsById, selectedSlug, onSelectSlug, onRequestMount,
  isLoading, hasFilters, onOpenPlan, frPendingBySlug,
}: SandboxAuditCardsProps) {
  const { has, isAdmin } = useWorkspace();

  if (isLoading && rows.length === 0) {
    return (
      <p className="text-xs text-default-500 p-4">
        Cargando estado del sandbox…
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="text-xs text-default-500 p-4">
        {hasFilters
          ? "Ningún sandbox coincide con los filtros."
          : "No hay sandboxes activos ahora."}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-1">
      {rows.map((row) => {
        const canRequest = isAdmin
          || has("create_plan", { type: "service", id: row.service.slug });
        return (
          <SandboxAuditCard
            key={row.service.slug}
            row={row}
            devsById={devsById}
            isSelected={selectedSlug === row.service.slug}
            onSelect={() => onSelectSlug(row.service.slug)}
            onRequestMount={() => onRequestMount(row)}
            canRequestMount={canRequest}
            onOpenPlan={onOpenPlan}
            frPending={frPendingBySlug?.get(row.service.slug) ?? null}
          />
        );
      })}
    </div>
  );
}

interface SandboxAuditCardProps {
  row: AuditRow;
  devsById: Map<number, LocalDev>;
  isSelected: boolean;
  onSelect: () => void;
  onRequestMount: () => void;
  canRequestMount: boolean;
  onOpenPlan?: (planId: number) => void;
  frPending: PlanScopeSummaryRow | null;
}

function SandboxAuditCard({
  row, devsById, isSelected, onSelect, onRequestMount, canRequestMount,
  onOpenPlan, frPending,
}: SandboxAuditCardProps) {
  const git = pickHeadGit(row.mount);
  const lease = row.mount?.lease ?? null;
  const holderId = lease?.held_by_dev_id ?? row.bulk.held_by_dev_id ?? null;
  const holderKind = lease?.held_by_kind ?? null;
  const expiresInSec = lease?.expires_in_sec ?? row.bulk.expires_in_sec ?? null;
  const isFree = holderId == null;
  const differsFromCanonical = appliedDiffersFromCanonical(row.mount);
  const attention = needsHumanAttention(row);
  const ttlRatio = expiresInSec != null
    ? Math.min(1, expiresInSec / TTL_MAX_SEC)
    : null;
  const ttlBarColor =
    ttlRatio == null
      ? "bg-default-200"
      : ttlRatio <= 0.1
        ? "bg-danger"
        : ttlRatio <= 0.3
          ? "bg-warning"
          : "bg-success";

  return (
    <article
      className={
        "flex flex-col rounded-lg border transition-shadow bg-content1 "
        + "focus-within:ring-2 focus-within:ring-primary "
        + (isSelected
          ? "border-primary shadow-md"
          : attention
            ? "border-danger-200 hover:shadow-md"
            : "border-divider hover:shadow-md")
      }
    >
      {/* Header: slug + stack + status pill (attention / lease kind / free) */}
      <header className="flex items-start justify-between gap-2 px-3 pt-3 pb-2 border-b border-divider">
        <div className="flex flex-col min-w-0">
          <code className="text-sm font-semibold text-foreground truncate">
            {row.service.slug}
          </code>
          {row.service.stack && (
            <span className="text-[11px] text-default-500 truncate">
              {row.service.stack}
            </span>
          )}
        </div>
        {attention ? (
          <Chip
            size="sm"
            variant="flat"
            color="danger"
            startContent={<AlertTriangle size={12} />}
          >
            Necesita atención
          </Chip>
        ) : isFree ? (
          <Chip size="sm" variant="flat" color="default">Libre</Chip>
        ) : holderKind === "autofix" ? (
          <Chip
            size="sm"
            variant="flat"
            color="secondary"
            startContent={<Bot size={12} />}
          >
            Auto-fixer
          </Chip>
        ) : (
          <Chip
            size="sm"
            variant="flat"
            color="primary"
            startContent={<User size={12} />}
          >
            Dev
          </Chip>
        )}
      </header>

      {/* Body: applied + branch + commit + author */}
      <div className="flex-1 px-3 py-2 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-default-500 uppercase tracking-wide">
            Corriendo:
          </span>
          {row.bulk.applied_label ? (
            <>
              <Chip
                size="sm"
                variant="flat"
                color={
                  row.bulk.applied_label === "canonical" ? "default" : "secondary"
                }
              >
                {row.bulk.applied_label}
              </Chip>
              {differsFromCanonical === true && (
                <AppTooltip
                  variant="action"
                  title="El HEAD del worktree corriendo no coincide con canonical."
                >
                  <Chip size="sm" variant="bordered" color="warning">
                    ≠ canonical
                  </Chip>
                </AppTooltip>
              )}
            </>
          ) : (
            <span className="text-default-400">—</span>
          )}
        </div>

        <div className="flex items-center gap-1 text-default-700">
          <GitBranch size={12} className="text-default-400 flex-shrink-0" />
          {git?.ref ? (
            <>
              <code className="truncate">{git.ref}</code>
              {git.dirty && (
                <Chip size="sm" variant="flat" color="warning">
                  dirty
                </Chip>
              )}
            </>
          ) : (
            <span className="text-default-400">sin branch</span>
          )}
        </div>

        <div className="flex items-center gap-1 text-default-700 min-w-0">
          <GitCommitHorizontal size={12} className="text-default-400 flex-shrink-0" />
          {git?.head_short ? (
            <AppTooltip
              variant="action"
              title={
                git.head_subject
                  ? `${git.head_sha} · ${git.head_subject}`
                  : (git.head_sha ?? git.head_short)
              }
            >
              <span className="flex items-center gap-1 min-w-0">
                <code>{git.head_short}</code>
                {git.head_subject && (
                  <span className="truncate text-default-500">
                    {truncate(git.head_subject, HEAD_SUBJECT_MAX_CHARS)}
                  </span>
                )}
              </span>
            </AppTooltip>
          ) : (
            <span className="text-default-400">sin commit</span>
          )}
        </div>

        <div className="flex items-center gap-1 text-default-700">
          <User size={12} className="text-default-400 flex-shrink-0" />
          {git?.head_author ? (
            <span title={git.head_author_email ?? undefined} className="truncate">
              {git.head_author}
              {git.head_at && (
                <AppTooltip variant="action" title={formatDateTime(git.head_at)}>
                  <span className="text-default-400 ml-1">
                    · {formatRelative(git.head_at)}
                  </span>
                </AppTooltip>
              )}
            </span>
          ) : (
            <span className="text-default-400">sin autor</span>
          )}
        </div>
      </div>

      {/* Lease block: holder + TTL bar + queue */}
      <div className="px-3 py-2 border-t border-divider space-y-1.5 text-xs">
        <div className="flex items-center gap-1.5 text-default-700">
          <KeyRound size={12} className="text-default-400 flex-shrink-0" />
          {holderId != null ? (
            <>
              {holderKind === "autofix"
                ? <Bot size={12} className="text-secondary" />
                : holderId === AUTO_FIXER_DEV_ID
                  ? <Bot size={12} className="text-secondary" />
                  : <User size={12} className="text-default-400" />}
              <DevName devId={holderId} devsById={devsById} />
              <span className="ml-auto text-default-400 tabular-nums">
                {formatLeaseTtl(expiresInSec)}
              </span>
            </>
          ) : (
            <span className="text-default-500">Sin lease · libre para tomar</span>
          )}
        </div>
        {ttlRatio != null && (
          <div
            className="h-1 rounded-full bg-default-100 overflow-hidden"
            aria-label="TTL restante del lease"
          >
            <div
              className={`h-full ${ttlBarColor} transition-all`}
              style={{ width: `${Math.round(ttlRatio * 100)}%` }}
            />
          </div>
        )}
        {row.bulk.queue_length > 0 && (
          <div className="flex items-center gap-1 text-warning-700">
            <Users size={12} className="flex-shrink-0" />
            <span>
              {row.bulk.queue_length} dev
              {row.bulk.queue_length === 1 ? "" : "s"} esperando
            </span>
          </div>
        )}
      </div>

      {/* FRs pendientes del scope service. Se pinta cuando el summary
          `?awaiting_human=true&kind_in=feature_request` reportó carga para
          este slug — total + breakdown por categoría UX (question/approval/
          attention) + prioridad. Los chips llevan a /feature-requests con
          filtros pre-cargados por scope + `pending_action` cuando aplica. */}
      {frPending && frPending.awaiting_human != null && frPending.awaiting_human > 0 && (
        <FrPendingBlock slug={row.service.slug} summary={frPending} />
      )}

      {/* Pipeline chip (si aplica). Cuando `onOpenPlan` está seteado, el
          chip es un botón que abre el modal del plan asociado; sin el
          callback queda como chip informativo con tooltip. */}
      {row.linkedFeatureJob && (
        <div className="px-3 py-2 border-t border-divider">
          <AppTooltip
            variant="action"
            title={
              onOpenPlan
                ? `feature_job #${row.linkedFeatureJob.id} · plan #${row.linkedFeatureJob.plan_id} · ${row.linkedFeatureJob.status} · click para abrir el detalle del plan`
                : `feature_job #${row.linkedFeatureJob.id} · plan #${row.linkedFeatureJob.plan_id} · ${row.linkedFeatureJob.status}`
            }
          >
            {onOpenPlan ? (
              <button
                type="button"
                onClick={() => onOpenPlan(row.linkedFeatureJob!.plan_id)}
                aria-label={`Abrir plan #${row.linkedFeatureJob.plan_id}`}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
              >
                <Chip
                  size="sm"
                  variant="flat"
                  color={attention ? "danger" : "primary"}
                  startContent={
                    attention
                      ? <AlertTriangle size={12} />
                      : <Workflow size={12} />
                  }
                  className="cursor-pointer"
                >
                  plan #{row.linkedFeatureJob.plan_id} · {row.linkedFeatureJob.status}
                </Chip>
              </button>
            ) : (
              <Chip
                size="sm"
                variant="flat"
                color={attention ? "danger" : "primary"}
                startContent={
                  attention
                    ? <AlertTriangle size={12} />
                    : <Workflow size={12} />
                }
              >
                plan #{row.linkedFeatureJob.plan_id} · {row.linkedFeatureJob.status}
              </Chip>
            )}
          </AppTooltip>
        </div>
      )}

      {/* Footer: acciones */}
      <footer className="flex flex-wrap items-center gap-1 px-3 py-2 border-t border-divider">
        <Button
          size="sm"
          color="primary"
          variant="flat"
          onPress={onSelect}
          className="flex-1 min-w-[80px]"
        >
          Ver detalle
        </Button>
        <AppTooltip
          variant="action"
          title="Ir a Sandbox → Services para request / release / worktrees."
        >
          <Button
            as={Link}
            to={`/sandbox?view=services&slug=${encodeURIComponent(row.service.slug)}`}
            size="sm"
            variant="light"
            isIconOnly
            aria-label="Gestionar en services view"
          >
            <Settings2 size={14} />
          </Button>
        </AppTooltip>
        {isFree && canRequestMount && (
          <AppTooltip variant="action" title="Pedir el lease de este sandbox.">
            <Button
              size="sm"
              variant="flat"
              color="success"
              startContent={<Timer size={12} />}
              onPress={onRequestMount}
            >
              Pedir mount
            </Button>
          </AppTooltip>
        )}
      </footer>
    </article>
  );
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

interface FrPendingBlockProps {
  slug: string;
  summary: PlanScopeSummaryRow;
}

/** Bloque compacto con el resumen de FRs esperando acción humana en este
 *  service. Header: total con link a /feature-requests filtrado por scope.
 *  Segunda línea: chips por categoría UX (question/approval/attention).
 *  Tercera línea: puntitos por prioridad. Cada chip navega a la sección
 *  con `pending_action=<kind>` pre-cargado para bajar rápido al detalle. */
function FrPendingBlock({ slug, summary }: FrPendingBlockProps) {
  const total = summary.awaiting_human ?? 0;
  const byKind = summary.awaiting_by_kind;
  const scopeQuery = `scope_type=service&scope_id=${encodeURIComponent(slug)}`;
  const priorityEntries = PLAN_PRIORITY_ORDER
    .map((p) => [p, summary.by_priority[p] ?? 0] as const)
    .filter(([, count]) => count > 0);
  const hasNoPriority = (summary.no_priority ?? 0) > 0;

  return (
    <div className="px-3 py-2 border-t border-divider space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/feature-requests?${scopeQuery}&awaiting=1`}
          className="inline-flex items-center gap-1.5 text-foreground hover:text-primary transition-colors"
        >
          <Workflow size={12} className="text-default-400 flex-shrink-0" />
          <span className="font-medium">
            {total} FR{total === 1 ? "" : "s"} pendiente{total === 1 ? "" : "s"}
          </span>
        </Link>
        <span className="text-[10px] text-default-400 tabular-nums">
          {summary.open}/{summary.total} abiertos
        </span>
      </div>

      {byKind && (
        <div className="flex flex-wrap items-center gap-1">
          {PLAN_PENDING_KIND_VALUES.map((k) => {
            const count = byKind[k] ?? 0;
            if (count === 0) return null;
            return (
              <AppTooltip
                key={k}
                variant="action"
                title={`${PLAN_PENDING_KIND_LABELS[k]}: ${count}`}
              >
                <Link
                  to={`/feature-requests?${scopeQuery}&awaiting=1&pending=${k}`}
                  aria-label={`${PLAN_PENDING_KIND_LABELS[k]}: ${count}`}
                >
                  <Chip
                    size="sm"
                    variant="flat"
                    color={PENDING_KIND_CHIP_COLOR[k]}
                    startContent={<PendingKindIcon kind={k} />}
                    className="cursor-pointer"
                  >
                    {PLAN_PENDING_KIND_LABELS[k]} · {count}
                  </Chip>
                </Link>
              </AppTooltip>
            );
          })}
        </div>
      )}

      {(priorityEntries.length > 0 || hasNoPriority) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-default-600">
          <span className="text-[10px] uppercase tracking-wide text-default-400">
            Prioridad:
          </span>
          {priorityEntries.map(([p, count]) => (
            <PriorityDot
              key={p}
              className={PRIORITY_DOT_CLASS[p]}
              count={count}
              label={PLAN_PRIORITY_LABELS[p]}
            />
          ))}
          {hasNoPriority && (
            <PriorityDot
              className={PRIORITY_DOT_CLASS.none}
              count={summary.no_priority ?? 0}
              label="Sin prioridad"
            />
          )}
        </div>
      )}
    </div>
  );
}

function PriorityDot({
  className, count, label,
}: { className: string; count: number; label: string }) {
  return (
    <AppTooltip variant="action" title={`${label}: ${count}`}>
      <span className="inline-flex items-center gap-1">
        <span
          className={
            "inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 " + className
          }
        />
        <span className="tabular-nums">{count}</span>
      </span>
    </AppTooltip>
  );
}
