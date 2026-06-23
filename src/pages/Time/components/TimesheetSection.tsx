import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, RotateCcw } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { TimesheetResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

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

export function TimesheetSection() {
  const { me, isAdmin } = useWorkspace();
  const qc = useQueryClient();

  // Default: self. Admin puede override por dev_id (input numérico).
  const [overrideId, setOverrideId] = useState<string>("");
  const parsedOverride = overrideId.trim() === "" ? null : Number(overrideId);
  const validOverride =
    parsedOverride !== null && Number.isFinite(parsedOverride) && parsedOverride > 0;
  const targetId = validOverride ? parsedOverride! : me.id;

  const { data, isLoading, error } = useQuery({
    queryKey: ["getTimesheet", targetId],
    queryFn: async () => (
      await mcp.get<TimesheetResponse>(
        `/api/management/metrics/devs/${targetId}/timesheet`,
      )
    ).data,
    staleTime: 30_000,
  });

  const handleRefresh = () =>
    qc.invalidateQueries({ queryKey: ["getTimesheet", targetId] });

  const byDay = (data?.by_day ?? []).filter(Boolean);

  return (
    <Card shadow="sm">
      <CardHeader className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-foreground">
            Esta semana{data?.week_iso ? ` · ${data.week_iso}` : ""}
          </h2>
          <p className="text-xs text-default-500">
            Timesheet semanal agregado (Lun-Dom). Self por default;{" "}
            {isAdmin
              ? "como admin podés inspeccionar otros devs."
              : "no tenés caps para ver otros devs."}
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
        {isAdmin && (
          <div className="flex flex-wrap items-end gap-3">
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
            {validOverride && data.target?.email && (
              <Chip size="sm" variant="flat" color="warning">
                Viendo dev_id {data.target.id} · {data.target.email}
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
              <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
                Detalle por día
              </p>
              {byDay.length === 0 ? (
                <p className="text-default-500 text-sm">
                  Aún no se registró actividad esta semana.
                </p>
              ) : (
                <Table
                  aria-label="Timesheet por día"
                  removeWrapper
                  classNames={{
                    th: "text-left bg-default-100 text-default-700 font-semibold "
                      + "uppercase text-xs tracking-wide",
                    td: "text-left py-2",
                    tr: "border-b border-default-200 last:border-b-0",
                  }}
                >
                  <TableHeader>
                    <TableColumn>Día</TableColumn>
                    <TableColumn>Fecha</TableColumn>
                    <TableColumn>Sesiones</TableColumn>
                    <TableColumn>Tiempo activo</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {byDay.map((d) => (
                      <TableRow key={d.date}>
                        <TableCell>
                          <span className="text-sm text-foreground capitalize">
                            {weekday(d.date)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <code className="text-xs text-default-600">
                            {d.date}
                          </code>
                        </TableCell>
                        <TableCell>{d.sessions}</TableCell>
                        <TableCell>
                          {formatDuration(d.active_seconds)}
                        </TableCell>
                      </TableRow>
                    ))}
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
