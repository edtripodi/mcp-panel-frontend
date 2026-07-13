import { Button } from "@heroui/button";
import { Switch } from "@heroui/switch";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export interface TeamDeleteSectionProps {
  teamSlug: string;
  memberCount: number;
  onSuccess: () => void;
}

export function TeamDeleteSection({
  teamSlug, memberCount, onSuccess,
}: TeamDeleteSectionProps) {
  const qc = useQueryClient();
  const [forceDelete, setForceDelete] = useState(false);

  const deleteTeam = useMutation({
    mutationFn: async () => (
      await mcp.delete(`/api/management/teams/${teamSlug}`, {
        params: forceDelete ? { force: "true" } : undefined,
      })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      qc.invalidateQueries({ queryKey: ["getListarTeamsPicker"] });
      onSuccess();
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <AppTooltip
          variant="action"
          title={memberCount > 0
            ? `force=true es obligatorio porque hay ${memberCount} member(s). Sin force, el server rechaza la deleción.`
            : "force no es necesario si el team no tiene members."}
        >
          <div>
            <Switch
              size="sm"
              isSelected={forceDelete}
              onValueChange={setForceDelete}
            >
              <span className="text-xs">force=true</span>
            </Switch>
          </div>
        </AppTooltip>
        <Button
          size="sm"
          color="danger"
          variant="flat"
          startContent={<Trash2 size={16} />}
          isLoading={deleteTeam.isPending}
          onPress={() => deleteTeam.mutate()}
        >
          Eliminar team
        </Button>
      </div>
      {deleteTeam.isError && <ApiErrorMessage error={deleteTeam.error} />}
    </div>
  );
}
