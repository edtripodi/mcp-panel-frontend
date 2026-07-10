import { Chip } from "@heroui/chip";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import {
  AlertTriangle, Bot, GitBranch, GitCommitHorizontal, User, Workflow,
} from "lucide-react";
import { useMemo } from "react";
import type { LocalDev } from "../../../../api/types";
import { DevName } from "../../../../components/DevName";
import type {
  TableColumnSpec, TableColumnVisibility,
} from "../../../../lib/tableColumns";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatLeaseTtl } from "../../utils/formatLeaseTtl";
import { formatRelative } from "../../utils/formatRelative";
import type { AuditRow } from "../../utils/auditRows";
import {
  appliedDiffersFromCanonical, needsHumanAttention,
  pickHeadGit, pickHeadWorktree,
} from "../../utils/auditRows";

export type SandboxAuditColumnKey =
  | "slug"
  | "applied"
  | "branch"
  | "commit"
  | "author"
  | "when"
  | "holder"
  | "queue"
  | "pipeline";

export const SANDBOX_AUDIT_COLUMNS: ReadonlyArray<
  TableColumnSpec<SandboxAuditColumnKey>
> = [
  { key: "slug", label: "Sandbox", alwaysVisible: true },
  { key: "applied", label: "Corriendo" },
  { key: "branch", label: "Branch" },
  { key: "commit", label: "Commit" },
  { key: "author", label: "Autor" },
  { key: "when", label: "Cuándo" },
  { key: "holder", label: "Holder · TTL" },
  { key: "queue", label: "Cola" },
  { key: "pipeline", label: "Pipeline" },
];

export const SANDBOX_AUDIT_TABLE_ID = "sandbox-audit-table";

const TABLE_CLASS_NAMES = {
  th:
    "text-left bg-default-100 text-default-700 font-semibold uppercase "
    + "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-1 align-middle",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer",
};

const HEAD_SUBJECT_MAX_CHARS = 60;

interface DecoratedRow {
  row: AuditRow;
  holderId: number | null;
  holderKind: string | null;
  expiresInSec: number | null;
  differsFromCanonical: boolean | null;
  needsAttention: boolean;
}

export interface SandboxAuditTableProps {
  rows: AuditRow[];
  devsById: Map<number, LocalDev>;
  selectedSlug: string | null;
  onSelectSlug: (slug: string) => void;
  isLoading: boolean;
  hasFilters: boolean;
  columnVisibility: TableColumnVisibility<SandboxAuditColumnKey>;
}

/** Tabla "Sandboxes vivos ahora" del dashboard de auditoría. 1 row por
 *  sandbox visible. Columnas configurables vía `TableColumnsMenu` (persist en
 *  localStorage por `SANDBOX_AUDIT_TABLE_ID`); pattern estándar del proyecto
 *  (`estructura-ui-ux`). Click en row abre el detail panel. */
export function SandboxAuditTable({
  rows, devsById, selectedSlug, onSelectSlug, isLoading, hasFilters,
  columnVisibility,
}: SandboxAuditTableProps) {
  const visibleColumns = useMemo(
    () => SANDBOX_AUDIT_COLUMNS.filter(
      (c) => c.alwaysVisible || columnVisibility[c.key] !== false,
    ),
    [columnVisibility],
  );

  const decorated: DecoratedRow[] = useMemo(
    () => rows.map((row) => {
      const lease = row.mount?.lease ?? null;
      return {
        row,
        holderId: lease?.held_by_dev_id ?? row.bulk.held_by_dev_id ?? null,
        holderKind: lease?.held_by_kind ?? null,
        expiresInSec: lease?.expires_in_sec ?? row.bulk.expires_in_sec ?? null,
        differsFromCanonical: appliedDiffersFromCanonical(row.mount),
        needsAttention: needsHumanAttention(row),
      };
    }),
    [rows],
  );

  if (isLoading && decorated.length === 0) {
    return (
      <p className="text-xs text-default-500 p-4">
        Cargando estado del sandbox…
      </p>
    );
  }
  if (decorated.length === 0) {
    return (
      <p className="text-xs text-default-500 p-4">
        {hasFilters
          ? "Ningún sandbox coincide con los filtros."
          : "No hay sandboxes activos ahora."}
      </p>
    );
  }

  return (
    <Table
      aria-label="Sandboxes vivos ahora"
      removeWrapper
      classNames={TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectSlug(String(key))}
    >
      <TableHeader columns={[...visibleColumns]}>
        {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
      </TableHeader>
      <TableBody items={decorated}>
        {(item) => (
          <TableRow
            key={item.row.service.slug}
            className={
              selectedSlug === item.row.service.slug
                ? "bg-primary/5"
                : item.needsAttention
                  ? "bg-danger-50/40"
                  : undefined
            }
          >
            {(columnKey) => (
              <TableCell>
                {renderCell(
                  item, columnKey as SandboxAuditColumnKey, devsById,
                )}
              </TableCell>
            )}
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}

/** Render por columna. Se factoriza aparte para poder gatear la visibilidad
 *  server-side por columna sin duplicar toda la row. */
function renderCell(
  item: DecoratedRow,
  key: SandboxAuditColumnKey,
  devsById: Map<number, LocalDev>,
): React.ReactNode {
  const git = pickHeadGit(item.row.mount);
  const wt = pickHeadWorktree(item.row.mount);
  void wt;
  switch (key) {
    case "slug":
      return (
        <div className="flex flex-col min-w-0">
          <span className="text-sm font-medium text-foreground truncate">
            {item.row.service.slug}
          </span>
          {item.row.service.stack && (
            <span className="text-xs text-default-400 truncate">
              {item.row.service.stack}
            </span>
          )}
        </div>
      );

    case "applied":
      return item.row.bulk.applied_label ? (
        <div className="flex flex-wrap items-center gap-1">
          <Chip
            size="sm"
            variant="flat"
            color={
              item.row.bulk.applied_label === "canonical"
                ? "default" : "secondary"
            }
          >
            {item.row.bulk.applied_label}
          </Chip>
          {item.differsFromCanonical === true && (
            <Tooltip content="El HEAD del worktree corriendo no coincide con canonical (posible delta pendiente de mergear a main).">
              <Chip size="sm" variant="bordered" color="warning">
                ≠ canonical
              </Chip>
            </Tooltip>
          )}
        </div>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    case "branch":
      return git?.ref ? (
        <span className="inline-flex items-center gap-1 text-xs text-default-700">
          <GitBranch size={12} className="text-default-400" />
          <code>{git.ref}</code>
          {git.dirty && (
            <Tooltip content="git status --porcelain reporta cambios sin commitear.">
              <Chip size="sm" variant="flat" color="warning">
                dirty
              </Chip>
            </Tooltip>
          )}
        </span>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    case "commit":
      return git?.head_short ? (
        <Tooltip
          content={
            git.head_subject
              ? `${git.head_sha} · ${git.head_subject}`
              : (git.head_sha ?? git.head_short)
          }
        >
          <span className="inline-flex items-center gap-1 text-xs text-default-700 min-w-0">
            <GitCommitHorizontal size={12} className="text-default-400" />
            <code>{git.head_short}</code>
            {git.head_subject && (
              <span className="truncate text-default-500 max-w-[220px]">
                {truncate(git.head_subject, HEAD_SUBJECT_MAX_CHARS)}
              </span>
            )}
          </span>
        </Tooltip>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    case "author":
      return git?.head_author ? (
        <span
          className="inline-flex items-center gap-1 text-xs text-default-700"
          title={git.head_author_email ?? undefined}
        >
          <User size={12} className="text-default-400" />
          {git.head_author}
        </span>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    case "when":
      return git?.head_at ? (
        <Tooltip content={formatDateTime(git.head_at)}>
          <span className="text-xs text-default-500">
            {formatRelative(git.head_at)}
          </span>
        </Tooltip>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    case "holder":
      return item.holderId != null ? (
        <div className="flex flex-col text-xs">
          <div className="inline-flex items-center gap-1">
            {item.holderKind === "autofix"
              ? <Bot size={12} className="text-secondary" />
              : <User size={12} className="text-default-400" />}
            <DevName devId={item.holderId} devsById={devsById} />
          </div>
          <span className="text-default-400 tabular-nums">
            {formatLeaseTtl(item.expiresInSec)}
          </span>
        </div>
      ) : (
        <span className="text-xs text-default-400">Libre</span>
      );

    case "queue":
      return item.row.bulk.queue_length > 0 ? (
        <Chip size="sm" variant="flat" color="warning">
          {item.row.bulk.queue_length}
        </Chip>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    case "pipeline":
      return item.row.linkedFeatureJob ? (
        <div className="flex flex-wrap items-center gap-1">
          <Tooltip
            content={
              `feature_job #${item.row.linkedFeatureJob.id} · plan #${item.row.linkedFeatureJob.plan_id} · ${item.row.linkedFeatureJob.status}`
            }
          >
            <Chip
              size="sm"
              variant="flat"
              color={item.needsAttention ? "danger" : "primary"}
              startContent={
                item.needsAttention
                  ? <AlertTriangle size={12} />
                  : <Workflow size={12} />
              }
            >
              plan #{item.row.linkedFeatureJob.plan_id}
            </Chip>
          </Tooltip>
          {item.needsAttention && (
            <Tooltip content="Autofix + gate humano abierto: contestar / aprobar / mergear / reintentar. Click en el sandbox para deep-link.">
              <Chip size="sm" variant="flat" color="danger">
                Necesita atención
              </Chip>
            </Tooltip>
          )}
        </div>
      ) : (
        <span className="text-xs text-default-400">—</span>
      );

    default:
      return null;
  }
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}
