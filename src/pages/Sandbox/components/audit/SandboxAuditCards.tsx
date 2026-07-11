import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import {
  AlertTriangle, Bot, GitBranch, GitCommitHorizontal, KeyRound,
  Settings2, Timer, User, Users, Workflow,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { LocalDev } from "../../../../api/types";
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
  isLoading, hasFilters, onOpenPlan,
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
}

function SandboxAuditCard({
  row, devsById, isSelected, onSelect, onRequestMount, canRequestMount,
  onOpenPlan,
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
                <Tooltip content="El HEAD del worktree corriendo no coincide con canonical.">
                  <Chip size="sm" variant="bordered" color="warning">
                    ≠ canonical
                  </Chip>
                </Tooltip>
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
            <Tooltip
              content={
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
            </Tooltip>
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
                <Tooltip content={formatDateTime(git.head_at)}>
                  <span className="text-default-400 ml-1">
                    · {formatRelative(git.head_at)}
                  </span>
                </Tooltip>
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

      {/* Pipeline chip (si aplica). Cuando `onOpenPlan` está seteado, el
          chip es un botón que abre el modal del plan asociado; sin el
          callback queda como chip informativo con tooltip. */}
      {row.linkedFeatureJob && (
        <div className="px-3 py-2 border-t border-divider">
          <Tooltip
            content={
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
          </Tooltip>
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
        <Tooltip content="Ir a Sandbox → Services para request / release / worktrees.">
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
        </Tooltip>
        {isFree && canRequestMount && (
          <Tooltip content="Pedir el lease de este sandbox.">
            <Button
              size="sm"
              variant="flat"
              color="success"
              startContent={<Timer size={12} />}
              onPress={onRequestMount}
            >
              Pedir mount
            </Button>
          </Tooltip>
        )}
      </footer>
    </article>
  );
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}
