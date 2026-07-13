import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, RefreshCw, RotateCcw } from "lucide-react";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { LocalDev, TimesheetResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";

type TimesheetColumnKey = "day" | "date" | "sessions" | "active_time";

const TIMESHEET_COLUMNS: ReadonlyArray<TableColumnSpec<TimesheetColumnKey>> = [
  { key: "day", label: "Día" },
  { key: "date", label: "Fecha", alwaysVisible: true },
  { key: "sessions", label: "Sesiones" },
  { key: "active_time", label: "Tiempo activo" },
];

const TIMESHEET_TABLE_ID = "timesheet-table";

type TimesheetRow = TimesheetResponse["by_day"][number];

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Día de la semana (Lunes-Domingo) a partir de "YYYY-MM-DD". Usa Intl
 *  para que el render sea consistente con el locale del browser. */
function weekday(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-AR", {
    weekday: "short",
    timeZone: "UTC",
  });
}

// ---- ISO week helpers ------------------------------------------------
//
// El backend espera/devuelve `week_iso` como "YYYY-WNN" (ISO 8601). Para
// navegar back/forward calculamos el lunes de la semana ISO actual, le
// sumamos delta*7 días y volvemos a formatear. La aritmética es en UTC
// para evitar saltos por DST.

interface IsoWeek {
  year: number;
  week: number;
}

function parseIsoWeek(s: string): IsoWeek | null {
  const m = s.match(/^(\d{4})-W(\d{2})$/);
  if (!m) return null;
  return { year: Number(m[1]), week: Number(m[2]) };
}

function formatIsoWeek(year: number, week: number): string {
  return `${year}-W${week.toString().padStart(2, "0")}`;
}

/** Devuelve la fecha UTC del lunes de la semana ISO (year, week). */
function mondayOfIsoWeek({ year, week }: IsoWeek): Date {
  // Algoritmo: el jueves de la semana 1 del año ISO está en la misma
  // semana que el 4 de enero. Sacamos ese jueves y retrocedemos al lunes.
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dow = jan4.getUTCDay() || 7;
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - (dow - 1));
  const target = new Date(week1Monday);
  target.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7);
  return target;
}

function isoWeekOfDate(date: Date): IsoWeek {
  const d = new Date(Date.UTC(
    date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(),
  ));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return { year: d.getUTCFullYear(), week };
}

function currentIsoWeek(): string {
  const { year, week } = isoWeekOfDate(new Date());
  return formatIsoWeek(year, week);
}

function shiftIsoWeek(isoWeek: string, deltaWeeks: number): string {
  const parsed = parseIsoWeek(isoWeek);
  if (!parsed) return isoWeek;
  const monday = mondayOfIsoWeek(parsed);
  monday.setUTCDate(monday.getUTCDate() + deltaWeeks * 7);
  const next = isoWeekOfDate(monday);
  return formatIsoWeek(next.year, next.week);
}

export function TimesheetSection() {
  const { me, isAdmin, has } = useWorkspace();
  const qc = useQueryClient();

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<TimesheetColumnKey>
  >(() => getStoredVisibility(TIMESHEET_TABLE_ID, TIMESHEET_COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TIMESHEET_TABLE_ID, TIMESHEET_COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<TimesheetColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TIMESHEET_TABLE_ID, next);
  };

  const visibleTimesheetColumns = TIMESHEET_COLUMNS.filter(
    (c) => columnVisibility[c.key] !== false,
  );

  // Default: self. Si el caller tiene caps para ver otros devs, ofrecemos
  // un picker. El backend hard-gatea el acceso real: si el caller pide un
  // dev fuera de su scope autorizado, devuelve 403.
  const canViewTeam = has("time_watch_view_team");
  const canPickOther = isAdmin || canViewTeam;

  // Admin → input libre de dev_id (puede inspeccionar cualquiera, hasta
  // service accounts). TL → dropdown filtrado por la lista accesible.
  const [overrideId, setOverrideId] = useState<string>("");
  const parsedOverride = overrideId.trim() === "" ? null : Number(overrideId);
  const validOverride =
    parsedOverride !== null && Number.isFinite(parsedOverride) && parsedOverride > 0;
  const targetId = validOverride ? parsedOverride! : me.id;

  // Lista de devs. Se usa para (a) el dropdown del TL, (b) resolver el
  // nombre del dev override (admin o TL). La cargamos siempre que pueda
  // haber un override activo. /api/management/devs hard-gatea por
  // capability: si no tenés permiso, el server filtra la respuesta.
  const { data: devs } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () =>
      (await mcp.get<LocalDev[]>("/api/management/devs")).data,
    enabled: canPickOther,
    staleTime: 5 * 60_000,
  });

  // Semana ISO seleccionada (default: actual). El user navega ←/→ y la
  // query se refetcha contra el param `week_iso` del backend.
  const [selectedWeek, setSelectedWeek] = useState<string>(() => currentIsoWeek());
  const isCurrentWeek = selectedWeek === currentIsoWeek();

  const { data, isLoading, error } = useQuery({
    queryKey: ["getTimesheet", targetId, selectedWeek],
    queryFn: async () => (
      await mcp.get<TimesheetResponse>(
        `/api/management/metrics/devs/${targetId}/timesheet`,
        // Param `week` (no `week_iso` ni `week_offset` — verificados
        // contra el backend). Formato "YYYY-WNN" ISO 8601.
        { params: { week: selectedWeek } },
      )
    ).data,
    staleTime: 30_000,
  });

  const handleRefresh = () =>
    qc.invalidateQueries({
      queryKey: ["getTimesheet", targetId, selectedWeek],
    });
  const handleShiftWeek = (delta: number) =>
    setSelectedWeek((curr) => shiftIsoWeek(curr, delta));
  const handleResetWeek = () => setSelectedWeek(currentIsoWeek());

  const byDay = (data?.by_day ?? []).filter(Boolean);

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1 flex-1 min-w-0">
          <h2 className="text-base font-semibold text-foreground">
            Timesheet semanal{data?.week_iso ? ` · ${data.week_iso}` : ` · ${selectedWeek}`}
          </h2>
          <p className="text-xs text-default-500">
            Agregado por día (Lun-Dom). Self por default;{" "}
            {isAdmin
              ? "como admin podés inspeccionar cualquier dev."
              : canViewTeam
                ? "como tech_lead podés inspeccionar devs de tu team."
                : "no tenés caps para ver otros devs."}
          </p>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <Button
            size="sm"
            variant="light"
            isIconOnly
            aria-label="Semana anterior"
            onPress={() => handleShiftWeek(-1)}
          >
            <ChevronLeft size={16} />
          </Button>
          <Button
            size="sm"
            variant="light"
            isDisabled={isCurrentWeek}
            onPress={handleResetWeek}
          >
            Hoy
          </Button>
          <Button
            size="sm"
            variant="light"
            isIconOnly
            aria-label="Semana siguiente"
            isDisabled={isCurrentWeek}
            onPress={() => handleShiftWeek(1)}
          >
            <ChevronRight size={16} />
          </Button>
          <Button
            size="sm"
            variant="light"
            isIconOnly
            aria-label="Refrescar"
            onPress={handleRefresh}
          >
            <RefreshCw size={14} />
          </Button>
        </div>
      </CardHeader>
      <CardBody className="gap-4">
        {canPickOther && (
          <div className="flex flex-wrap items-end gap-3">
            {isAdmin ? (
              <Input
                size="sm"
                variant="bordered"
                type="number"
                label="Ver dev id"
                description={`Vacío = vos (dev_id ${me.id}).`}
                value={overrideId}
                onValueChange={setOverrideId}
                min={1}
                className="max-w-xs"
              />
            ) : (
              <Select
                size="sm"
                variant="bordered"
                label="Ver dev del team"
                description={`Vacío = vos (dev_id ${me.id}).`}
                selectedKeys={overrideId ? new Set([overrideId]) : new Set()}
                onSelectionChange={(keys) => {
                  const k = Array.from(keys)[0];
                  setOverrideId(k ? String(k) : "");
                }}
                className="max-w-md"
              >
                {(devs ?? [])
                  .filter(Boolean)
                  .filter((d) => d.id !== me.id)
                  .map((d) => (
                    <SelectItem key={String(d.id)} textValue={d.name}>
                      <div className="flex flex-col">
                        <span className="text-sm">{d.name}</span>
                        <span className="text-xs text-default-500">
                          {d.email}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
              </Select>
            )}
            <Button
              size="sm"
              variant="light"
              startContent={<RotateCcw size={14} />}
              isDisabled={overrideId === ""}
              onPress={() => setOverrideId("")}
            >
              Volver a mí
            </Button>
          </div>
        )}

        {isLoading ? (
          <Spinner size="sm" label="Cargando timesheet…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !data ? (
          <p className="text-default-500 text-sm">
            Sin timesheet para esta semana.
          </p>
        ) : (
          <>
            {validOverride && data.target?.id != null && (
              <Chip size="sm" variant="flat" color="warning">
                Viendo timesheet de{" "}
                {devs?.find((d) => d?.id === data.target.id)?.name
                  ?? data.target.email
                  ?? "Dev desconocido"}
                {data.target.email && (
                  <span className="opacity-70"> · {data.target.email}</span>
                )}
              </Chip>
            )}

            <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
              <Metric
                label="Tiempo activo"
                value={formatDuration(data.totals.active_seconds)}
              />
              <Metric
                label="Días con actividad"
                value={String(data.totals.days_with_sessions)}
              />
              <Metric
                label="Sesiones"
                value={String(data.totals.sessions)}
              />
            </div>

            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
                  Detalle por día
                </p>
                {byDay.length > 0 && (
                  <TableColumnsMenu
                    columns={TIMESHEET_COLUMNS}
                    value={columnVisibility}
                    onChange={handleColumnVisibilityChange}
                  />
                )}
              </div>
              {byDay.length === 0 ? (
                <p className="text-default-500 text-sm">
                  Aún no se registró actividad esta semana.
                </p>
              ) : (
                <Table
                  aria-label="Timesheet por día"
                  removeWrapper
                  classNames={{
                    th: "sticky top-0 z-10 text-left bg-default-100 "
                      + "text-default-700 font-semibold uppercase "
                      + "text-xs tracking-wide",
                    td: "text-left py-2",
                    tr: "border-b border-default-200 last:border-b-0",
                  }}
                >
                  <TableHeader columns={visibleTimesheetColumns}>
                    {(col) => (
                      <TableColumn key={col.key}>{col.label}</TableColumn>
                    )}
                  </TableHeader>
                  <TableBody items={byDay}>
                    {(d) => (
                      <TableRow key={d.date}>
                        {(columnKey) => (
                          <TableCell>
                            {renderTimesheetCellContent(
                              d,
                              columnKey as TimesheetColumnKey,
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </section>

            <p className="text-xs text-default-500">
              Fuente: <code>{data.source}</code>.
            </p>
          </>
        )}
      </CardBody>
    </Card>
  );
}

interface MetricProps {
  label: string;
  value: string;
}

function Metric({ label, value }: MetricProps) {
  return (
    <div className="col-span-4 md:col-span-4 xl:col-span-4 flex flex-col gap-1 rounded-md border border-divider p-3">
      <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
        {label}
      </p>
      <p className="text-2xl font-bold text-foreground">{value}</p>
    </div>
  );
}

function renderTimesheetCellContent(
  d: TimesheetRow,
  columnKey: TimesheetColumnKey,
): React.ReactNode {
  switch (columnKey) {
    case "day":
      return (
        <span className="text-sm text-foreground capitalize">
          {weekday(d.date)}
        </span>
      );
    case "date":
      return (
        <code className="text-xs text-default-600">
          {d.date}
        </code>
      );
    case "sessions":
      return d.sessions;
    case "active_time":
      return formatDuration(d.active_seconds);
  }
}
