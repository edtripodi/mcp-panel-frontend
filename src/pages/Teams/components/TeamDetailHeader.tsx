import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { teamKindLabel, useTeamKinds } from "../../../api/teamKinds";
import type { Team } from "../../../api/types";

export interface TeamDetailHeaderProps {
  team: Team | undefined;
  slug: string;
  memberCount: number;
}

export function TeamDetailHeader({
  team, slug, memberCount,
}: TeamDetailHeaderProps) {
  const { data: kinds } = useTeamKinds();

  return (
    <div className="flex flex-col gap-1">
      <span>{team?.name ?? "Team sin nombre"}</span>
      <div className="flex items-center gap-2">
        <Tooltip
          content={`slug: ${team?.kind ?? "tipo no resuelto"}`}
          placement="top"
        >
          <Chip size="sm" variant="flat">
            {teamKindLabel(kinds, team?.kind ?? "")}
          </Chip>
        </Tooltip>
        <code className="text-xs text-default-500">{slug}</code>
        <Chip size="sm" color="primary" variant="flat">
          {memberCount} member{memberCount === 1 ? "" : "s"}
        </Chip>
      </div>
    </div>
  );
}
