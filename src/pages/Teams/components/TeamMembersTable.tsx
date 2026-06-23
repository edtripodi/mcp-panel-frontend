import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserMinus } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type { Membership } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface TeamMembersTableProps {
  teamSlug: string;
}

export function TeamMembersTable({ teamSlug }: TeamMembersTableProps) {
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarTeamMembers", teamSlug],
    queryFn: async () => (
      await mcp.get<Membership[]>(
        `/api/management/teams/${teamSlug}/members`,
      )
    ).data,
    enabled: teamSlug !== "",
  });

  const removeMember = useMutation({
    mutationFn: async (m: Membership) => (
      await mcp.delete(
        `/api/management/teams/${teamSlug}/members/${m.dev.id}`,
        { params: { scope_type: m.scope_type, scope_id: m.scope_id } },
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamMembers", teamSlug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
    },
  });

  if (isLoading) return <Spinner size="sm" label="Cargando members…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const memberRows: Membership[] = (data ?? []).filter(Boolean);
  if (memberRows.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay members en este team todavía.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Table
        aria-label="Members del team"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
      >
        <TableHeader>
          <TableColumn>Dev</TableColumn>
          <TableColumn>Scope</TableColumn>
          <TableColumn aria-label="Acción">{""}</TableColumn>
        </TableHeader>
        <TableBody>
          {memberRows.map((m) => (
            <TableRow key={m.id}>
              <TableCell>
                <div>
                  <p className="text-sm font-medium">
                    {m.dev?.name ?? "Dev sin nombre"}
                  </p>
                  <p className="text-xs text-default-500">
                    {m.dev?.email ?? "Email no registrado"}
                  </p>
                </div>
              </TableCell>
              <TableCell>
                <code className="text-xs">
                  {m.scope_type}:{m.scope_id}
                </code>
              </TableCell>
              <TableCell>
                <Tooltip
                  content="Quitar del team en este scope"
                  placement="left"
                >
                  <Button
                    isIconOnly
                    size="sm"
                    radius="full"
                    variant="flat"
                    color="danger"
                    isLoading={
                      removeMember.isPending &&
                      removeMember.variables?.id === m.id
                    }
                    aria-label="Quitar member"
                    onPress={() => removeMember.mutate(m)}
                  >
                    <UserMinus size={16} />
                  </Button>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {removeMember.isError && (
        <ApiErrorMessage error={removeMember.error} />
      )}
    </div>
  );
}
