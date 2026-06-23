import { Button } from "@heroui/button";
import { Divider } from "@heroui/divider";
import {
  ModalBody, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { Membership, Team } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TeamAddMemberForm } from "./TeamAddMemberForm";
import { TeamDeleteSection } from "./TeamDeleteSection";
import { TeamDetailHeader } from "./TeamDetailHeader";
import { TeamEditSection } from "./TeamEditSection";
import { TeamMembersTable } from "./TeamMembersTable";

export interface TeamDetailProps {
  slug: string;
  onClose: () => void;
}

/** Contenido agnóstico del contenedor (regla 18): wrapper Modal solo
 *  monta esto. Las sub-secciones son auto-suficientes en sus fetch
 *  + mutations, así que el detail orquesta el layout pero no la data
 *  flow. */
export function TeamDetail({ slug, onClose }: TeamDetailProps) {
  const {
    data: team, isLoading: teamLoading, error: teamError,
  } = useQuery({
    queryKey: ["getTeam", slug],
    queryFn: async () => (
      await mcp.get<Team>(`/api/management/teams/${slug}`)
    ).data,
    enabled: slug !== "",
  });

  const { data: members } = useQuery({
    queryKey: ["getListarTeamMembers", slug],
    queryFn: async () => (
      await mcp.get<Membership[]>(
        `/api/management/teams/${slug}/members`,
      )
    ).data,
    enabled: slug !== "",
  });

  const memberCount = (members ?? []).filter(Boolean).length;

  return (
    <>
      <ModalHeader className="flex flex-col gap-1 flex-shrink-0">
        <TeamDetailHeader
          team={team}
          slug={slug}
          memberCount={memberCount}
        />
      </ModalHeader>
      <ModalBody className="space-y-4 overflow-y-auto">
        {teamLoading ? (
          <Spinner size="sm" label="Cargando team…" />
        ) : teamError ? (
          <ApiErrorMessage error={teamError} />
        ) : (
          <>
            {team && <TeamEditSection team={team} />}

            <Divider />

            <section>
              <p className="text-xs font-semibold text-default-500 uppercase mb-2">
                Members
              </p>
              <TeamMembersTable teamSlug={slug} />
            </section>

            <Divider />

            <TeamAddMemberForm teamSlug={slug} />

            <Divider />

            <TeamDeleteSection
              teamSlug={slug}
              memberCount={memberCount}
              onSuccess={onClose}
            />
          </>
        )}
      </ModalBody>
      <ModalFooter className="flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>
          Cerrar
        </Button>
      </ModalFooter>
    </>
  );
}
