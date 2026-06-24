import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { LlmUsageGlobal } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatUsd } from "../utils/formatDuration";
import { StatCard } from "./StatCard";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

type LlmUsageRow = LlmUsageGlobal["by_dev"][number];

type LlmUsageColumnKey = "dev" | "spend" | "cap" | "percent_used" | "key";

const COLUMNS: ReadonlyArray<TableColumnSpec<LlmUsageColumnKey>> = [
  { key: "dev", label: "Dev", alwaysVisible: true },
  { key: "spend", label: "Spend" },
  { key: "cap", label: "Cap" },
  { key: "percent_used", label: "% usado" },
  { key: "key", label: "Key" },
];

const TABLE_ID = "llm-usage-table";

export function LlmUsageView() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getLlmUsageGlobal"],
    queryFn: async () => (
      await mcp.get<LlmUsageGlobal>("/api/management/llm/usage")
    ).data,
  });

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<LlmUsageColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<LlmUsageColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  if (isLoading) return <Spinner size="sm" label="Cargando gasto LLM…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (!data) {
    return <p className="text-default-500">No hay datos de uso LLM.</p>;
  }

  const rows = (data.by_dev ?? []).filter(Boolean);
  const visibleColumns = COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
        <div className="col-span-4 md:col-span-4 xl:col-span-4">
          <StatCard
            label="Gasto total"
            value={formatUsd(data.total_spend)}
            description="Suma de spend de todas las virtual-keys (LiteLLM)."
          />
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-4">
          <StatCard
            label="Devs con key"
            value={rows.filter((r) => r.has_key).length}
            description={`De ${rows.length} dev(s) habilitado(s).`}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-default-500 text-sm">
          No hay devs con virtual-key configurada todavía.
        </p>
      ) : (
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
              aria-label="Uso LLM por dev"
              removeWrapper
              classNames={TABLE_CLASS_NAMES}
            >
              <TableHeader columns={visibleColumns}>
                {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
              </TableHeader>
              <TableBody items={rows}>
                {(r) => (
                  <TableRow key={r.dev_id}>
                    {(columnKey) => (
                      <TableCell>
                        {renderLlmUsageCellContent(
                          r,
                          columnKey as LlmUsageColumnKey,
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <p className="text-xs text-default-400 italic">
        LiteLLM actualiza el spend async — puede lag unos segundos tras una
        llamada. Refresca cada 2 minutos.
      </p>
    </div>
  );
}

function renderLlmUsageCellContent(
  r: LlmUsageRow,
  columnKey: LlmUsageColumnKey,
): React.ReactNode {
  switch (columnKey) {
    case "dev":
      return (
        <div className="flex flex-col">
          <span className="text-sm">{r.name ?? r.email}</span>
          <span className="text-xs text-default-500">{r.email}</span>
        </div>
      );
    case "spend":
      return <code className="text-xs">{formatUsd(r.spend)}</code>;
    case "cap":
      return r.max_budget != null ? (
        <Tooltip
          content={`Cap ${r.budget_duration ?? "30d"}`}
        >
          <code className="text-xs">{formatUsd(r.max_budget)}</code>
        </Tooltip>
      ) : (
        <span className="text-default-400 text-xs">Sin cap</span>
      );
    case "percent_used":
      return r.spend_pct != null ? (
        <Chip
          size="sm"
          variant="flat"
          color={
            r.spend_pct >= 90 ? "danger"
            : r.spend_pct >= 70 ? "warning"
            : "default"
          }
        >
          {r.spend_pct.toFixed(0)}%
        </Chip>
      ) : (
        <span className="text-default-400 text-xs">Sin cap definido</span>
      );
    case "key":
      return r.has_key ? (
        <Chip size="sm" variant="flat" color="success">
          activa
        </Chip>
      ) : (
        <Chip size="sm" variant="flat" color="default">
          sin key
        </Chip>
      );
  }
}
