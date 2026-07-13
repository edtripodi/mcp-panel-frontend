import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Pencil, Trash2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useTeamKinds } from "../../../api/teamKinds";
import type { TeamKind } from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

type TeamKindsColumnKey =
  | "slug"
  | "name"
  | "origin"
  | "default_capabilities"
  | "actions";

const COLUMNS: ReadonlyArray<TableColumnSpec<TeamKindsColumnKey>> = [
  { key: "slug", label: "Slug", alwaysVisible: true },
  { key: "name", label: "Nombre", alwaysVisible: true },
  { key: "origin", label: "Origen" },
  { key: "default_capabilities", label: "Default capabilities" },
  { key: "actions", label: "Acciones", alwaysVisible: true },
];

const TABLE_ID = "team-kinds-table";

export interface TeamKindsTableProps {
  onEdit: (k: TeamKind) => void;
  onDelete: (k: TeamKind) => void;
}

export function TeamKindsTable({ onEdit, onDelete }: TeamKindsTableProps) {
  const { data, isLoading, error } = useTeamKinds();

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<TeamKindsColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<TeamKindsColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  if (isLoading) return <Spinner size="sm" label="Cargando team kinds…" />;
  if (error) {
    return (
      <Chip size="sm" color="danger" variant="flat">
        Error: {String(error)}
      </Chip>
    );
  }

  const kinds: TeamKind[] = (data ?? []).filter(Boolean);
  if (kinds.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay team kinds registrados.
      </p>
    );
  }

  const visibleColumns = COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <TableColumnsMenu
          columns={COLUMNS}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="overflow-x-auto">
        <Table
          aria-label="Team kinds"
          removeWrapper
          classNames={TABLE_CLASS_NAMES}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn
                key={col.key}
                aria-label={col.key === "actions" ? "Acciones" : undefined}
              >
                {col.key === "actions" ? "" : col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={kinds}>
            {(k) => (
              <TableRow key={k.slug}>
                {(columnKey) => (
                  <TableCell>
                    {renderTeamKindsCellContent(
                      k,
                      columnKey as TeamKindsColumnKey,
                      onEdit,
                      onDelete,
                    )}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function renderTeamKindsCellContent(
  k: TeamKind,
  columnKey: TeamKindsColumnKey,
  onEdit: (k: TeamKind) => void,
  onDelete: (k: TeamKind) => void,
): React.ReactNode {
  switch (columnKey) {
    case "slug":
      return <code className="text-xs">{k.slug}</code>;
    case "name":
      return (
        <div className="flex flex-col">
          <span className="text-sm">{k.name}</span>
          {k.description_md && (
            <span className="text-xs text-default-500 line-clamp-2">
              {k.description_md}
            </span>
          )}
        </div>
      );
    case "origin":
      return k.is_builtin ? (
        <Chip size="sm" variant="flat" color="default">
          builtin
        </Chip>
      ) : (
        <Chip size="sm" variant="flat" color="primary">
          custom
        </Chip>
      );
    case "default_capabilities":
      return k.default_capabilities.length === 0 ? (
        <span className="text-xs text-default-400">
          Sin defaults
        </span>
      ) : (
        <div className="flex flex-wrap gap-1">
          {k.default_capabilities.map((c) => (
            <Chip key={c} size="sm" variant="flat">{c}</Chip>
          ))}
        </div>
      );
    case "actions":
      return (
        <div className="flex items-center gap-1">
          <AppTooltip variant="action" title="Editar nombre / descripción / caps" placement="left">
            <Button
              isIconOnly
              size="sm"
              radius="full"
              variant="light"
              onPress={() => onEdit(k)}
              aria-label="Editar team kind"
            >
              <Pencil size={15} />
            </Button>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title={k.is_builtin
              ? "Los builtin no se pueden borrar."
              : "Borrar team kind"}
            placement="left"
          >
            <span>
              <Button
                isIconOnly
                size="sm"
                radius="full"
                variant="light"
                color="danger"
                isDisabled={k.is_builtin}
                onPress={() => onDelete(k)}
                aria-label="Borrar team kind"
              >
                <Trash2 size={15} />
              </Button>
            </span>
          </AppTooltip>
        </div>
      );
  }
}
