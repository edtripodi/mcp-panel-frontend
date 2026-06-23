import { Chip } from "@heroui/chip";
import {
  scopeTypeLabel, sprintStatusColor, sprintStatusLabel,
} from "../../../api/labels";
import type { SprintLite } from "../../../api/types";

export interface SprintDetailHeaderProps {
  sprint: SprintLite | undefined;
  sprintId: number;
}

export function SprintDetailHeader({
  sprint, sprintId,
}: SprintDetailHeaderProps) {
  return (
    <div className="flex flex-col gap-1">
      <span>{sprint?.title ?? "Sprint sin título"}</span>
      <div className="flex flex-wrap items-center gap-2">
        {sprint && (
          <Chip
            size="sm"
            variant="flat"
            color={sprintStatusColor(sprint.status)}
          >
            {sprintStatusLabel(sprint.status)}
          </Chip>
        )}
        <code className="text-xs text-default-500">
          #{sprintId}{sprint?.slug ? ` · ${sprint.slug}` : ""}
        </code>
        {sprint && (
          <code className="text-xs text-default-500">
            {scopeTypeLabel(sprint.scope_type)}: {sprint.scope_id}
          </code>
        )}
        {sprint && (
          <code className="text-xs text-default-500">
            owner: {sprint.owner_team_role_slug}
          </code>
        )}
      </div>
    </div>
  );
}
