import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useCapabilities } from "../../../api/capabilities";
import { mcp } from "../../../api/managementClient";
import type { Team } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { ChipsOverflow } from "../../../components/ChipsOverflow";

export interface TeamEditSectionProps {
  team: Team;
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

/** Edita name + default_capabilities. El slug y el kind son inmutables —
 *  ver gotchas del endpoint PATCH /teams/{slug}. */
export function TeamEditSection({ team }: TeamEditSectionProps) {
  const qc = useQueryClient();
  const { data: capabilities } = useCapabilities();

  const initialCaps = new Set<string>(team.default_capabilities ?? []);
  const [name, setName] = useState(team.name ?? "");
  const [caps, setCaps] = useState<Set<string>>(initialCaps);

  // Reset cuando cambia el team (cambio de detail).
  useEffect(() => {
    setName(team.name ?? "");
    setCaps(new Set<string>(team.default_capabilities ?? []));
  }, [team.slug, team.name, team.default_capabilities]);

  const nameDirty = name.trim() !== (team.name ?? "");
  const capsDirty = !setsEqual(caps, new Set(team.default_capabilities ?? []));
  const dirty = nameDirty || capsDirty;

  const patch = useMutation({
    mutationFn: async (body: {
      name?: string; default_capabilities?: string[];
    }) => (
      await mcp.patch<Team>(`/api/management/teams/${team.slug}`, body)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getTeam", team.slug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      qc.invalidateQueries({ queryKey: ["getListarTeamsPicker"] });
    },
  });

  const handleSubmit = () => {
    const body: { name?: string; default_capabilities?: string[] } = {};
    if (nameDirty) body.name = name.trim();
    if (capsDirty) body.default_capabilities = Array.from(caps);
    patch.mutate(body);
  };

  const handleReset = () => {
    setName(team.name ?? "");
    setCaps(new Set<string>(team.default_capabilities ?? []));
  };

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Editar team
      </p>
      <p className="text-xs text-default-500">
        El slug (<code>{team.slug}</code>) y el tipo (<code>{team.kind}</code>)
        son inmutables. Para cambiarlos hay que borrar y recrear el team.
      </p>
      <Input
        size="sm"
        variant="bordered"
        label="Nombre"
        value={name}
        onValueChange={setName}
        description="Display name del team."
      />
      <Select
        size="sm"
        variant="bordered"
        label="Default capabilities"
        description="Override del mapping kind→caps. Vacío = solo las heredadas del tipo."
        selectionMode="multiple"
        selectedKeys={caps}
        onSelectionChange={(keys) => {
          const next = new Set<string>();
          for (const k of keys as Iterable<string>) next.add(k);
          setCaps(next);
        }}
        renderValue={(items) => (
          <ChipsOverflow
            values={items.map((it) => String(it.key))}
            emptyLabel="Sin overrides"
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
      <div className="flex items-center justify-end gap-2">
        {dirty && (
          <Button size="sm" variant="light" onPress={handleReset}>
            Descartar
          </Button>
        )}
        <Button
          size="sm"
          color="primary"
          variant="flat"
          isDisabled={!dirty || name.trim() === ""}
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
