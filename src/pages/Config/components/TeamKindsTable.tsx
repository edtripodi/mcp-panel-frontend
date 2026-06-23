import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { Pencil, Trash2 } from "lucide-react";
import { useTeamKinds } from "../../../api/teamKinds";
import type { TeamKind } from "../../../api/types";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface TeamKindsTableProps {
  onEdit: (k: TeamKind) => void;
  onDelete: (k: TeamKind) => void;
}

export function TeamKindsTable({ onEdit, onDelete }: TeamKindsTableProps) {
  const { data, isLoading, error } = useTeamKinds();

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

  return (
    <div className="overflow-x-auto">
      <Table
        aria-label="Team kinds"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
      >
        <TableHeader>
          <TableColumn>Slug</TableColumn>
          <TableColumn>Nombre</TableColumn>
          <TableColumn>Origen</TableColumn>
          <TableColumn>Default capabilities</TableColumn>
          <TableColumn aria-label="Acciones">{""}</TableColumn>
        </TableHeader>
        <TableBody>
          {kinds.map((k) => (
            <TableRow key={k.slug}>
              <TableCell>
                <code className="text-xs">{k.slug}</code>
              </TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span className="text-sm">{k.name}</span>
                  {k.description_md && (
                    <span className="text-xs text-default-500 line-clamp-2">
                      {k.description_md}
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell>
                {k.is_builtin ? (
                  <Chip size="sm" variant="flat" color="default">
                    builtin
                  </Chip>
                ) : (
                  <Chip size="sm" variant="flat" color="primary">
                    custom
                  </Chip>
                )}
              </TableCell>
              <TableCell>
                {k.default_capabilities.length === 0 ? (
                  <span className="text-xs text-default-400">
                    Sin defaults
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {k.default_capabilities.map((c) => (
                      <Chip key={c} size="sm" variant="flat">{c}</Chip>
                    ))}
                  </div>
                )}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1">
                  <Tooltip content="Editar nombre / descripción / caps" placement="left">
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
                  </Tooltip>
                  <Tooltip
                    content={k.is_builtin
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
                  </Tooltip>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
