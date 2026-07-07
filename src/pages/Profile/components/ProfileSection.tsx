import { Avatar } from "@heroui/avatar";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { CircleUser, Mail, ShieldCheck } from "lucide-react";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

export function ProfileSection() {
  const { me, isAdmin, workspace } = useWorkspace();

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <h2 className="text-base font-semibold text-foreground">
          Mis datos
        </h2>
        <p className="text-xs text-default-500">
          Info que el MCP conoce sobre tu cuenta. Se sincroniza desde el SSO.
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={me.name ?? "?"} size="lg" />
          <div className="flex flex-col gap-0.5">
            <p className="text-lg font-semibold text-foreground">
              {me.name ?? "Nombre no registrado"}
            </p>
            <p className="text-sm text-default-500">
              {me.email ?? "Email no registrado"}
            </p>
            {isAdmin && (
              <div className="mt-1">
                <Chip size="sm" color="warning" variant="flat">
                  admin
                </Chip>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InfoRow
            icon={<CircleUser size={16} />}
            label="Auth provider"
            value={me.auth_provider ?? "Proveedor no informado"}
          />
          <InfoRow
            icon={<Mail size={16} />}
            label="Estado de la cuenta"
            value={me.is_enabled ? "Habilitada" : "Deshabilitada"}
          />
          <InfoRow
            icon={<ShieldCheck size={16} />}
            label="Teams"
            value={
              workspace.teams.length > 0
                ? `${workspace.teams.length} membership${
                    workspace.teams.length === 1 ? "" : "s"
                  }`
                : "Sin memberships"
            }
          />
          <InfoRow
            icon={<CircleUser size={16} />}
            label="Assignments activos"
            value={`${workspace.assignments.plans_count} planes`}
          />
        </div>
      </CardBody>
    </Card>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-divider p-3">
      <span className="text-default-500 mt-0.5">{icon}</span>
      <div className="flex flex-col gap-0.5 min-w-0">
        <p className="text-xs text-default-500">{label}</p>
        <p className="text-sm text-foreground truncate">{value}</p>
      </div>
    </div>
  );
}
