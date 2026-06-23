import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import { Input, Textarea } from "@heroui/input";
import { Switch } from "@heroui/switch";
import {
  type DateValue, getLocalTimeZone, parseAbsoluteToLocal,
} from "@internationalized/date";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

interface FormState {
  title: string;
  goal_md: string;
  startsAt: DateValue | null;
  endsAt: DateValue | null;
  allowDirectPlanLink: boolean;
}

function safeParse(iso: string | null | undefined): DateValue | null {
  if (!iso) return null;
  try { return parseAbsoluteToLocal(iso); } catch { return null; }
}

function toIso(v: DateValue | null): string | null {
  if (!v) return null;
  return v.toDate(getLocalTimeZone()).toISOString();
}

function buildInitialForm(sprint: SprintLite): FormState {
  return {
    title: sprint.title,
    goal_md: sprint.goal_md ?? "",
    startsAt: safeParse(sprint.starts_at),
    endsAt: safeParse(sprint.ends_at),
    allowDirectPlanLink: sprint.allow_direct_plan_link,
  };
}

export interface SprintEditSectionProps {
  sprint: SprintLite;
}

/** Edita campos mutables del sprint vía PATCH. El status, slug, scope,
 *  owner_team y parent_sprint son inmutables — para cambiarlos hay que
 *  cancelar y crear uno nuevo. */
export function SprintEditSection({ sprint }: SprintEditSectionProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() => buildInitialForm(sprint));
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  // Reset cuando cambia el sprint cargado.
  useEffect(() => {
    setForm(buildInitialForm(sprint));
  }, [sprint.id]);

  const patch = useMutation({
    mutationFn: async (body: Record<string, unknown>) => (
      await mcp.patch<SprintLite>(
        `/api/management/sprints/${sprint.id}`, body,
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getSprint", sprint.id] });
      qc.invalidateQueries({ queryKey: ["getListarSprints"] });
      qc.invalidateQueries({ queryKey: ["getListarMisSprints"] });
      qc.invalidateQueries({ queryKey: ["getSprintEvents", sprint.id] });
    },
  });

  // Solo los estados terminales bloquean la edición. `draft` es
  // pre-active (sprint armándose); el backend acepta PATCH sobre él.
  const isLocked = sprint.status === "closed" || sprint.status === "cancelled";
  const startsIso = toIso(form.startsAt);
  const endsIso = toIso(form.endsAt);

  const dirty =
    form.title.trim() !== sprint.title ||
    form.goal_md !== (sprint.goal_md ?? "") ||
    startsIso !== sprint.starts_at ||
    endsIso !== sprint.ends_at ||
    form.allowDirectPlanLink !== sprint.allow_direct_plan_link;

  const handleSubmit = () => {
    if (!dirty || form.title.trim() === "") return;
    const body: Record<string, unknown> = {};
    if (form.title.trim() !== sprint.title) body.title = form.title.trim();
    if (form.goal_md !== (sprint.goal_md ?? "")) body.goal_md = form.goal_md;
    if (startsIso && startsIso !== sprint.starts_at) {
      body.starts_at = startsIso;
    }
    if (endsIso && endsIso !== sprint.ends_at) body.ends_at = endsIso;
    if (form.allowDirectPlanLink !== sprint.allow_direct_plan_link) {
      body.allow_direct_plan_link = form.allowDirectPlanLink;
    }
    patch.mutate(body);
  };

  const handleReset = () => setForm(buildInitialForm(sprint));

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Editar sprint
      </p>
      {isLocked && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-2 text-xs text-warning-700">
          Sprint {sprint.status} — la edición está bloqueada. Para cambiar
          algo, creá un sprint nuevo.
        </div>
      )}
      <Input
        size="sm"
        variant="bordered"
        label="Título"
        value={form.title}
        onValueChange={(v) => setField("title", v)}
        isDisabled={isLocked}
      />
      <Textarea
        size="sm"
        variant="bordered"
        label="Objetivo (markdown)"
        minRows={2}
        maxRows={4}
        value={form.goal_md}
        onValueChange={(v) => setField("goal_md", v)}
        isDisabled={isLocked}
      />
      <div className="grid grid-cols-2 gap-2">
        <DatePicker
          size="sm"
          variant="bordered"
          label="Inicio"
          granularity="minute"
          hourCycle={24}
          value={form.startsAt}
          onChange={(v) => setField("startsAt", v)}
          isDisabled={isLocked}
        />
        <DatePicker
          size="sm"
          variant="bordered"
          label="Fin"
          granularity="minute"
          hourCycle={24}
          value={form.endsAt}
          onChange={(v) => setField("endsAt", v)}
          isDisabled={isLocked}
        />
      </div>
      <Switch
        size="sm"
        isSelected={form.allowDirectPlanLink}
        onValueChange={(v) => setField("allowDirectPlanLink", v)}
        isDisabled={isLocked}
      >
        <span className="text-xs">Permitir linkeo directo de plans</span>
      </Switch>
      <div className="flex items-center justify-end gap-2">
        {dirty && !isLocked && (
          <Button size="sm" variant="light" onPress={handleReset}>
            Descartar
          </Button>
        )}
        <Button
          size="sm"
          color="primary"
          variant="flat"
          isDisabled={isLocked || !dirty || form.title.trim() === ""}
          isLoading={patch.isPending}
          onPress={handleSubmit}
        >
          Guardar cambios
        </Button>
      </div>
      {patch.isError && <ApiErrorMessage error={patch.error} />}
    </div>
  );
}
