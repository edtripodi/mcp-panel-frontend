import { Button } from "@heroui/button";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { BuildRequest, LocalDev } from "../../../../api/types";
import { DevName } from "../../../../components/DevName";
import { formatRelative } from "../../utils/formatRelative";
import { BuildComponentsList } from "./BuildComponentsList";
import { BuildStatusChip } from "./BuildStatusChip";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase "
    + "text-xs tracking-wide first:rounded-l-md last:rounded-r-md "
    + "sticky top-0 z-10",
  td: "text-left py-1 align-middle",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface BuildHistoryTableProps {
  builds: BuildRequest[];
  devsById: Map<number, LocalDev>;
}

/** Historial de builds del service. `<Table>` con header sticky (regla §11).
 *  Los detalles de components + `pruned` van en un panel debajo de la tabla
 *  (no como TableRow adicional — HeroUI Table Collection API crashea si el
 *  número de rows cambia dinámicamente entre renders). */
export function BuildHistoryTable(
  { builds, devsById }: BuildHistoryTableProps,
) {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const expanded = useMemo(
    () => builds.find((b) => b.id === expandedId) ?? null,
    [builds, expandedId],
  );

  if (builds.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        Sin builds registrados para este service.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Table
        aria-label="Historial de builds"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
      >
        <TableHeader>
          <TableColumn>Cuándo</TableColumn>
          <TableColumn>Dev</TableColumn>
          <TableColumn>git_ref</TableColumn>
          <TableColumn>Versión</TableColumn>
          <TableColumn>Status</TableColumn>
          <TableColumn aria-label="Expandir">{" "}</TableColumn>
        </TableHeader>
        <TableBody>
          {builds.map((b) => {
            const isOpen = expandedId === b.id;
            return (
              <TableRow key={b.id}>
                <TableCell>
                  <span className="text-xs text-default-600">
                    {formatRelative(b.created_at)}
                  </span>
                </TableCell>
                <TableCell>
                  {b.requested_by ? (
                    <DevName
                      actor={b.requested_by}
                      devId={b.requested_by.id}
                      devsById={devsById}
                    />
                  ) : (
                    <span className="text-default-500 text-xs">Sistema</span>
                  )}
                </TableCell>
                <TableCell>
                  <code className="text-xs">{b.git_ref}</code>
                </TableCell>
                <TableCell>
                  {b.result?.version ? (
                    <code className="text-xs">{b.result.version}</code>
                  ) : (
                    <span className="text-default-400 text-xs">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <BuildStatusChip status={b.status} />
                </TableCell>
                <TableCell>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label={
                      (isOpen ? "Cerrar" : "Ver")
                      + ` componentes del build ${b.id}`
                    }
                    onPress={() => setExpandedId(isOpen ? null : b.id)}
                    className="h-6 min-h-0 w-6"
                  >
                    {isOpen
                      ? <ChevronUp size={14} />
                      : <ChevronDown size={14} />}
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {expanded && (
        <section
          className="border border-default-200 rounded-lg p-3 bg-content1 space-y-2"
          aria-label={`Componentes del build ${expanded.id}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase text-default-500 font-semibold tracking-wide">
                Componentes
              </span>
              {expanded.result?.version && (
                <code className="text-xs text-foreground bg-default-100 rounded px-1.5 py-0.5">
                  {expanded.result.version}
                </code>
              )}
              <BuildStatusChip status={expanded.status} />
              {expanded.detail && (
                <span className="text-xs text-default-500">
                  {expanded.detail}
                </span>
              )}
            </div>
            <Button
              isIconOnly
              size="sm"
              variant="light"
              aria-label="Cerrar detalle"
              onPress={() => setExpandedId(null)}
              className="h-6 min-h-0 w-6"
            >
              <X size={14} />
            </Button>
          </div>
          <BuildComponentsList
            components={expanded.result?.components ?? []}
          />
        </section>
      )}
    </div>
  );
}
