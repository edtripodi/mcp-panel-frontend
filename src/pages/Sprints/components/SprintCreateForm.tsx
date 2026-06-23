import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import { Input, Textarea } from "@heroui/input";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { Switch } from "@heroui/switch";
import {
  type DateValue, getLocalTimeZone,
} from "@internationalized/date";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { ScopeType, SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectScope } from "../../../components/SelectScope";
import { SelectTeam } from "../../../components/SelectTeam";
import { SelectSprint } from "../../Plans/components/SelectSprint";

interface FormState {
  title: string;
  goal_md: string;
  ownerTeamSlug: string;
  scopeType: ScopeType | "";
  scopeId: string;
  startsAt: DateValue | null;
  endsAt: DateValue | null;
  parentSprintId: number | null;
  allowDirectPlanLink: boolean;
}

const EMPTY_FORM: FormState = {
  title: "",
  goal_md: "",
  ownerTeamSlug: "",
  scopeType: "",
  scopeId: "",
  startsAt: null,
  endsAt: null,
  parentSprintId: null,
  allowDirectPlanLink: false,
};

function toIso(v: DateValue | null): string | null {
  if (!v) return null;
  return v.toDate(getLocalTimeZone()).toISOString();
}

export interface SprintCreateFormProps {
  onSuccess: (created: SprintLite) => void;
  onCancel: () => void;
}

export function SprintCreateForm({
  onSuccess, onCancel,
}: SprintCreateFormProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const create = useMutation({
    mutationFn: async (s: FormState) => {
      const startsIso = toIso(s.startsAt);
      const endsIso = toIso(s.endsAt);
      if (!startsIso || !endsIso) {
        throw new Error("Faltan fechas de inicio/fin del sprint.");
      }
      const body: Record<string, unknown> = {
        title: s.title.trim(),
        goal_md: s.goal_md,
        owner_team_role_slug: s.ownerTeamSlug,
        scope_type: s.scopeType as string,
        scope_id: s.scopeType === "global" ? "*" : s.scopeId,
        starts_at: startsIso,
        ends_at: endsIso,
        allow_direct_plan_link: s.allowDirectPlanLink,
      };
      if (s.parentSprintId != null) body.parent_sprint_id = s.parentSprintId;
      return (
        await mcp.post<SprintLite>("/api/management/sprints", body)
      ).data;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarSprints"] });
      qc.invalidateQueries({ queryKey: ["getListarMisSprints"] });
      qc.invalidateQueries({ queryKey: ["getWorkspace"] });
      onSuccess(created);
    },
  });

  const datesOK =
    form.startsAt != null && form.endsAt != null;
  const canSubmit =
    form.title.trim() !== "" &&
    form.ownerTeamSlug !== "" &&
    form.scopeType !== "" &&
    (form.scopeType === "global" || form.scopeId !== "") &&
    datesOK &&
    !create.isPending;

  return (
    <>
      <ModalHeader className="flex flex-col gap-1">
        <span>Crear sprint</span>
        <span className="text-xs text-default-500 font-normal">
          Anclás un objetivo a un team y a un período. Plans/Tasks con kind
          requerido van a colgar de este sprint.
        </span>
      </ModalHeader>
      <ModalBody className="space-y-3">
        <Input
          size="sm"
          variant="bordered"
          label="Título"
          isRequired
          value={form.title}
          onValueChange={(v) => setField("title", v)}
          description="Resumen corto del objetivo del sprint."
        />
        <Textarea
          size="sm"
          variant="bordered"
          label="Objetivo (markdown)"
          minRows={3}
          value={form.goal_md}
          onValueChange={(v) => setField("goal_md", v)}
          description="Qué se busca lograr. Soporta markdown (GFM)."
        />
        <SelectTeam
          value={form.ownerTeamSlug}
          onChange={(slug) => setField("ownerTeamSlug", slug)}
          label="Owner team"
          description="Solo miembros de este team pueden manejar el sprint."
          isRequired
        />
        <SelectScope
          scopeType={form.scopeType}
          scopeId={form.scopeId}
          onChange={({ scope_type, scope_id }) =>
            setForm((p) => ({
              ...p, scopeType: scope_type, scopeId: scope_id,
            }))}
          includeNone={false}
          isRequired
          label="Scope"
        />
        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <DatePicker
              size="sm"
              variant="bordered"
              label="Inicio"
              granularity="minute"
              hourCycle={24}
              value={form.startsAt}
              onChange={(v) => setField("startsAt", v)}
              description="Hora local (Argentina); se guarda en UTC."
              isRequired
            />
          </div>
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <DatePicker
              size="sm"
              variant="bordered"
              label="Fin"
              granularity="minute"
              hourCycle={24}
              value={form.endsAt}
              onChange={(v) => setField("endsAt", v)}
              description="Hora local (Argentina); se guarda en UTC."
              isRequired
            />
          </div>
        </div>
        <SelectSprint
          value={form.parentSprintId}
          onChange={(id) => setField("parentSprintId", id)}
          label="Sprint padre (opcional)"
          description="Para sprints anidados (sub-objetivos del padre). El scope hijo debe ser ⊆ del padre."
          scopeType={form.scopeType || undefined}
          scopeId={form.scopeId || undefined}
        />
        <Switch
          size="sm"
          isSelected={form.allowDirectPlanLink}
          onValueChange={(v) => setField("allowDirectPlanLink", v)}
        >
          <span className="text-xs">
            Permitir que devs ajenos al owner team linkeen plans directamente
          </span>
        </Switch>
        {create.isError && <ApiErrorMessage error={create.error} />}
      </ModalBody>
      <ModalFooter>
        <Button size="sm" variant="light" onPress={onCancel}>
          Cancelar
        </Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={create.isPending}
          onPress={() => create.mutate(form)}
        >
          Crear sprint
        </Button>
      </ModalFooter>
    </>
  );
}
