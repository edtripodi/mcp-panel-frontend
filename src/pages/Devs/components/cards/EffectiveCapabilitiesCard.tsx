import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useCapabilities } from "../../../../api/capabilities";
import { scopeTypeLabel } from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type { DevCapability } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";

export interface EffectiveCapabilitiesCardProps {
  devId: number;
}

type Bucket = { scope_type: string; scope_id: string; caps: DevCapability[] };

function bucketByScope(caps: DevCapability[]): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const c of caps) {
    if (!c) continue;
    const key = `${c.scope_type}:${c.scope_id}`;
    let b = map.get(key);
    if (!b) {
      b = { scope_type: c.scope_type, scope_id: c.scope_id, caps: [] };
      map.set(key, b);
    }
    b.caps.push(c);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.scope_type === "global" && b.scope_type !== "global") return -1;
    if (b.scope_type === "global" && a.scope_type !== "global") return 1;
    if (a.scope_type !== b.scope_type) return a.scope_type.localeCompare(b.scope_type);
    return a.scope_id.localeCompare(b.scope_id);
  });
}

export function EffectiveCapabilitiesCard({
  devId,
}: EffectiveCapabilitiesCardProps) {
  const { data: catalog } = useCapabilities();

  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevCapabilities", devId],
    queryFn: async () => {
      const raw = (await mcp.get<
        DevCapability[] | { capabilities: DevCapability[] }
      >(`/api/management/devs/${devId}/capabilities`)).data;
      return Array.isArray(raw) ? raw : raw.capabilities ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const buckets = useMemo(() => bucketByScope(data ?? []), [data]);

  return (
    <Card shadow="sm">
      <CardHeader className="text-sm font-semibold text-foreground">
        Capabilities efectivas por scope
      </CardHeader>
      <CardBody className="space-y-3">
        {isLoading ? (
          <Spinner size="sm" label="Cargando capabilities…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : buckets.length === 0 ? (
          <p className="text-sm text-default-500">
            Sin capabilities resueltas. Probablemente no esté en ningún team.
          </p>
        ) : (
          buckets.map((b) => (
            <div
              key={`${b.scope_type}:${b.scope_id}`}
              className="border border-default-200 rounded-md p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Chip
                  size="sm"
                  variant="flat"
                  color={b.scope_type === "global" ? "warning" : "default"}
                >
                  {scopeTypeLabel(b.scope_type)}
                </Chip>
                <code className="text-xs text-default-600">{b.scope_id}</code>
                <span className="text-xs text-default-400">
                  {b.caps.length} capabilit{b.caps.length === 1 ? "y" : "ies"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {b.caps.map((c, idx) => {
                  const info = (catalog ?? []).find(
                    (x) => x?.slug === c.capability,
                  );
                  const tooltipText =
                    (info?.description ?? "Sin descripción en catálogo.") +
                    (c.source ? `\nOrigen: ${c.source}` : "");
                  return (
                    <AppTooltip
                      key={`${c.capability}-${idx}`}
                      variant="action"
                      title={tooltipText}
                      placement="top"
                    >
                      <Chip
                        size="sm"
                        variant="flat"
                        color={c.source === "grant" ? "secondary" : "default"}
                      >
                        {c.capability}
                      </Chip>
                    </AppTooltip>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </CardBody>
    </Card>
  );
}
