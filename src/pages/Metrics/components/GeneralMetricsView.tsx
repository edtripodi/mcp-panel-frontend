import { Card, CardBody, CardHeader } from "@heroui/card";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { LlmUsageGlobal, SprintLite } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { WorkloadCard } from "../../Devs/components/cards/WorkloadCard";
import { formatUsd } from "../../../lib/formatDuration";
import { chartColors, spendPctColor } from "../../../lib/chartColors";
import { MiniDonut } from "./charts/MiniDonut";
import { ProgressBar } from "./charts/ProgressBar";
import { ProgressRing } from "./charts/ProgressRing";
import { StatCard } from "../../../components/StatCard";

/** Vista landing del panel Metrics. Layout apuntado a caber sin scroll
 *  vertical en desktop (xl): 2 columnas — izq "Mi workspace" + "Sprints
 *  activos" (top 3, cada row 1 línea); der "Workload" + "Gasto LLM
 *  global". En mobile/md apila. Cards internos con `StatCard size="compact"`. */
export function GeneralMetricsView() {
  const { me, workspace: ws, has } = useWorkspace();

  const canSeeGlobalLlm = has("manage_devs") || has("manage_teams");
  const { data: llm } = useQuery({
    queryKey: ["getLlmUsageGlobal"],
    queryFn: async () => (
      await mcp.get<LlmUsageGlobal>("/api/management/llm/usage")
    ).data,
    enabled: canSeeGlobalLlm,
  });

  const teamsCount = (ws.teams ?? []).length;
  const activeSprints = (ws.active_sprints ?? []).filter(Boolean);
  const servicesCount = (ws.services ?? []).length;
  const capsBuckets = Object.keys(ws.effective_capabilities ?? {}).length;
  const llmRows = (llm?.by_dev ?? []).filter(Boolean);

  const soonestSprint = pickSoonestByEnd(activeSprints);
  const soonestProgress = soonestSprint
    ? sprintProgress(soonestSprint, Date.now())
    : null;

  const capsSum = llmRows.reduce(
    (acc, r) => acc + (r?.max_budget ?? 0),
    0,
  );
  const spendTotal = llm?.total_spend ?? 0;
  const spendPct = capsSum > 0 ? (spendTotal / capsSum) * 100 : null;
  const withKey = llmRows.filter((r) => r.has_key).length;
  const withoutKey = llmRows.length - withKey;

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-3 md:gap-4 xl:gap-4 items-stretch auto-rows-fr">
      <Card shadow="sm" className="col-span-4 md:col-span-4 xl:col-span-6 h-full">
        <CardHeader className="text-sm font-semibold text-foreground py-2">
          Mi workspace
        </CardHeader>
        <CardBody className="pt-0">
            <div className="grid grid-cols-2 gap-2">
              <StatCard
                size="compact"
                label="Assignments"
                value={ws.assignments?.plans_count ?? 0}
                description="Plans abiertos asignados a mí."
              />
              <StatCard
                size="compact"
                label="Sprints activos"
                value={activeSprints.length}
                description={
                  soonestSprint
                    ? `Próximo: ${soonestSprint.slug}`
                    : "En curso."
                }
                chart={
                  soonestSprint && soonestProgress != null ? (
                    <ProgressRing
                      size={32}
                      strokeWidth={3}
                      progress={soonestProgress}
                      color={
                        soonestProgress > 0.95 ? chartColors.danger
                        : soonestProgress > 0.8 ? chartColors.warning
                        : chartColors.primary
                      }
                      centerText={`${Math.round(soonestProgress * 100)}%`}
                      ariaLabel="Progreso del sprint próximo a cerrar"
                    />
                  ) : undefined
                }
              />
              <StatCard
                size="compact"
                label="Teams"
                value={teamsCount}
                description="Memberships."
              />
              <StatCard
                size="compact"
                label="Services"
                value={servicesCount}
                description="Backends legibles."
              />
              <div className="col-span-2">
                <StatCard
                  size="compact"
                  label="Scopes con capabilities"
                  value={capsBuckets}
                  description="Cantidad de (scope_type, scope_id) resueltos."
                />
              </div>
            </div>
          </CardBody>
        </Card>

      <WorkloadCard
        devId={me.id}
        className="col-span-4 md:col-span-4 xl:col-span-6 h-full"
      />

      {activeSprints.length > 0 && (
        <Card
          shadow="sm"
          className="col-span-4 md:col-span-4 xl:col-span-6 h-full"
        >
          <CardHeader className="text-sm font-semibold text-foreground py-2">
            Mis sprints activos
            {activeSprints.length > 3 && (
              <span className="ml-2 text-xs font-normal text-default-400">
                (top 3 de {activeSprints.length})
              </span>
            )}
          </CardHeader>
          <CardBody className="pt-0 space-y-2">
            {activeSprints.slice(0, 3).map((s) => {
              const pct = sprintProgress(s, Date.now());
              const daysLeft = daysUntil(s.ends_at, Date.now());
              const color =
                pct != null && pct > 0.95 ? chartColors.danger
                : pct != null && pct > 0.8 ? chartColors.warning
                : chartColors.primary;
              return (
                <div key={s.id} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-foreground truncate">
                      {s.title ?? s.slug}
                    </span>
                    <span className="text-[10px] text-default-500 shrink-0 tabular-nums">
                      {daysLeft != null
                        ? daysLeft > 0
                          ? `${daysLeft}d`
                          : "hoy"
                        : ""}
                    </span>
                  </div>
                  {pct != null && (
                    <ProgressBar
                      value={Math.round(pct * 100)}
                      max={100}
                      color={color}
                      hint={`${Math.round(pct * 100)}%`}
                      showRatio={false}
                      ariaLabel={`Progreso del sprint ${s.slug}`}
                    />
                  )}
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}

      {canSeeGlobalLlm && (
        <Card
          shadow="sm"
          className="col-span-4 md:col-span-4 xl:col-span-6 h-full"
        >
          <CardHeader className="text-sm font-semibold text-foreground py-2">
            Gasto LLM global
          </CardHeader>
          <CardBody className="pt-0">
              {!llm ? (
                <Spinner size="sm" label="Cargando uso LLM…" />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <StatCard
                    size="compact"
                    label="Gasto total"
                    value={formatUsd(spendTotal)}
                    description={
                      capsSum > 0
                        ? `De ${formatUsd(capsSum)}.`
                        : "Suma spend (LiteLLM)."
                    }
                    chart={
                      capsSum > 0 ? (
                        <ProgressBar
                          value={spendTotal}
                          max={capsSum}
                          color={spendPctColor(spendPct)}
                          hint={
                            spendPct != null
                              ? `${spendPct.toFixed(0)}%`
                              : undefined
                          }
                          ariaLabel="Gasto vs suma de caps"
                        />
                      ) : undefined
                    }
                  />
                  <StatCard
                    size="compact"
                    label="Devs con key"
                    value={withKey}
                    description={`De ${llmRows.length}.`}
                    chart={
                      llmRows.length > 0 ? (
                        <div className="flex items-center gap-2">
                          <MiniDonut
                            size={40}
                            slices={[
                              {
                                key: "con",
                                label: "Con key",
                                value: withKey,
                                color: chartColors.primary,
                              },
                              {
                                key: "sin",
                                label: "Sin key",
                                value: withoutKey,
                                color: chartColors.subtle,
                              },
                            ]}
                            ariaLabel="Proporción con virtual-key"
                          />
                          <div className="text-[10px] text-default-500 space-y-0.5">
                            <div className="flex items-center gap-1">
                              <span
                                className="inline-block w-1.5 h-1.5 rounded-full"
                                style={{
                                  backgroundColor: chartColors.primary,
                                }}
                              />
                              <span>{withKey} con</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span
                                className="inline-block w-1.5 h-1.5 rounded-full"
                                style={{
                                  backgroundColor: chartColors.subtle,
                                }}
                              />
                              <span>{withoutKey} sin</span>
                            </div>
                          </div>
                        </div>
                      ) : undefined
                    }
                  />
                </div>
              )}
              <p className="text-[10px] text-default-400 italic mt-1">
                Drill-down en la tab "LLM usage".
              </p>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

function pickSoonestByEnd(sprints: SprintLite[]): SprintLite | null {
  let best: SprintLite | null = null;
  for (const s of sprints) {
    if (!s) continue;
    if (!best || s.ends_at < best.ends_at) best = s;
  }
  return best;
}

function sprintProgress(s: SprintLite, now: number): number | null {
  const start = Date.parse(s.starts_at);
  const end = Date.parse(s.ends_at);
  if (!isFinite(start) || !isFinite(end) || end <= start) return null;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

function daysUntil(iso: string, now: number): number | null {
  const t = Date.parse(iso);
  if (!isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - now) / (1000 * 60 * 60 * 24)));
}
