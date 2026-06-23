import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { Switch } from "@heroui/switch";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  TimeWatchConfig, TimeWatchVisibility,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

interface FormState {
  enabled: boolean;
  visibility: TimeWatchVisibility;
  idle_threshold_seconds: number;
  daily_cap_seconds: number;
  pause_until: string;
}

function configToForm(c: TimeWatchConfig): FormState {
  return {
    enabled: c.enabled,
    visibility: c.visibility,
    idle_threshold_seconds: c.idle_threshold_seconds,
    daily_cap_seconds: c.daily_cap_seconds,
    pause_until: c.pause_until ?? "",
  };
}

/** El backend espera ISO-8601 UTC. El <Input type="datetime-local"> devuelve
 *  "YYYY-MM-DDTHH:MM" en LOCAL TZ — lo serializamos a UTC via `new Date()`. */
function localDatetimeToIso(local: string): string | null {
  if (!local.trim()) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Convierte un ISO UTC a "YYYY-MM-DDTHH:MM" en LOCAL TZ para el input. */
function isoToLocalDatetime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => n.toString().padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T`
    + `${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

export function TimeConfigSection() {
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["getTimeConfig"],
    queryFn: async () => (
      await mcp.get<TimeWatchConfig>("/api/management/time/config")
    ).data,
    staleTime: 30_000,
  });

  const [form, setForm] = useState<FormState | null>(null);

  // Hidrata el formulario una vez que la query resuelve.
  useEffect(() => {
    if (data && form === null) setForm(configToForm(data));
  }, [data, form]);

  const patchKey = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => (prev ? { ...prev, [k]: v } : prev));

  const mutation = useMutation({
    mutationFn: async (payload: Partial<TimeWatchConfig>) => (
      await mcp.patch<TimeWatchConfig>("/api/management/time/config", payload)
    ).data,
    onSuccess: (resp) => {
      qc.setQueryData(["getTimeConfig"], resp);
      setForm(configToForm(resp));
    },
  });

  const handleSubmit = () => {
    if (!form || !data) return;
    const payload: Partial<TimeWatchConfig> = {
      enabled: form.enabled,
      visibility: form.visibility,
      idle_threshold_seconds: form.idle_threshold_seconds,
      daily_cap_seconds: form.daily_cap_seconds,
      pause_until: localDatetimeToIso(form.pause_until),
    };
    mutation.mutate(payload);
  };

  const visibilityChanged = !!form && !!data && form.visibility !== data.visibility;

  const handleResumeNow = () => {
    if (!data) return;
    mutation.mutate({ pause_until: null });
  };

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <h2 className="text-base font-semibold text-foreground">
          Configuración
        </h2>
        <p className="text-xs text-default-500">
          Estos parámetros gobiernan el ingest del CLI (`mcp_time`). El panel
          solo lee y modifica — el envío de heartbeats lo hace tu hook local.
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando configuración…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !form || !data ? null : (
          <>
            <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
              <div className="col-span-4 md:col-span-4 xl:col-span-6 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Tracking habilitado
                  </p>
                  <p className="text-xs text-default-500">
                    Si está apagado, el CLI no envía heartbeats.
                  </p>
                </div>
                <Switch
                  size="sm"
                  isSelected={form.enabled}
                  onValueChange={(v) => patchKey("enabled", v)}
                />
              </div>
              <Select
                size="sm"
                variant="bordered"
                label="Visibilidad"
                description="Quién puede ver tu agregado."
                className="col-span-4 md:col-span-4 xl:col-span-6"
                selectedKeys={new Set([form.visibility])}
                onSelectionChange={(keys) => {
                  const v = Array.from(keys)[0] as TimeWatchVisibility;
                  patchKey("visibility", v);
                }}
              >
                <SelectItem key="self">Solo yo (self)</SelectItem>
                <SelectItem key="team">Mi team</SelectItem>
                <SelectItem key="org">Toda la org</SelectItem>
              </Select>
              <Input
                size="sm"
                variant="bordered"
                type="number"
                label="Umbral de inactividad (segundos)"
                description="Tras cuánto sin actividad se cierra una sesión."
                value={String(form.idle_threshold_seconds)}
                onValueChange={(v) =>
                  patchKey("idle_threshold_seconds", Number(v) || 0)}
                min={60}
                step={60}
                className="col-span-4 md:col-span-4 xl:col-span-6"
              />
              <Input
                size="sm"
                variant="bordered"
                type="number"
                label="Tope diario (segundos)"
                description="Máximo de tiempo activo a registrar por día."
                value={String(form.daily_cap_seconds)}
                onValueChange={(v) =>
                  patchKey("daily_cap_seconds", Number(v) || 0)}
                min={3600}
                step={3600}
                className="col-span-4 md:col-span-4 xl:col-span-6"
              />
              <Input
                size="sm"
                variant="bordered"
                type="datetime-local"
                label="Pausar hasta"
                description={
                  data.pause_until
                    ? "El tracking está pausado hasta este momento."
                    : "Si no se setea, el tracking corre sin pausa."
                }
                value={form.pause_until
                  ? isoToLocalDatetime(localDatetimeToIso(form.pause_until)
                    ?? form.pause_until)
                  : ""}
                onValueChange={(v) => patchKey("pause_until", v)}
                className="col-span-4 md:col-span-6 xl:col-span-9"
              />
              <Button
                size="sm"
                variant="flat"
                color="warning"
                isDisabled={!data.pause_until}
                onPress={handleResumeNow}
                className="col-span-4 md:col-span-2 xl:col-span-3 self-end"
              >
                Reanudar ahora
              </Button>
            </div>

            <Divider />

            <section className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
                Sources permitidas
              </p>
              {data.sources_allowed.length === 0 ? (
                <p className="text-default-500 text-sm">
                  Ninguna source habilitada. El CLI no puede appendear.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {data.sources_allowed.filter(Boolean).map((s) => (
                    <Chip key={s} size="sm" variant="flat">{s}</Chip>
                  ))}
                </div>
              )}
            </section>

            <Divider />

            <section className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
                Overrides por scope
              </p>
              <p className="text-xs text-default-500">
                Permiten apagar el tracking en un service/FE específico sin
                tocar el master switch. Edit todavía no implementado en el
                panel — usá `mcp_time scope` desde el CLI.
              </p>
              {data.scope_overrides.length === 0 ? (
                <p className="text-default-500 text-sm">
                  Sin overrides configurados.
                </p>
              ) : (
                <Table
                  aria-label="Scope overrides"
                  removeWrapper
                  classNames={{
                    th: "text-left bg-default-100 text-default-700 font-semibold "
                      + "uppercase text-xs tracking-wide",
                    td: "text-left py-2",
                    tr: "border-b border-default-200 last:border-b-0",
                  }}
                >
                  <TableHeader>
                    <TableColumn>Scope</TableColumn>
                    <TableColumn>Estado</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {data.scope_overrides.filter(Boolean).map((o, i) => (
                      <TableRow key={`${o.scope_type}:${o.scope_id}:${i}`}>
                        <TableCell>
                          <code className="text-xs text-foreground">
                            {o.scope_type}:{o.scope_id}
                          </code>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="sm"
                            variant="flat"
                            color={o.enabled ? "success" : "default"}
                          >
                            {o.enabled ? "habilitado" : "deshabilitado"}
                          </Chip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>

            <Divider />

            {visibilityChanged && (
              <div className="rounded-md border border-warning-200 bg-warning-50 p-3 space-y-1">
                <p className="text-sm text-warning-700 font-medium">
                  Cambio de visibilidad
                </p>
                <p className="text-xs text-default-600">
                  Modificar visibility purga retroactivamente
                  {" "}<code>file_path</code> y <code>tool_name</code> de TUS
                  heartbeats (compactados y pendientes). El cambio es irreversible.
                </p>
              </div>
            )}

            {mutation.isError && <ApiErrorMessage error={mutation.error} />}

            <div className="flex justify-end">
              <Button
                size="sm"
                color="primary"
                variant="flat"
                isLoading={mutation.isPending}
                onPress={handleSubmit}
              >
                Guardar cambios
              </Button>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
