import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { TimeWatchTodayResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";

type TimeTodayColumnKey = "scope" | "active_time" | "plan" | "attribution";

const TIME_TODAY_COLUMNS: ReadonlyArray<TableColumnSpec<TimeTodayColumnKey>> = [
  { key: "scope", label: "Scope", alwaysVisible: true },
  { key: "active_time", label: "Tiempo activo", alwaysVisible: true },
  { key: "plan", label: "Plan" },
  { key: "attribution", label: "Atribución" },
];

const TIME_TODAY_TABLE_ID = "time-today-table";

type TimeTodayRow = TimeWatchTodayResponse["sessions"][number];

/** Formatea segundos a "HH:MM:SS" o "MM:SS" según largo. Usa la zona del
 *  usuario indirectamente (operación aritmética, sin conversiones de TZ). */
function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
  return `${pad(m)}:${pad(sec)}`;
}

export function TimeTodaySection() {
  const qc = useQueryClient();

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<TimeTodayColumnKey>
  >(() => getStoredVisibility(TIME_TODAY_TABLE_ID, TIME_TODAY_COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TIME_TODAY_TABLE_ID, TIME_TODAY_COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<TimeTodayColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TIME_TODAY_TABLE_ID, next);
  };

  const visibleTimeTodayColumns = TIME_TODAY_COLUMNS.filter(
    (c) => columnVisibility[c.key] !== false,
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["getTimeToday"],
    queryFn: async () => (
      await mcp.get<TimeWatchTodayResponse>("/api/management/time/me/today")
    ).data,
    staleTime: 15_000,
  });

  const handleRefresh = () =>
    qc.invalidateQueries({ queryKey: ["getTimeToday"] });

  const sessions = (data?.sessions ?? []).filter(Boolean);

  return (
    <Card shadow="sm">
      <CardHeader className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-foreground">
            Hoy{data?.day_utc ? ` · ${data.day_utc} (UTC)` : ""}
          </h2>
          <p className="text-xs text-default-500">
            Lo que TimeWatch tiene de vos hoy. Vista self-only — los demás
            ven sólo el agregado según tu visibilidad.
          </p>
        </div>
        <Button
          size="sm"
          variant="light"
          isIconOnly
          aria-label="Refrescar"
          onPress={handleRefresh}
        >
          <RefreshCw size={14} />
        </Button>
      </CardHeader>
      <CardBody className="gap-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando heartbeats de hoy…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !data ? (
          <p className="text-default-500 text-sm">
            Sin datos de hoy registrados.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
              <Metric
                label="Tiempo activo"
                value={formatDuration(data.totals.active_seconds)}
              />
              <Metric label="Sesiones" value={String(data.totals.sessions)} />
              <Metric
                label="Heartbeats pendientes"
                value={String(data.totals.pending_heartbeats)}
                hint={data.totals.pending_heartbeats > 0
                  ? "El CLI los compactará en el próximo flush."
                  : "Todo compactado."}
              />
            </div>

            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
                  Sesiones de hoy
                </p>
                {sessions.length > 0 && (
                  <TableColumnsMenu
                    columns={TIME_TODAY_COLUMNS}
                    value={columnVisibility}
                    onChange={handleColumnVisibilityChange}
                  />
                )}
              </div>
              {sessions.length === 0 ? (
                <p className="text-default-500 text-sm">
                  Aún no hay sesiones cerradas hoy.
                </p>
              ) : (
                <Table
                  aria-label="Sesiones de hoy"
                  removeWrapper
                  classNames={{
                    th: "sticky top-0 z-10 text-left bg-default-100 "
                      + "text-default-700 font-semibold uppercase "
                      + "text-xs tracking-wide",
                    td: "text-left py-2",
                    tr: "border-b border-default-200 last:border-b-0",
                  }}
                >
                  <TableHeader columns={visibleTimeTodayColumns}>
                    {(col) => (
                      <TableColumn key={col.key}>{col.label}</TableColumn>
                    )}
                  </TableHeader>
                  <TableBody items={sessions}>
                    {(s) => (
                      <TableRow key={s.id}>
                        {(columnKey) => (
                          <TableCell>
                            {renderTimeTodayCellContent(
                              s,
                              columnKey as TimeTodayColumnKey,
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </section>
          </>
        )}
      </CardBody>
    </Card>
  );
}

interface MetricProps {
  label: string;
  value: string;
  hint?: string;
}

function Metric({ label, value, hint }: MetricProps) {
  return (
    <div className="col-span-4 md:col-span-4 xl:col-span-4 flex flex-col gap-1 rounded-md border border-divider p-3">
      <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
        {label}
      </p>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {hint && <p className="text-xs text-default-500">{hint}</p>}
    </div>
  );
}

function renderTimeTodayCellContent(
  s: TimeTodayRow,
  columnKey: TimeTodayColumnKey,
): React.ReactNode {
  switch (columnKey) {
    case "scope":
      return (
        <code className="text-xs text-foreground">
          {s.scope_type
            ? `${s.scope_type}:${s.scope_id}`
            : s.scope_id || "Scope sin atribuir"}
        </code>
      );
    case "active_time":
      return formatDuration(s.total_active_seconds);
    case "plan":
      return s.related_plan_id != null ? (
        <Chip size="sm" variant="flat" color="primary">
          #{s.related_plan_id}
        </Chip>
      ) : (
        <span className="text-default-500 text-xs">
          Sin plan asociado
        </span>
      );
    case "attribution":
      return (
        <Chip size="sm" variant="flat">
          {s.attribution_source}
        </Chip>
      );
  }
}
