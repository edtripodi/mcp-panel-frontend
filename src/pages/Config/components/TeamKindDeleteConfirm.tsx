import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { TeamKind } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface TeamKindDeleteConfirmProps {
  teamKind: TeamKind;
  onSuccess: () => void;
  onCancel: () => void;
}

export function TeamKindDeleteConfirm({
  teamKind, onSuccess, onCancel,
}: TeamKindDeleteConfirmProps) {
  const qc = useQueryClient();

  const remove = useMutation({
    mutationFn: async () => (
      await mcp.delete(`/api/management/team_kinds/${teamKind.slug}`)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamKinds"] });
      onSuccess();
    },
  });

  return (
    <>
      <ModalHeader className="flex flex-col gap-1">
        <span>Borrar team kind</span>
        <span className="text-xs text-default-500 font-normal">
          Los devs de teams que tengan este kind van a quedar sin caps
          heredadas — solo verán las default_capabilities propias del team_role.
        </span>
      </ModalHeader>
      <ModalBody className="space-y-3">
        <div className="border border-default-200 rounded-md p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-xs">{teamKind.slug}</code>
            <span className="text-sm">{teamKind.name}</span>
          </div>
          {teamKind.default_capabilities.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {teamKind.default_capabilities.map((c) => (
                <Chip key={c} size="sm" variant="flat">{c}</Chip>
              ))}
            </div>
          )}
        </div>
        {remove.isError && <ApiErrorMessage error={remove.error} />}
      </ModalBody>
      <ModalFooter>
        <Button size="sm" variant="light" onPress={onCancel}>
          Cancelar
        </Button>
        <Button
          size="sm"
          color="danger"
          isLoading={remove.isPending}
          onPress={() => remove.mutate()}
        >
          Borrar
        </Button>
      </ModalFooter>
    </>
  );
}
