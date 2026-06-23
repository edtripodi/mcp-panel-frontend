import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../../api/managementClient";
import type { FixJobsListResponse, PlanFull } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { FixJobCard } from "../../../../components/FixJobCard";

export interface PlanFixJobsTabProps {
  plan: PlanFull;
}

export function PlanFixJobsTab({ plan }: PlanFixJobsTabProps) {
  // El endpoint filtra por service_slug pero no por plan_id; traemos las
  // corridas del service y matcheamos por plan_id client-side.
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarFixJobs", plan.scope_id, plan.id],
    queryFn: async () => (
      await mcp.get<FixJobsListResponse>("/api/management/fix_jobs", {
        params: { service_slug: plan.scope_id, limit: 50 },
      })
    ).data,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando corridas del bot…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const jobs = (data?.fix_jobs ?? []).filter(
    (j) => j && j.plan_id === plan.id,
  );

  if (jobs.length === 0) {
    return (
      <p className="text-default-500">
        Este bug aún no fue tomado por el bot de auto-fix. Puede que el
        service no tenga <code>auto_fix_enabled=true</code>, o que el bug
        haya sido claim-eado antes de que el bot lo viera.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-default-500">
        {jobs.length} corrida{jobs.length === 1 ? "" : "s"} del bot —
        ordenadas por más reciente primero.
      </p>
      <ul className="space-y-3">
        {jobs.map((j) => <FixJobCard key={j.id} job={j} />)}
      </ul>
    </div>
  );
}
