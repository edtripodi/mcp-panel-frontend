import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import { scopeTypeLabel } from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type { Grant } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface GrantsCardProps {
  devEmail: string;
  /** Si true, querea sin filtros (solo grants del caller — no requiere
   *  manage_grants). Default false (filtra por dev_email — requiere cap). */
  selfMode?: boolean;
}

export function GrantsCard({ devEmail, selfMode = false }: GrantsCardProps) {
  const params = selfMode ? { include_expired: "true" } : {
    dev_email: devEmail,
    include_expired: "true",
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevGrants", devEmail, selfMode],
    queryFn: async () => (
      await mcp.get<Grant[]>("/api/management/grants", { params })
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const grants = (data ?? []).filter(Boolean);
  const now = Date.now();
  const isExpired = (g: Grant) =>
    g.expires_at != null && new Date(g.expires_at).getTime() < now;

  return (
    <Card shadow="sm">
      <CardHeader className="text-sm font-semibold text-foreground">
        Grants temporales
      </CardHeader>
      <CardBody>
        {isLoading ? (
          <Spinner size="sm" label="Cargando grants…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : grants.length === 0 ? (
          <p className="text-sm text-default-500">
            Sin grants directos. El acceso se rige solo por team memberships.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table
              aria-label="Grants"
              removeWrapper
              classNames={TABLE_CLASS_NAMES}
            >
              <TableHeader>
                <TableColumn>Capability</TableColumn>
                <TableColumn>Scope</TableColumn>
                <TableColumn>Expira</TableColumn>
                <TableColumn>Estado</TableColumn>
              </TableHeader>
              <TableBody>
                {grants.map((g) => {
                  const expired = isExpired(g);
                  return (
                    <TableRow key={g.id}>
                      <TableCell>
                        <code className="text-xs">{g.capability}</code>
                      </TableCell>
                      <TableCell>
                        <code className="text-xs">
                          {scopeTypeLabel(g.scope_type)}: {g.scope_id}
                        </code>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-default-600">
                          {g.expires_at ? formatDateTime(g.expires_at) : "Permanente"}
                        </span>
                      </TableCell>
                      <TableCell>
                        {expired ? (
                          <Chip size="sm" variant="flat" color="default">
                            expirado
                          </Chip>
                        ) : g.expires_at == null ? (
                          <Chip size="sm" variant="flat" color="warning">
                            permanente
                          </Chip>
                        ) : (
                          <Chip size="sm" variant="flat" color="success">
                            activo
                          </Chip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
