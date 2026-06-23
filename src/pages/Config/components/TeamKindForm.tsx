import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCapabilities } from "../../../api/capabilities";
import { mcp } from "../../../api/managementClient";
import type { TeamKind } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { ChipsOverflow } from "../../../components/ChipsOverflow";

const SLUG_RE = /^[a-z][a-z0-9_-]*$/;

interface FormState {
  slug: string;
  name: string;
  description_md: string;
  capabilities: Set<string>;
}

function emptyForm(): FormState {
  return {
    slug: "", name: "", description_md: "", capabilities: new Set(),
  };
}

function fromTeamKind(k: TeamKind): FormState {
  return {
    slug: k.slug,
    name: k.name,
    description_md: k.description_md ?? "",
    capabilities: new Set(k.default_capabilities ?? []),
  };
}

export interface TeamKindFormProps {
  /** Si se pasa: modo edit (slug bloqueado). Si no: modo create. */
  initial?: TeamKind;
  onSuccess: () => void;
  onCancel: () => void;
}

export function TeamKindForm({
  initial, onSuccess, onCancel,
}: TeamKindFormProps) {
  const qc = useQueryClient();
  const isEdit = Boolean(initial);

  const [form, setForm] = useState<FormState>(
    initial ? fromTeamKind(initial) : emptyForm(),
  );
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const { data: capabilities } = useCapabilities();

  const create = useMutation({
    mutationFn: async (body: {
      slug: string; name: string;
      description_md: string | null;
      default_capabilities: string[];
    }) => (
      await mcp.post<TeamKind>("/api/management/team_kinds", body)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamKinds"] });
      onSuccess();
    },
  });

  const update = useMutation({
    mutationFn: async (args: {
      slug: string;
      body: {
        name?: string;
        description_md?: string | null;
        default_capabilities?: string[];
      };
    }) => (
      await mcp.patch<TeamKind>(
        `/api/management/team_kinds/${args.slug}`, args.body,
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamKinds"] });
      onSuccess();
    },
  });

  const slugValid = SLUG_RE.test(form.slug);
  const canSubmit =
    form.name.trim() !== "" &&
    (isEdit || slugValid) &&
    !create.isPending && !update.isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    const caps = Array.from(form.capabilities);
    const description = form.description_md.trim() === ""
      ? null : form.description_md;

    if (isEdit && initial) {
      update.mutate({
        slug: initial.slug,
        body: {
          name: form.name.trim(),
          description_md: description,
          default_capabilities: caps,
        },
      });
    } else {
      create.mutate({
        slug: form.slug.trim(),
        name: form.name.trim(),
        description_md: description,
        default_capabilities: caps,
      });
    }
  };

  const submitError =
    (create.isError ? create.error : undefined) ??
    (update.isError ? update.error : undefined);
  const submitting = create.isPending || update.isPending;

  return (
    <>
      <ModalHeader className="flex flex-col gap-1">
        <span>{isEdit ? "Editar team kind" : "Crear team kind"}</span>
        <span className="text-xs text-default-500 font-normal">
          {isEdit
            ? "El slug es inmutable. Cambiar las caps recalcula las effective caps de todos los devs con este kind."
            : "Slug es inmutable después de crear. Usá kebab-case ASCII."}
        </span>
      </ModalHeader>
      <ModalBody className="space-y-3">
        <Input
          size="sm"
          variant="bordered"
          label="Slug"
          value={form.slug}
          onValueChange={(v) => setField("slug", v.toLowerCase())}
          isDisabled={isEdit}
          isRequired={!isEdit}
          isInvalid={!isEdit && form.slug !== "" && !slugValid}
          errorMessage={!isEdit && form.slug !== "" && !slugValid
            ? "Solo [a-z0-9_-], empieza con letra." : undefined}
          description={isEdit
            ? "El slug es PK y no se puede cambiar."
            : "PK del team_kind. Usá algo descriptivo: ej. backend-platform."}
        />
        <Input
          size="sm"
          variant="bordered"
          label="Nombre"
          value={form.name}
          onValueChange={(v) => setField("name", v)}
          isRequired
          description="Display name que ve el admin en la lista de teams."
        />
        <Textarea
          size="sm"
          variant="bordered"
          label="Descripción (markdown)"
          minRows={2}
          value={form.description_md}
          onValueChange={(v) => setField("description_md", v)}
          description="Opcional. Aparece como ayuda contextual al crear teams."
        />
        <Select
          size="sm"
          variant="bordered"
          label="Default capabilities"
          description="Capabilities que heredarán los miembros de teams con este kind."
          selectionMode="multiple"
          selectedKeys={form.capabilities}
          onSelectionChange={(keys) => {
            const next = new Set<string>();
            for (const k of keys as Iterable<string>) next.add(k);
            setField("capabilities", next);
          }}
          renderValue={(items) => (
            <ChipsOverflow
              values={items.map((it) => String(it.key))}
              emptyLabel="Sin defaults"
            />
          )}
        >
          {(capabilities ?? []).filter(Boolean).map((c) => (
            <SelectItem key={c.slug} textValue={c.slug}>
              <div className="flex flex-col">
                <span className="text-sm">{c.slug}</span>
                <span className="text-xs text-default-500">
                  {c.description}
                </span>
              </div>
            </SelectItem>
          ))}
        </Select>
        {submitError && <ApiErrorMessage error={submitError} />}
      </ModalBody>
      <ModalFooter>
        <Button size="sm" variant="light" onPress={onCancel}>
          Cancelar
        </Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={submitting}
          onPress={handleSubmit}
        >
          {isEdit ? "Guardar cambios" : "Crear"}
        </Button>
      </ModalFooter>
    </>
  );
}
