import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCapabilities } from "../../../api/capabilities";
import { mcp } from "../../../api/managementClient";
import { useTeamKinds } from "../../../api/teamKinds";
import type { Team, TeamKind } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { slugify } from "../utils/slugify";

interface FormState {
  kind: string;
  name: string;
  extra_capabilities: Set<string>;
}

const EMPTY_FORM: FormState = {
  kind: "", name: "", extra_capabilities: new Set(),
};

export interface TeamCreateFormProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export function TeamCreateForm({
  onSuccess, onCancel,
}: TeamCreateFormProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const { data: kinds } = useTeamKinds();
  const { data: capabilities } = useCapabilities();

  const selectedKind: TeamKind | undefined =
    (kinds ?? []).find((k) => k?.slug === form.kind);
  const inheritedCapsSet = new Set(selectedKind?.default_capabilities ?? []);
  const derivedSlug = slugify(form.name);

  const create = useMutation({
    mutationFn: async (body: {
      slug: string; kind: string; name: string;
      default_capabilities: string[] | null;
    }) => (await mcp.post<Team>("/api/management/teams", body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      qc.invalidateQueries({ queryKey: ["getListarTeamsPicker"] });
      setForm(EMPTY_FORM);
      onSuccess();
    },
  });

  const submit = () => {
    const extras = Array.from(form.extra_capabilities);
    create.mutate({
      slug: derivedSlug,
      kind: form.kind,
      name: form.name.trim(),
      default_capabilities: extras.length > 0 ? extras : null,
    });
  };

  const canSubmit =
    derivedSlug.length > 0 && form.kind !== "" && !create.isPending;

  return (
    <>
      <ModalHeader>Crear team</ModalHeader>
      <ModalBody className="space-y-3">
        <Input
          size="sm"
          variant="bordered"
          label="Nombre"
          description={
            derivedSlug
              ? `ID interno autoderivado: ${derivedSlug}`
              : "Display name del team. El ID interno se genera automáticamente."
          }
          value={form.name}
          onValueChange={(v) => setField("name", v)}
          isRequired
        />
        <Select
          size="sm"
          variant="bordered"
          label="Tipo"
          description="Determina las capabilities heredadas por cada miembro. Se administra en Configuración."
          selectedKeys={form.kind ? new Set([form.kind]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as string | undefined;
            if (k) setField("kind", k);
          }}
          isRequired
        >
          {(kinds ?? []).filter(Boolean).map((k) => (
            <SelectItem key={k.slug} textValue={k.name}>
              <div className="flex flex-col">
                <span>{k.name}</span>
                <span className="text-xs text-default-400">{k.slug}</span>
              </div>
            </SelectItem>
          ))}
        </Select>

        {selectedKind && (
          <div className="bg-default-50 rounded-md p-3 space-y-2">
            {selectedKind.description_md && (
              <p className="text-xs text-default-600">
                {selectedKind.description_md}
              </p>
            )}
            <div>
              <p className="text-xs text-default-500 mb-1">
                Capabilities heredadas del tipo (
                {selectedKind.default_capabilities.length})
              </p>
              {selectedKind.default_capabilities.length === 0 ? (
                <span className="text-xs text-default-400">
                  Ninguna — solo capabilities adicionales o grants directos.
                </span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {selectedKind.default_capabilities.map((c) => (
                    <Chip key={c} size="sm" variant="flat">{c}</Chip>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <Select
          size="sm"
          variant="bordered"
          label="Capabilities adicionales"
          description="Capabilities extra que tendrán los miembros de este team específico, además de las heredadas del tipo. Opcional."
          selectionMode="multiple"
          selectedKeys={form.extra_capabilities}
          onSelectionChange={(keys) => {
            const next = new Set<string>();
            for (const k of keys as Iterable<string>) {
              if (!inheritedCapsSet.has(k)) next.add(k);
            }
            setField("extra_capabilities", next);
          }}
          renderValue={(items) => (
            <div className="flex flex-wrap gap-1">
              {items.map((it) => (
                <Chip key={String(it.key)} size="sm" variant="flat">
                  {String(it.key)}
                </Chip>
              ))}
            </div>
          )}
        >
          {(capabilities ?? []).filter(Boolean).map((c) => {
            const inherited = inheritedCapsSet.has(c.slug);
            return (
              <SelectItem
                key={c.slug}
                textValue={c.slug}
                isReadOnly={inherited}
              >
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span>{c.slug}</span>
                    {inherited && (
                      <Chip size="sm" variant="flat" color="default">
                        ya heredada
                      </Chip>
                    )}
                  </div>
                  <span className="text-xs text-default-400">
                    {c.description}
                  </span>
                </div>
              </SelectItem>
            );
          })}
        </Select>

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
          onPress={submit}
        >
          Crear
        </Button>
      </ModalFooter>
    </>
  );
}
