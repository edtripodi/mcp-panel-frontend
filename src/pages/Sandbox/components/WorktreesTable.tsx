import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { CANONICAL_WORKTREE_LABEL } from "../../../api/types";
import type { WorktreeOpResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { canManageWorktree } from "../utils/mountCaps";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-2",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface WorktreesTableProps {
  serviceSlug: string;
  worktrees: string[];
  appliedLabel: string;
  onOpenCreate: () => void;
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

  const items = worktrees.map((label) => ({
    label,
    isCanonical: label === CANONICAL_WORKTREE_LABEL,
    isApplied: label === appliedLabel,
  }));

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

      {items.length > 0 && (
        <Table
          aria-label="Worktrees"
          removeWrapper
          classNames={TABLE_CLASS_NAMES}
        >
          <TableHeader>
            <TableColumn key="label">Label</TableColumn>
            <TableColumn key="status">Estado</TableColumn>
            <TableColumn key="actions">Acciones</TableColumn>
          </TableHeader>
          <TableBody items={items}>
            {(item) => (
              <TableRow key={item.label}>
                {(columnKey) => (
                  <TableCell>
                    {renderCell(item, String(columnKey), {
                      manageAllowed,
                      isDeleting:
                        deleteMutation.isPending
                        && pendingDelete === item.label,
                      onDelete: () => {
                        setPendingDelete(item.label);
                        deleteMutation.mutate(item.label);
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
  manageAllowed: boolean;
  isDeleting: boolean;
  onDelete: () => void;
}

function renderCell(
  item: { label: string; isCanonical: boolean; isApplied: boolean },
  columnKey: string,
  ctx: CellCtx,
) {
  switch (columnKey) {
    case "label":
      return <code className="text-xs text-foreground">{item.label}</code>;
    case "status":
      return (
        <div className="flex gap-1 flex-wrap">
          {item.isCanonical && (
            <Chip size="sm" variant="flat" color="default">Canonical</Chip>
          )}
          {item.isApplied && (
            <Chip size="sm" variant="flat" color="success">Aplicado</Chip>
          )}
          {!item.isCanonical && !item.isApplied && (
            <span className="text-xs text-default-500">Disponible</span>
          )}
        </div>
      );
    case "actions": {
      const btn = (
        <Button
          size="sm"
          isIconOnly
          variant="light"
          color="danger"
          isDisabled={item.isCanonical || !ctx.manageAllowed}
          isLoading={ctx.isDeleting}
          onPress={ctx.onDelete}
          aria-label={`Borrar worktree ${item.label}`}
        >
          <Trash2 size={14} />
        </Button>
      );
      if (item.isCanonical) {
        return (
          <Tooltip content="El worktree canonical no se puede borrar (corre el sandbox)">
            <span>{btn}</span>
          </Tooltip>
        );
      }
      if (!ctx.manageAllowed) {
        return (
          <Tooltip content="Requiere capability manage_worktree">
            <span>{btn}</span>
          </Tooltip>
        );
      }
      return btn;
    }
    default:
      return null;
  }
}
