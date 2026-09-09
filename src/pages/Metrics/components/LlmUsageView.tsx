import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { LlmUsageGlobal } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatUsd } from "../../../lib/formatDuration";
import { chartColors, spendPctColor } from "../../../lib/chartColors";
import { LlmSpendBarChart } from "./charts/LlmSpendBarChart";
import {
  LlmUsageViewTabs, type LlmUsageDisplayMode,
} from "./charts/LlmUsageViewTabs";
import { MiniDonut } from "./charts/MiniDonut";
import { ProgressBar } from "./charts/ProgressBar";
import { StatCard } from "../../../components/StatCard";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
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

  const [mode, setMode] = useState<LlmUsageDisplayMode>("chart");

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
  const capsSum = rows.reduce((acc, r) => acc + (r?.max_budget ?? 0), 0);
  const spendTotal = data.total_spend ?? 0;
  const spendPct = capsSum > 0 ? (spendTotal / capsSum) * 100 : null;
  const withKey = rows.filter((r) => r.has_key).length;
  const withoutKey = rows.length - withKey;
  const visibleColumns = COLUMNS.filter(
    (c) => columnVisibility[c.key] !== false,
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-3">
        <div className="col-span-4 md:col-span-4 xl:col-span-6">
          <StatCard
            size="compact"
            label="Gasto total"
            value={formatUsd(spendTotal)}
            description={
              capsSum > 0
                ? `De ${formatUsd(capsSum)} en caps declarados.`
                : "Suma de spend de todas las virtual-keys (LiteLLM)."
            }
            chart={
              capsSum > 0 ? (
                <ProgressBar
                  value={spendTotal}
                  max={capsSum}
                  color={spendPctColor(spendPct)}
                  hint={
                    spendPct != null
                      ? `${spendPct.toFixed(0)}% del budget`
                      : undefined
                  }
                  ariaLabel="Gasto LLM total vs suma de caps"
                />
              ) : undefined
            }
          />
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-6">
          <StatCard
            size="compact"
            label="Devs con key"
            value={withKey}
            description={`De ${rows.length} dev(s) habilitado(s).`}
            chart={
              rows.length > 0 ? (
                <div className="flex items-center gap-3">
                  <MiniDonut
                    size={56}
                    slices={[
                      {
                        key: "con",
                        label: "Con key",
                        value: withKey,
                        color: chartColors.primary,
                      },
                      {
                        key: "sin",
                        label: "Sin key",
                        value: withoutKey,
                        color: chartColors.subtle,
                      },
                    ]}
                    ariaLabel="Proporción de devs con virtual-key"
                  />
                  <div className="text-xs text-default-500 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2 h-2 rounded-full"
                        style={{ backgroundColor: chartColors.primary }}
                      />
                      <span>Con key ({withKey})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2 h-2 rounded-full"
                        style={{ backgroundColor: chartColors.subtle }}
                      />
                      <span>Sin key ({withoutKey})</span>
                    </div>
                  </div>
                </div>
              ) : undefined
            }
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-default-500 text-sm">
          No hay devs con virtual-key configurada todavía.
        </p>
      ) : (
        <div className="space-y-2">
          <LlmUsageViewTabs value={mode} onChange={setMode} />
          {mode === "chart" && <LlmSpendBarChart rows={rows} topN={10} />}
          {mode === "table" && (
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
                    {(col) => (
                      <TableColumn key={col.key}>{col.label}</TableColumn>
                    )}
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
        <AppTooltip
          variant="action"
          title={`Cap ${r.budget_duration ?? "30d"}`}
        >
          <code className="text-xs">{formatUsd(r.max_budget)}</code>
        </AppTooltip>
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
