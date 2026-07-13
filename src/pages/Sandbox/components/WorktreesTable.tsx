import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import {
  AppTooltip,
  CHART_TOOLTIP_CLASSES,
} from "../../../components/ChartTooltipCard";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  CANONICAL_WORKTREE_LABEL,
  type MountWorktreeItem,
  type WorktreeOpResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { canManageWorktree } from "../utils/mountCaps";
import { WorktreeActivityTimeline } from "./WorktreeActivityTimeline";
import { WorktreeDiffChip } from "./WorktreeDiffChip";
import { WorktreeGitStatusPopover } from "./WorktreeGitStatusPopover";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-2 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface WorktreesTableProps {
  serviceSlug: string;
  worktrees: MountWorktreeItem[];
  appliedLabel: string | null;
  onOpenCreate: () => void;
}

interface RowItem {
  data: MountWorktreeItem;
  isCanonical: boolean;
  isApplied: boolean;
}

export function WorktreesTable(
  { serviceSlug, worktrees, appliedLabel, onOpenCreate }: WorktreesTableProps,
) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const manageAllowed = canManageWorktree(has, serviceSlug);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const deleteMutation = useMutation<WorktreeOpResponse, unknown, string>({
    mutationFn: async (label: string) => {
      const res = await mcp.delete<WorktreeOpResponse>(
        `/api/management/services/${serviceSlug}/worktrees/${encodeURIComponent(label)}`,
      );
      return res.data;
    },
    onSettled: () => {
      setPendingDelete(null);
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
    },
  });

  const items: RowItem[] = worktrees.map((wt) => ({
    data: wt,
    isCanonical: wt.label === CANONICAL_WORKTREE_LABEL,
    isApplied: wt.label === appliedLabel,
  }));
  const anyGitActivity = worktrees.some((w) => w.git?.head_at != null);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-default-500">
          {items.length === 0
            ? "No hay worktrees creados en el sandbox."
            : `${items.length} worktree${items.length === 1 ? "" : "s"} en el sandbox.`}
        </p>
        {manageAllowed && (
          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Plus size={14} />}
            onPress={onOpenCreate}
          >
            Nuevo worktree
          </Button>
        )}
      </div>

      {deleteMutation.error != null && (
        <ApiErrorMessage error={deleteMutation.error} />
      )}

      {deleteMutation.data != null && (
        <div className="rounded-md bg-success-50 border border-success-200 p-2 text-xs text-success-700">
          <b>ops_job #{deleteMutation.data.ops_job_id}</b>
          {" "}({deleteMutation.data.kind}, {deleteMutation.data.status}) —
          {" "}refrescá en unos segundos.
        </div>
      )}

      {anyGitActivity && (
        <div
          className="border border-divider rounded-md bg-content1 px-2 py-1.5"
          aria-label="Timeline compacto de actividad por worktree"
        >
          <WorktreeActivityTimeline
            worktrees={worktrees}
            appliedLabel={appliedLabel}
            variant="thumbnail"
          />
        </div>
      )}

      {items.length > 0 && (
        <Table
          aria-label="Worktrees"
          removeWrapper
          classNames={TABLE_CLASS_NAMES}
        >
          <TableHeader>
            <TableColumn key="label">Label</TableColumn>
            <TableColumn key="ref">Ref</TableColumn>
            <TableColumn key="head">HEAD</TableColumn>
            <TableColumn key="updated">Actualizado</TableColumn>
            <TableColumn key="diff">Divergencia</TableColumn>
            <TableColumn key="actions">Acciones</TableColumn>
          </TableHeader>
          <TableBody items={items}>
            {(item) => (
              <TableRow key={item.data.label}>
                {(columnKey) => (
                  <TableCell>
                    {renderCell(item, String(columnKey), {
                      serviceSlug,
                      manageAllowed,
                      isDeleting:
                        deleteMutation.isPending
                        && pendingDelete === item.data.label,
                      onDelete: () => {
                        setPendingDelete(item.data.label);
                        deleteMutation.mutate(item.data.label);
                      },
                    })}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

interface CellCtx {
  serviceSlug: string;
  manageAllowed: boolean;
  isDeleting: boolean;
  onDelete: () => void;
}

function renderCell(item: RowItem, columnKey: string, ctx: CellCtx) {
  const wt = item.data;
  const git = wt.git;

  switch (columnKey) {
    case "label":
      return (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <code className="text-xs text-foreground">{wt.label}</code>
            {item.isCanonical && (
              <Chip size="sm" variant="flat" color="default">Canonical</Chip>
            )}
            {item.isApplied && (
              <Chip size="sm" variant="flat" color="success">Aplicado</Chip>
            )}
            {git?.dirty && (
              <Chip size="sm" variant="flat" color="warning">Modificado</Chip>
            )}
          </div>
        </div>
      );
    case "ref": {
      const ref = git?.ref ?? wt.branch ?? null;
      if (ref == null) {
        return (
          <span className="text-xs text-default-400 italic">—</span>
        );
      }
      return (
        <code className="text-xs text-default-700">{ref}</code>
      );
    }
    case "head": {
      if (git === null) {
        return (
          <span className="inline-flex items-center gap-1 text-xs text-warning-700 italic">
            <AlertTriangle size={12} />
            Host git ↯
          </span>
        );
      }
      if (git.head_short == null) {
        return (
          <span className="text-xs text-default-400 italic">detached</span>
        );
      }
      return (
        <Tooltip
          classNames={CHART_TOOLTIP_CLASSES}
          content={<HeadTooltip git={git} />}
          placement="top"
          delay={200}
          closeDelay={100}
        >
          <code className="text-xs bg-default-100 text-default-700 rounded px-1.5 py-0.5 cursor-help">
            {git.head_short}
          </code>
        </Tooltip>
      );
    }
    case "updated":
      return (
        <span className="text-xs text-default-500">
          {formatRelative(wt.last_mounted_at ?? null)}
        </span>
      );
    case "diff":
      return (
        <WorktreeDiffChip
          serviceSlug={ctx.serviceSlug}
          right={wt.label}
        />
      );
    case "actions": {
      const deleteBtn = (
        <Button
          size="sm"
          isIconOnly
          variant="light"
          color="danger"
          isDisabled={item.isCanonical || !ctx.manageAllowed}
          isLoading={ctx.isDeleting}
          onPress={ctx.onDelete}
          aria-label={`Borrar worktree ${wt.label}`}
        >
          <Trash2 size={14} />
        </Button>
      );
      const wrappedDelete = item.isCanonical
        ? (
          <AppTooltip
            variant="action"
            title="El worktree canonical no se puede borrar (corre el sandbox)"
          >
            <span>{deleteBtn}</span>
          </AppTooltip>
        )
        : !ctx.manageAllowed
          ? (
            <AppTooltip
              variant="action"
              title="Requiere capability manage_worktree"
            >
              <span>{deleteBtn}</span>
            </AppTooltip>
          )
          : deleteBtn;
      return (
        <div className="flex items-center gap-1">
          <WorktreeGitStatusPopover
            serviceSlug={ctx.serviceSlug}
            worktreeLabel={wt.label}
          />
          {wrappedDelete}
        </div>
      );
    }
    default:
      return null;
  }
}

function HeadTooltip(
  { git }: { git: NonNullable<MountWorktreeItem["git"]> },
) {
  return (
    <div className="flex flex-col gap-1 p-1 min-w-[240px] max-w-[320px]">
      <div className="flex items-start gap-1.5 pb-1 border-b border-divider">
        <span className="text-[10px] uppercase font-semibold text-default-500 flex-shrink-0">
          HEAD
        </span>
        <code className="text-[11px] text-foreground break-all">
          {git.head_sha ?? "—"}
        </code>
      </div>
      {git.head_subject && (
        <p className="text-[11px] text-foreground italic">{git.head_subject}</p>
      )}
      {(git.head_author || git.head_at) && (
        <p className="text-[10px] text-default-500">
          {git.head_author ?? "autor desconocido"}
          {git.head_at && (
            <>
              {" · "}
              {formatRelative(git.head_at)}
            </>
          )}
        </p>
      )}
      {git.dirty && (
        <p className="text-[10px] uppercase font-semibold text-warning-700">
          Working tree modificado
        </p>
      )}
    </div>
  );
}

function formatRelative(iso: string | null): string {
  if (iso == null) return "nunca";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "—";
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 0) return "en el futuro";
  if (diffSec < 60) return `hace ${diffSec}s`;
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)}h`;
  return `hace ${Math.floor(diffSec / 86400)}d`;
}
