import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { DatePicker } from "@heroui/date-picker";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { Switch } from "@heroui/switch";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { Check, Info } from "lucide-react";
import {
  type DateValue, getLocalTimeZone, parseAbsoluteToLocal,
} from "@internationalized/date";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  TimeWatchConfig, TimeWatchVisibility,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

type TimeUnit = "s" | "m" | "h";

const UNIT_TO_SECONDS: Record<TimeUnit, number> = { s: 1, m: 60, h: 3600 };

const UNIT_OPTIONS: { key: TimeUnit; label: string }[] = [
  { key: "s", label: "Segundos" },
  { key: "m", label: "Minutos" },
  { key: "h", label: "Horas" },
];

interface FormState {
  enabled: boolean;
  visibility: TimeWatchVisibility;
  idleValue: number;
  idleUnit: TimeUnit;
  capValue: number;
  capUnit: TimeUnit;
  pauseUntil: DateValue | null;
}

function safeParseDateTime(iso: string | null | undefined): DateValue | null {
  if (!iso) return null;
  try { return parseAbsoluteToLocal(iso); } catch { return null; }
}

function dateValueToIso(v: DateValue | null): string | null {
  if (!v) return null;
  return v.toDate(getLocalTimeZone()).toISOString();
}

function configToForm(c: TimeWatchConfig): FormState {
  // El backend siempre devuelve segundos. Default unit = "s" (no
  // adivinamos minutos/horas: el user puede cambiarlo si quiere).
  return {
    enabled: c.enabled,
    visibility: c.visibility,
    idleValue: c.idle_threshold_seconds,
    idleUnit: "s",
    capValue: c.daily_cap_seconds,
    capUnit: "s",
    pauseUntil: safeParseDateTime(c.pause_until),
  };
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

  // Auto-clear del chip "Guardado" tras 3s. Sin esto el banner queda
  // pegado para siempre (TanStack mantiene isSuccess hasta el próximo
  // mutate/reset).
  useEffect(() => {
    if (!mutation.isSuccess) return;
    const t = setTimeout(() => mutation.reset(), 3000);
    return () => clearTimeout(t);
  }, [mutation.isSuccess, mutation]);

  const handleSubmit = () => {
    if (!form || !data) return;
    const payload: Partial<TimeWatchConfig> = {
      enabled: form.enabled,
      visibility: form.visibility,
      idle_threshold_seconds:
        Math.max(0, Math.round(form.idleValue * UNIT_TO_SECONDS[form.idleUnit])),
      daily_cap_seconds:
        Math.max(0, Math.round(form.capValue * UNIT_TO_SECONDS[form.capUnit])),
      pause_until: dateValueToIso(form.pauseUntil),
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
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 md:gap-5 xl:gap-6 items-start">
              {/* Columna izquierda — parámetros operacionales */}
              <div className="flex flex-col gap-4">
                <Field
                  label="Tracking habilitado"
                  description="Si está apagado, el CLI no envía heartbeats."
                  hint="Master switch global. Para una pausa puntual sin perder configuración usá 'Pausar hasta'; para excluir un service/FE específico usá scope overrides."
                >
                  <div className="flex items-center gap-3 h-10 px-3 rounded-medium border-2 border-default-200 hover:border-default-400 transition">
                    <Switch
                      size="sm"
                      isSelected={form.enabled}
                      onValueChange={(v) => patchKey("enabled", v)}
                    />
                    <span className="text-sm text-foreground">
                      {form.enabled ? "Activo" : "Apagado"}
                    </span>
                  </div>
                </Field>
                <Field
                  label="Visibilidad"
                  description="Quién puede ver tu agregado."
                  hint="'Solo yo' es el máximo privacy. 'Mi team' lo expone a miembros del owner team del scope. 'Toda la org' lo hace visible a cualquier dev autenticado. Bajar la visibilidad purga retroactivamente file_path y tool_name de TUS heartbeats — el cambio es irreversible."
                >
                  <Select
                    size="sm"
                    variant="bordered"
                    aria-label="Visibilidad"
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
                </Field>
                <DurationInput
                  label="Umbral de inactividad"
                  description="Tras cuánto sin actividad se cierra una sesión."
                  hint="Si el CLI no detecta actividad (tool-call, prompt, edit) durante este intervalo, cierra la sesión actual. Default 300s (5 min). Subilo si trabajás con pausas largas para reflexionar; bajálo si querés sesiones más granulares."
                  value={form.idleValue}
                  unit={form.idleUnit}
                  onValueChange={(v) => patchKey("idleValue", v)}
                  onUnitChange={(u) => patchKey("idleUnit", u)}
                />
                <DurationInput
                  label="Tope diario"
                  description="Máximo de tiempo activo a registrar por día."
                  hint="Cap defensivo: si por algún motivo el CLI siguiera enviando más allá de esto, el server descarta el excedente. Default 36000s (10h). Pensado para evitar conteos absurdos por bugs del hook, no como meta de trabajo."
                  value={form.capValue}
                  unit={form.capUnit}
                  onValueChange={(v) => patchKey("capValue", v)}
                  onUnitChange={(u) => patchKey("capUnit", u)}
                />
              </div>

              {/* Columna derecha — pausa + info read-only */}
              <div className="flex flex-col gap-4">
                <Field
                  label="Pausar hasta"
                  description={
                    data.pause_until
                      ? "El tracking está pausado hasta este momento."
                      : "Si no se setea, el tracking corre sin pausa."
                  }
                  hint="Pausa programada: durante este intervalo el CLI no envía heartbeats aunque el master switch esté ON. Útil para vacaciones o licencias sin tener que recordar reactivar el tracking. Reanudar ahora limpia el campo y retoma el tracking inmediatamente."
                >
                  <div className="flex items-stretch gap-2">
                    <DatePicker
                      size="sm"
                      variant="bordered"
                      aria-label="Pausar hasta"
                      granularity="minute"
                      hourCycle={24}
                      value={form.pauseUntil}
                      onChange={(v) => patchKey("pauseUntil", v)}
                      className="flex-1"
                    />
                    <Button
                      size="sm"
                      variant="flat"
                      color="warning"
                      isDisabled={!data.pause_until}
                      onPress={handleResumeNow}
                      className="flex-shrink-0"
                    >
                      Reanudar ahora
                    </Button>
                  </div>
                </Field>

                <section className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-foreground">
                      Sources permitidas
                    </p>
                    <Tooltip
                      content={
                        <span className="max-w-xs block text-xs">
                          Whitelist de fuentes que pueden appendear
                          heartbeats. Único soportado hoy:
                          {" "}<code>agent_hook</code> (SessionStart hook de
                          Claude Code). En el futuro podrían sumarse IDEs o
                          procesos custom; hoy se gestiona desde la DB.
                        </span>
                      }
                      placement="top"
                    >
                      <span
                        tabIndex={0}
                        aria-label="Ayuda: sources permitidas"
                        className="text-default-400 hover:text-foreground cursor-help"
                      >
                        <Info size={14} />
                      </span>
                    </Tooltip>
                  </div>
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

                <section className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-foreground">
                      Overrides por scope
                    </p>
                    <Tooltip
                      content={
                        <span className="max-w-xs block text-xs">
                          Excepciones por scope (service/FE específico):
                          permiten apagar o forzar el tracking en un nodo
                          puntual sin tocar el master switch. Ejemplo: dejar
                          tracking ON globalmente pero apagarlo en un
                          repo personal. Hoy se editan desde el CLI con
                          {" "}<code>mcp_time scope</code>.
                        </span>
                      }
                      placement="top"
                    >
                      <span
                        tabIndex={0}
                        aria-label="Ayuda: overrides por scope"
                        className="text-default-400 hover:text-foreground cursor-help"
                      >
                        <Info size={14} />
                      </span>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-default-500">
                    Edit todavía no implementado en el panel — usá
                    {" "}<code>mcp_time scope</code> desde el CLI.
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
              </div>
            </div>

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

            <div className="flex items-center justify-end gap-3">
              {mutation.isSuccess && (
                <Chip
                  size="sm"
                  variant="flat"
                  color="success"
                  startContent={<Check size={14} />}
                >
                  Configuración guardada
                </Chip>
              )}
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

interface FieldProps {
  label: string;
  description?: string;
  /** Texto extendido. Aparece como tooltip al hover del icono Info al
   *  lado del label. Para detalle que no entra en `description`. */
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

/** Wrapper de form-field uniforme: label arriba (~20px), control en el
 *  medio, descripción abajo. Garantiza que todos los campos de la sección
 *  compartan la misma estructura vertical y queden alineados por fila. */
function Field({
  label, description, hint, className, children,
}: FieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <div className="flex items-center gap-1.5">
        <label className="text-sm font-medium text-foreground">{label}</label>
        {hint && (
          <Tooltip
            content={<span className="max-w-xs block text-xs">{hint}</span>}
            placement="top"
          >
            <span
              tabIndex={0}
              aria-label={`Ayuda: ${label}`}
              className="text-default-400 hover:text-foreground cursor-help"
            >
              <Info size={14} />
            </span>
          </Tooltip>
        )}
      </div>
      {children}
      {description && (
        <p className="text-xs text-default-500">{description}</p>
      )}
    </div>
  );
}

interface DurationInputProps {
  label: string;
  description: string;
  hint?: string;
  value: number;
  unit: TimeUnit;
  onValueChange: (next: number) => void;
  onUnitChange: (next: TimeUnit) => void;
  className?: string;
}

/** Input numérico + selector de unidad (s/m/h). El valor se mantiene tal
 *  cual al cambiar la unidad: la conversión a segundos ocurre solo al
 *  serializar el payload, así el usuario no ve saltos confusos en el
 *  número. */
function DurationInput({
  label, description, hint, value, unit,
  onValueChange, onUnitChange, className,
}: DurationInputProps) {
  return (
    <Field
      label={label}
      description={description}
      hint={hint}
      className={className}
    >
      <div className="flex items-stretch gap-2">
        <Input
          size="sm"
          variant="bordered"
          type="number"
          aria-label={label}
          value={String(value)}
          onValueChange={(v) => onValueChange(Number(v) || 0)}
          min={0}
          step={1}
          className="flex-1"
        />
        <Select
          size="sm"
          variant="bordered"
          aria-label={`Unidad de ${label}`}
          selectedKeys={new Set([unit])}
          onSelectionChange={(keys) => {
            const u = Array.from(keys)[0] as TimeUnit | undefined;
            if (u) onUnitChange(u);
          }}
          className="w-32 flex-shrink-0"
        >
          {UNIT_OPTIONS.map((opt) => (
            <SelectItem key={opt.key}>{opt.label}</SelectItem>
          ))}
        </Select>
      </div>
    </Field>
  );
}
