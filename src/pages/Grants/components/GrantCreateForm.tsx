import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { Switch } from "@heroui/switch";
import {
  type CalendarDate, parseDate,
} from "@internationalized/date";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  GrantCreateResponse, ScopeType,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectCapability } from "../../../components/SelectCapability";
import { SelectScope } from "../../../components/SelectScope";
import { useWorkspace, type ScopeRef } from "../../../contexts/WorkspaceContext";

interface FormState {
  devEmail: string;
  capability: string;
  scopeType: ScopeType | "";
  scopeId: string;
  permanent: boolean;
  /** YYYY-MM-DD. Vacío si no se eligió fecha. */
  expiresDate: string;
}

const EMPTY_FORM: FormState = {
  devEmail: "",
  capability: "",
  scopeType: "",
  scopeId: "",
  permanent: false,
  expiresDate: "",
};

function safeParseDate(s: string): CalendarDate | null {
  try { return s ? parseDate(s) : null; } catch { return null; }
}

export interface GrantCreateFormProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export function GrantCreateForm({
  onSuccess, onCancel,
}: GrantCreateFormProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const setKey = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const create = useMutation({
    mutationFn: async (body: Record<string, string>) => (
      await mcp.post<GrantCreateResponse>("/api/management/grants", body)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarGrants"] });
      qc.invalidateQueries({ queryKey: ["getDevGrants"] });
      qc.invalidateQueries({ queryKey: ["getDevCapabilities"] });
      onSuccess();
    },
  });

  // El servidor hard-gatea con MANAGE_GRANTS sobre el scope destino.
  // Acá replicamos el check para feedback inmediato + esconder submit.
  const { has } = useWorkspace();
  const scopeRef: ScopeRef | null = (() => {
    if (form.scopeType === "global") return { type: "global" };
    if (form.scopeType === "service" && form.scopeId) {
      return { type: "service", id: form.scopeId };
    }
    if (form.scopeType === "frontend_project" && form.scopeId) {
      return { type: "frontend_project", id: form.scopeId };
    }
    return null;
  })();
  const canGrantHere = scopeRef ? has("manage_grants", scopeRef) : true;

  const valid =
    form.devEmail !== "" &&
    form.capability !== "" &&
    form.scopeType !== "" &&
    (form.scopeType === "global" || form.scopeId !== "") &&
    (form.permanent || form.expiresDate !== "") &&
    canGrantHere;

  const handleSubmit = () => {
    if (!valid) return;
    const body: Record<string, string> = {
      dev_email: form.devEmail,
      capability: form.capability,
      scope_type: form.scopeType as string,
      scope_id: form.scopeType === "global" ? "*" : form.scopeId,
    };
    if (!form.permanent) {
      // Midnight UTC del día elegido (la doc usa ese formato).
      body.expires_at = `${form.expiresDate}T00:00:00Z`;
    }
    create.mutate(body);
  };

  return (
    <>
      <ModalHeader className="flex flex-col gap-1">
        <span>Otorgar capability</span>
        <span className="text-xs text-default-500 font-normal">
          Crea un DevAccess directo. Idempotente: si ya existe un grant con
          la misma tupla (dev, capability, scope), se actualiza el TTL.
        </span>
      </ModalHeader>
      <ModalBody className="space-y-3">
        <SelectAssignee
          value={form.devEmail}
          onChange={(email) => setKey("devEmail", email)}
          label="Dev"
          description="Beneficiario del grant."
          isRequired
        />
        <SelectCapability
          value={form.capability}
          onChange={(v) => setKey("capability", v)}
          isRequired
          description="Capability del catálogo cerrado del backend."
        />
        <SelectScope
          scopeType={form.scopeType}
          scopeId={form.scopeId}
          onChange={({ scope_type, scope_id }) =>
            setForm((prev) => ({
              ...prev, scopeType: scope_type, scopeId: scope_id,
            }))}
          includeNone={false}
          isRequired
          label="Scope"
        />
        <div className="space-y-2">
          <Switch
            size="sm"
            isSelected={form.permanent}
            onValueChange={(v) =>
              setForm((p) => ({
                ...p,
                permanent: v,
                expiresDate: v ? "" : p.expiresDate,
              }))}
          >
            <span className="text-xs">
              Permanente (sin TTL — no recomendado para grants directos)
            </span>
          </Switch>
          {!form.permanent && (
            <DatePicker
              size="sm"
              variant="bordered"
              label="Expira"
              granularity="day"
              value={safeParseDate(form.expiresDate)}
              onChange={(d) =>
                setKey("expiresDate", d ? d.toString() : "")}
              description="Se envía como `<fecha>T00:00:00Z` (UTC)."
              isRequired
            />
          )}
        </div>
        {scopeRef && !canGrantHere && (
          <p className="text-xs text-danger">
            No tenés <code>manage_grants</code> sobre este scope. Pedile a un
            admin o al tech_lead del scope que te otorgue la capability.
          </p>
        )}
        {create.isError && <ApiErrorMessage error={create.error} />}
      </ModalBody>
      <ModalFooter>
        <Button size="sm" variant="light" onPress={onCancel}>
          Cancelar
        </Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!valid}
          isLoading={create.isPending}
          onPress={handleSubmit}
        >
          Otorgar
        </Button>
      </ModalFooter>
    </>
  );
}
