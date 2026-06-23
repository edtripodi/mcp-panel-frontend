import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus2 } from "lucide-react";
import { useState } from "react";
import { SCOPE_TYPE_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { ScopeType } from "../../../api/types";
import { VALID_SCOPE_TYPES } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { ScopeIdPicker } from "../../../components/ScopeIdPicker";
import { SelectAssignee } from "../../../components/SelectAssignee";

interface FormState {
  dev_email: string;
  scope_type: string;
  /** Multi: una membership se crea por cada scope_id elegido. */
  scope_ids: string[];
}

const EMPTY_FORM: FormState = {
  dev_email: "", scope_type: "service", scope_ids: [],
};

export interface TeamAddMemberFormProps {
  teamSlug: string;
}

/** Fan-out por scope_id: una membership por cada elemento del array.
 *  `promise.allSettled` separa éxitos y fallos para no abortar el batch
 *  cuando un scope ya estaba dado de alta (UNIQUE constraint del back). */
export function TeamAddMemberForm({ teamSlug }: TeamAddMemberFormProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const addMember = useMutation({
    mutationFn: async (body: FormState) => {
      type CallResult = { scope_id: string; ok: boolean; error?: unknown };
      const results = await Promise.allSettled(
        body.scope_ids.map((scope_id): Promise<CallResult> =>
          mcp.post(`/api/management/teams/${teamSlug}/members`, {
            dev_email: body.dev_email,
            scope_type: body.scope_type,
            scope_id,
          })
            .then(() => ({ scope_id, ok: true }))
            .catch((err: unknown) => ({ scope_id, ok: false, error: err })),
        ),
      );
      const flat: CallResult[] = results.map((r) =>
        r.status === "fulfilled"
          ? r.value
          : { scope_id: "?", ok: false, error: r.reason },
      );
      const failed = flat.filter((x) => !x.ok);
      if (failed.length === flat.length && flat.length > 0) {
        throw failed[0].error ?? new Error("add_member_failed");
      }
      return { added: flat.filter((x) => x.ok).length, total: flat.length };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamMembers", teamSlug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      setForm(EMPTY_FORM);
    },
  });

  const canSubmit =
    form.dev_email !== "" &&
    form.scope_ids.length > 0 &&
    !addMember.isPending;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Agregar member
      </p>
      <p className="text-xs text-default-500">
        El member debe ser un dev habilitado del MCP. Si no aparece en el
        listado, primero pre-aprobalo en la sección Devs.
      </p>
      <SelectAssignee
        value={form.dev_email}
        onChange={(email) => setField("dev_email", email)}
        isRequired
      />
      <Select
        size="sm"
        variant="bordered"
        label="Tipo de scope"
        description={
          SCOPE_TYPE_LABELS[form.scope_type as ScopeType]?.description
          ?? "Sobre qué tipo de recurso opera el miembro."
        }
        selectedKeys={new Set([form.scope_type])}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as string | undefined;
          if (k) {
            setField("scope_type", k);
            // global → fija ["*"]; otros se resetean.
            setField("scope_ids", k === "global" ? ["*"] : []);
          }
        }}
      >
        {VALID_SCOPE_TYPES.map((s) => (
          <SelectItem key={s} textValue={SCOPE_TYPE_LABELS[s].label}>
            <div className="flex flex-col">
              <span>{SCOPE_TYPE_LABELS[s].label}</span>
              <span className="text-xs text-default-400">{s}</span>
            </div>
          </SelectItem>
        ))}
      </Select>
      <ScopeIdPicker
        scopeType={form.scope_type}
        value={form.scope_ids}
        onChange={(ids) => setField("scope_ids", ids)}
      />
      <div className="flex items-center justify-between">
        <p className="text-xs text-default-500">
          {form.scope_ids.length > 1
            ? `Se crearán ${form.scope_ids.length} memberships (una por scope).`
            : form.scope_ids.length === 1
              ? "Se creará 1 membership."
              : ""}
        </p>
        <Button
          size="sm"
          color="primary"
          variant="flat"
          startContent={<UserPlus2 size={16} />}
          isDisabled={!canSubmit}
          isLoading={addMember.isPending}
          onPress={() => addMember.mutate(form)}
        >
          Agregar
        </Button>
      </div>
      {addMember.isError && <ApiErrorMessage error={addMember.error} />}
    </div>
  );
}
