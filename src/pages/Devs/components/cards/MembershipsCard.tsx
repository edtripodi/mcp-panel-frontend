import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import { scopeTypeLabel } from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type { Membership } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface MembershipsCardProps {
  devId: number;
}

export function MembershipsCard({ devId }: MembershipsCardProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevMemberships", devId],
    queryFn: async () => (
      await mcp.get<Membership[]>(
        `/api/management/devs/${devId}/memberships`,
      )
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const memberships = (data ?? []).filter(Boolean);

  return (
    <Card shadow="sm">
      <CardHeader className="text-sm font-semibold text-foreground">
        Memberships
      </CardHeader>
      <CardBody>
        {isLoading ? (
          <Spinner size="sm" label="Cargando memberships…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : memberships.length === 0 ? (
          <p className="text-sm text-default-500">
            El dev no es miembro de ningún team.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table
              aria-label="Memberships"
              removeWrapper
              classNames={TABLE_CLASS_NAMES}
            >
              <TableHeader>
                <TableColumn>Team</TableColumn>
                <TableColumn>Tipo</TableColumn>
                <TableColumn>Scope</TableColumn>
                <TableColumn>Desde</TableColumn>
              </TableHeader>
              <TableBody>
                {memberships.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm">{m.team_role.name}</span>
                        <code className="text-xs text-default-500">
                          {m.team_role.slug}
                        </code>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Chip size="sm" variant="flat" color="default">
                        {m.team_role.kind}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <code className="text-xs">
                        {scopeTypeLabel(m.scope_type)}: {m.scope_id}
                      </code>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-default-600">
                        {formatDateTime(m.created_at)}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
