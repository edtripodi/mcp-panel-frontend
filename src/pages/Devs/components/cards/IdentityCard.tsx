import { Avatar } from "@heroui/avatar";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import type { HostAccount, LocalDev } from "../../../../api/types";

export interface IdentityCardProps {
  dev: LocalDev;
}

export function IdentityCard({ dev }: IdentityCardProps) {
  const provider = dev.auth_provider === "sso" ? "SSO" : dev.auth_provider;
  const isServiceAccount =
    dev.auth_provider === "legacy" && dev.email?.endsWith?.("@service.local");

  return (
    <Card shadow="sm">
      <CardHeader className="text-sm font-semibold text-foreground">
        Identidad
      </CardHeader>
      <CardBody className="flex flex-row items-center gap-4">
        <Avatar name={dev.name} size="lg" />
        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-medium text-foreground">
              {dev.name}
            </span>
            {dev.is_admin && (
              <Chip size="sm" variant="flat" color="warning">admin</Chip>
            )}
            {!dev.is_enabled && (
              <Chip size="sm" variant="flat" color="danger">
                deshabilitado
              </Chip>
            )}
            {isServiceAccount && (
              <Chip size="sm" variant="bordered" color="default">
                service account
              </Chip>
            )}
          </div>
          <p className="text-sm text-default-600">{dev.email}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-default-500">
            <span>
              ID: <code className="text-default-700">{dev.id}</code>
            </span>
            <span>
              Provider: <Chip size="sm" variant="flat">{provider}</Chip>
            </span>
            <HostAccountChip ha={dev.host_account ?? null} />
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

function HostAccountChip({ ha }: { ha: HostAccount | null }) {
  if (!ha) {
    return (
      <span>
        Host: <Chip size="sm" variant="bordered" color="default">sin cuenta</Chip>
      </span>
    );
  }
  const colorMap: Record<HostAccount["applied_state"],
    "default" | "success" | "warning" | "danger"> = {
    absent: "warning",
    active: "success",
    active_nokey: "warning",
    blocked: "default",
    error: "danger",
  };
  return (
    <span>
      Host ({ha.host}):{" "}
      <Chip size="sm" variant="flat" color={colorMap[ha.applied_state]}>
        dev_{ha.dev_name} · {ha.applied_state}
      </Chip>
    </span>
  );
}
