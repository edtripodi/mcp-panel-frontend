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
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/table";
import { Check, Plus, X } from "lucide-react";
import {
  type DateValue,
  getLocalTimeZone,
  parseAbsoluteToLocal,
} from "@internationalized/date";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  ScopeType, TimeWatchConfig, TimeWatchScopeOverride, TimeWatchVisibility,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectScope } from "../../../components/SelectScope";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";

type TimeConfigColumnKey = "scope" | "status" | "actions";

const TIME_CONFIG_COLUMNS: ReadonlyArray<TableColumnSpec<TimeConfigColumnKey>> = [
  { key: "scope", label: "Scope", alwaysVisible: true },
  { key: "status", label: "Estado" },
  { key: "actions", label: "Acciones", alwaysVisible: true },
];

const TIME_CONFIG_TABLE_ID = "time-config-table";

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
  try {
    return parseAbsoluteToLocal(iso);
  } catch {
    return null;
  }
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

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<TimeConfigColumnKey>
  >(() => getStoredVisibility(TIME_CONFIG_TABLE_ID, TIME_CONFIG_COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TIME_CONFIG_TABLE_ID, TIME_CONFIG_COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<TimeConfigColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TIME_CONFIG_TABLE_ID, next);
  };

  const visibleTimeConfigColumns = TIME_CONFIG_COLUMNS.filter(
    (c) => columnVisibility[c.key] !== false,
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["getTimeConfig"],
    queryFn: async () =>
      (await mcp.get<TimeWatchConfig>("/api/management/time/config")).data,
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
    mutationFn: async (payload: Partial<TimeWatchConfig>) =>
      (await mcp.patch<TimeWatchConfig>("/api/management/time/config", payload))
        .data,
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

  // Mutation dedicada para scope_overrides — patch parcial sin tocar el
  // resto del form. PATCH semantics: el backend espera la lista completa
  // ya editada (no diff).
  const overridesMutation = useMutation({
    mutationFn: async (next: TimeWatchScopeOverride[]) =>
      (await mcp.patch<TimeWatchConfig>(
        "/api/management/time/config",
        { scope_overrides: next },
      )).data,
    onSuccess: (resp) => {
      qc.setQueryData(["getTimeConfig"], resp);
    },
  });

  // Sub-form inline para agregar un override nuevo. Un único useState
  // discriminado (regla 6) — `null` = colapsado.
  const [addOverride, setAddOverride] = useState<
    | null
    | { scopeType: ScopeType | ""; scopeId: string; enabled: boolean }
  >(null);

  const handleRemoveOverride = (idx: number) => {
    if (!data) return;
    const next = data.scope_overrides.filter((_, i) => i !== idx);
    overridesMutation.mutate(next);
  };

  const handleAddOverride = () => {
    if (!data || !addOverride) return;
    if (!addOverride.scopeType || !addOverride.scopeId) return;
    // Evitamos duplicados sobre el mismo (scope_type, scope_id).
    const exists = data.scope_overrides.some(
      (o) =>
        o.scope_type === addOverride.scopeType
        && o.scope_id === addOverride.scopeId,
    );
    if (exists) return;
    const next: TimeWatchScopeOverride[] = [
      ...data.scope_overrides,
      {
        scope_type: addOverride.scopeType as ScopeType,
        scope_id: addOverride.scopeId,
        enabled: addOverride.enabled,
      },
    ];
    overridesMutation.mutate(next, {
      onSuccess: () => setAddOverride(null),
    });
  };

  const handleSubmit = () => {
    if (!form || !data) return;
    const payload: Partial<TimeWatchConfig> = {
      enabled: form.enabled,
      visibility: form.visibility,
      idle_threshold_seconds: Math.max(
        0,
        Math.round(form.idleValue * UNIT_TO_SECONDS[form.idleUnit]),
      ),
      daily_cap_seconds: Math.max(
        0,
        Math.round(form.capValue * UNIT_TO_SECONDS[form.capUnit]),
      ),
      pause_until: dateValueToIso(form.pauseUntil),
    };
    mutation.mutate(payload);
  };

  const visibilityChanged =
    !!form && !!data && form.visibility !== data.visibility;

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

                <section className="flex flex-col gap-1.5">
                  <p className="text-sm font-medium text-foreground">
                    Sources permitidas
                  </p>
                  {data.sources_allowed.length === 0 ? (
                    <p className="text-default-500 text-sm">
                      Ninguna source habilitada. El CLI no puede appendear.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {data.sources_allowed.filter(Boolean).map((s) => (
                        <Chip key={s} size="sm" variant="flat">
                          {s}
                        </Chip>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-default-400 border-l-2 border-default-200 pl-2 leading-relaxed">
                    Whitelist de fuentes que pueden appendear heartbeats.
                    Único soportado hoy: <code>agent_hook</code> (SessionStart
                    hook de Claude Code). En el futuro podrían sumarse IDEs
                    o procesos custom; hoy se gestiona desde la DB.
                  </p>
                </section>

                <section className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-sm font-medium text-foreground">
                      Overrides por scope
                    </p>
                    {data.scope_overrides.length > 0 && (
                      <TableColumnsMenu
                        columns={TIME_CONFIG_COLUMNS}
                        value={columnVisibility}
                        onChange={handleColumnVisibilityChange}
                      />
                    )}
                  </div>
                  {data.scope_overrides.length === 0 ? (
                    <p className="text-default-500 text-sm">
                      Sin overrides configurados.
                    </p>
                  ) : (
                    <Table
                      aria-label="Scope overrides"
                      removeWrapper
                      classNames={{
                        th:
                          "sticky top-0 z-10 text-left bg-default-100 " +
                          "text-default-700 font-semibold uppercase " +
                          "text-xs tracking-wide",
                        td: "text-left py-2",
                        tr: "border-b border-default-200 last:border-b-0",
                      }}
                    >
                      <TableHeader columns={visibleTimeConfigColumns}>
                        {(col) => (
                          <TableColumn
                            key={col.key}
                            aria-label={col.key === "actions" ? "Acciones" : undefined}
                          >
                            {col.key === "actions" ? "" : col.label}
                          </TableColumn>
                        )}
                      </TableHeader>
                      <TableBody
                        items={data.scope_overrides
                          .filter(Boolean)
                          .map((o, i) => ({ ...o, _idx: i }))}
                      >
                        {(o) => (
                          <TableRow key={`${o.scope_type}:${o.scope_id}:${o._idx}`}>
                            {(columnKey) => (
                              <TableCell>
                                {renderTimeConfigCellContent(
                                  o,
                                  columnKey as TimeConfigColumnKey,
                                  overridesMutation.isPending,
                                  () => handleRemoveOverride(o._idx),
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  )}

                  {addOverride === null ? (
                    <Button
                      size="sm"
                      variant="flat"
                      startContent={<Plus size={14} />}
                      onPress={() =>
                        setAddOverride({
                          scopeType: "", scopeId: "", enabled: false,
                        })}
                      className="self-start"
                    >
                      Agregar override
                    </Button>
                  ) : (
                    <div className="flex flex-col gap-3 rounded-md border border-divider p-3">
                      <SelectScope
                        scopeType={addOverride.scopeType}
                        scopeId={addOverride.scopeId}
                        onChange={({ scope_type, scope_id }) =>
                          setAddOverride((p) =>
                            p ? { ...p, scopeType: scope_type, scopeId: scope_id } : p)}
                        includeNone={false}
                        isRequired
                        label="Scope a overridear"
                      />
                      <div className="flex items-center gap-3 h-10 px-3 rounded-medium border-2 border-default-200">
                        <Switch
                          size="sm"
                          isSelected={addOverride.enabled}
                          onValueChange={(v) =>
                            setAddOverride((p) => (p ? { ...p, enabled: v } : p))}
                        />
                        <span className="text-sm text-foreground">
                          Tracking {addOverride.enabled
                            ? "habilitado en este scope"
                            : "apagado en este scope"}
                        </span>
                      </div>
                      {overridesMutation.isError && (
                        <ApiErrorMessage error={overridesMutation.error} />
                      )}
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="light"
                          onPress={() => setAddOverride(null)}
                          isDisabled={overridesMutation.isPending}
                        >
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          color="primary"
                          variant="flat"
                          isDisabled={
                            !addOverride.scopeType || !addOverride.scopeId
                          }
                          isLoading={overridesMutation.isPending}
                          onPress={handleAddOverride}
                        >
                          Agregar
                        </Button>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-default-400 border-l-2 border-default-200 pl-2 leading-relaxed">
                    Excepciones por scope (service/FE específico): permiten
                    apagar o forzar el tracking en un nodo puntual sin tocar
                    el master switch. Ejemplo: dejar tracking ON
                    globalmente pero apagarlo en un repo personal.
                  </p>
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
                  Modificar visibility purga retroactivamente{" "}
                  <code>file_path</code> y <code>tool_name</code> de TUS
                  heartbeats (compactados y pendientes). El cambio es
                  irreversible.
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
  /** Texto extendido visible debajo del control. Se renderiza como
   *  bloque con borde izquierdo para diferenciarlo de la descripción
   *  corta. Para detalle que no entra en `description`. */
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

/** Wrapper de form-field uniforme: label arriba (~20px), control en el
 *  medio, descripción corta + hint extendido opcionales abajo. Garantiza
 *  que todos los campos de la sección compartan la misma estructura
 *  vertical y queden alineados por fila. */
function Field({ label, description, hint, className, children }: FieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label className="text-sm font-medium text-foreground">{label}</label>
      {children}
      {description && <p className="text-xs text-default-500">{description}</p>}
      {hint && (
        <p className="text-xs text-default-400 border-l-2 border-default-200 pl-2 leading-relaxed">
          {hint}
        </p>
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

function renderTimeConfigCellContent(
  o: TimeWatchScopeOverride & { _idx: number },
  columnKey: TimeConfigColumnKey,
  removeDisabled: boolean,
  onRemove: () => void,
): React.ReactNode {
  switch (columnKey) {
    case "scope":
      return (
        <code className="text-xs text-foreground">
          {o.scope_type}:{o.scope_id}
        </code>
      );
    case "status":
      return (
        <Chip
          size="sm"
          variant="flat"
          color={o.enabled ? "success" : "default"}
        >
          {o.enabled ? "habilitado" : "deshabilitado"}
        </Chip>
      );
    case "actions":
      return (
        <Button
          size="sm"
          variant="light"
          color="danger"
          isIconOnly
          aria-label={`Eliminar override ${o.scope_type}:${o.scope_id}`}
          isDisabled={removeDisabled}
          onPress={onRemove}
        >
          <X size={14} />
        </Button>
      );
  }
}

/** Input numérico + selector de unidad (s/m/h). El valor se mantiene tal
 *  cual al cambiar la unidad: la conversión a segundos ocurre solo al
 *  serializar el payload, así el usuario no ve saltos confusos en el
 *  número. */
function DurationInput({
  label,
  description,
  hint,
  value,
  unit,
  onValueChange,
  onUnitChange,
  className,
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
