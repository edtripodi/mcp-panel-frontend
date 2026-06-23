import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus2, X } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { ScopeType } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectScope } from "../../../components/SelectScope";

interface FormState {
  pickerEmail: string;
  /** Emails ya agregados al batch (orden de inserción). */
  emails: string[];
  scopeType: ScopeType | "";
  scopeId: string;
}

const EMPTY_FORM: FormState = {
  pickerEmail: "", emails: [], scopeType: "service", scopeId: "",
};

interface BulkResponse {
  added: number;
  skipped: number;
  skipped_reasons?: Record<string, string>;
  team_role_slug?: string;
  scope?: string;
}

const SKIP_REASON_LABELS: Record<string, string> = {
  dev_not_found: "Dev no encontrado",
  already_member: "Ya era miembro",
};

function skipReasonLabel(reason: string): string {
  return SKIP_REASON_LABELS[reason] ?? reason;
}

export interface TeamAddMemberFormProps {
  teamSlug: string;
}

/** Multi-dev × single-scope con POST /teams/{slug}/members/bulk.
 *
 *  El backend skipea silenciosamente devs inexistentes o ya miembros y
 *  devuelve `skipped_reasons` por email — los exponemos en UI para que
 *  el admin sepa qué pasó con cada uno. */
export function TeamAddMemberForm({ teamSlug }: TeamAddMemberFormProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const [lastResult, setLastResult] = useState<BulkResponse | null>(null);

  const bulkAdd = useMutation({
    mutationFn: async (body: {
      scope_type: string; scope_id: string; dev_emails: string[];
    }) => (
      await mcp.post<BulkResponse>(
        `/api/management/teams/${teamSlug}/members/bulk`, body,
      )
    ).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["getListarTeamMembers", teamSlug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      setLastResult(res);
      // Limpio sólo la lista de emails — el scope se queda por si querés
      // sumar otra tanda al mismo scope.
      setForm((p) => ({ ...p, emails: [], pickerEmail: "" }));
    },
  });

  const addEmailToBatch = (email: string) => {
    const e = email.trim().toLowerCase();
    if (!e || form.emails.includes(e)) {
      setField("pickerEmail", "");
      return;
    }
    setForm((p) => ({ ...p, pickerEmail: "", emails: [...p.emails, e] }));
  };

  const removeEmail = (email: string) => {
    setField("emails", form.emails.filter((e) => e !== email));
  };

  const canSubmit =
    form.emails.length > 0 &&
    form.scopeType !== "" &&
    (form.scopeType === "global" || form.scopeId !== "") &&
    !bulkAdd.isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    bulkAdd.mutate({
      scope_type: form.scopeType as string,
      scope_id: form.scopeType === "global" ? "*" : form.scopeId,
      dev_emails: form.emails,
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Agregar members (bulk)
      </p>
      <p className="text-xs text-default-500">
        Buscá cada dev, sumalo al batch y disparalo todo de una contra el
        mismo scope. Los devs que ya sean miembros o no existan se omiten
        sin error — vas a ver el detalle abajo.
      </p>

      <SelectAssignee
        value={form.pickerEmail}
        onChange={addEmailToBatch}
        label="Agregar dev al batch"
        placeholder="Buscá por nombre o email…"
      />

      {form.emails.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {form.emails.map((e) => (
            <Chip
              key={e}
              size="sm"
              variant="flat"
              onClose={() => removeEmail(e)}
              endContent={<X size={12} />}
            >
              {e}
            </Chip>
          ))}
        </div>
      )}

      <SelectScope
        scopeType={form.scopeType}
        scopeId={form.scopeId}
        onChange={({ scope_type, scope_id }) =>
          setForm((p) => ({ ...p, scopeType: scope_type, scopeId: scope_id }))}
        includeNone={false}
        isRequired
        label="Scope"
      />

      <div className="flex items-center justify-between">
        <p className="text-xs text-default-500">
          {form.emails.length > 0
            ? `${form.emails.length} dev${form.emails.length === 1 ? "" : "s"} en el batch.`
            : "Sumá al menos un dev al batch."}
        </p>
        <Button
          size="sm"
          color="primary"
          variant="flat"
          startContent={<UserPlus2 size={16} />}
          isDisabled={!canSubmit}
          isLoading={bulkAdd.isPending}
          onPress={handleSubmit}
        >
          Agregar batch
        </Button>
      </div>

      {bulkAdd.isError && <ApiErrorMessage error={bulkAdd.error} />}

      {lastResult && (
        <div className="border border-default-200 rounded-md p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" variant="flat" color="success">
              {lastResult.added} agregados
            </Chip>
            {lastResult.skipped > 0 && (
              <Chip size="sm" variant="flat" color="warning">
                {lastResult.skipped} skipeados
              </Chip>
            )}
          </div>
          {lastResult.skipped_reasons &&
            Object.keys(lastResult.skipped_reasons).length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-default-500">Detalle de skips:</p>
                <ul className="text-xs text-default-600 space-y-0.5">
                  {Object.entries(lastResult.skipped_reasons).map(
                    ([email, reason]) => (
                      <li key={email} className="flex flex-wrap items-center gap-1">
                        <code>{email}</code>
                        <span className="text-default-400">→</span>
                        <span>{skipReasonLabel(reason)}</span>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
