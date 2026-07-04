import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../../api/managementClient";
import type { PlanCommitsResponse } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { formatDateTime } from "../../utils/formatDateTime";

export interface PlanCommitsTabProps {
  planId: number;
}

export function PlanCommitsTab({ planId }: PlanCommitsTabProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarPlanCommits", planId],
    queryFn: async () => (
      await mcp.get<PlanCommitsResponse>(
        `/api/management/plans/${planId}/commits`,
      )
    ).data,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando commits…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (!data) {
    return (
      <p className="text-default-500">
        Aún no hay commits atribuidos a este plan.
      </p>
    );
  }

  const byDev = (data.by_dev ?? []).filter(Boolean);
  if (data.totals.unique_commits === 0 || byDev.length === 0) {
    return (
      <p className="text-default-500">
        Aún no hay commits atribuidos a este plan.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <CopyButton
          text={buildCommitsText(data, byDev)}
          label="Copiar commits"
          tooltip="Copiar el desglose de commits del plan"
        />
      </div>
      {/* Totales */}
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
        <Metric
          label="Commits únicos"
          value={String(data.totals.unique_commits)}
        />
        <Metric
          label="Progress entries con SHA"
          value={String(data.totals.progress_entries_with_sha)}
        />
        <Metric
          label="Devs"
          value={String(data.totals.devs)}
        />
      </div>

      <Divider />

      {/* Por dev */}
      {byDev.map((d) => (
        <div key={d.dev_id} className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-medium text-foreground">
              {d.name ?? d.email}
            </span>
            <span className="text-xs text-default-500">{d.email}</span>
            <Chip size="sm" variant="flat" color="primary">
              {d.commits_count} commit{d.commits_count === 1 ? "" : "s"}
            </Chip>
          </div>
          <ul className="space-y-1">
            {(d.commits ?? []).filter(Boolean).map((c) => (
              <li
                key={c.sha}
                className="flex flex-wrap items-center gap-2 text-xs text-default-700 border-b border-default-100 py-1 last:border-b-0"
              >
                <code className="text-default-600">{c.sha.slice(0, 7)}</code>
                {c.branch && (
                  <Chip size="sm" variant="bordered" color="default">
                    {c.branch}
                  </Chip>
                )}
                <span className="text-default-500">
                  {c.progress_entries} progress
                  {c.progress_entries === 1 ? "" : "s"}
                </span>
                <span className="text-default-400 ml-auto">
                  visto {formatDateTime(c.last_seen_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <p className="text-xs text-default-400 italic">
        Fuente: {data.source}. Atribución derivada de
        <code> ProgressEntry.git_head_sha</code>.
      </p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="col-span-4 md:col-span-4 xl:col-span-4 bg-default-50 rounded-md p-3">
      <p className="text-xs text-default-500 mb-1">{label}</p>
      <p className="text-xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

function buildCommitsText(
  data: PlanCommitsResponse,
  byDev: PlanCommitsResponse["by_dev"],
): string {
  const lines: string[] = [];
  lines.push(`Commits únicos: ${data.totals.unique_commits}`);
  lines.push(`Progress entries con SHA: ${data.totals.progress_entries_with_sha}`);
  lines.push(`Devs: ${data.totals.devs}`);
  for (const d of byDev) {
    lines.push("");
    const displayName = d.name ?? d.email;
    const plural = d.commits_count === 1 ? "" : "s";
    lines.push(`## ${displayName} (${d.email}) — ${d.commits_count} commit${plural}`);
    for (const c of (d.commits ?? []).filter(Boolean)) {
      const parts = [c.sha.slice(0, 7)];
      if (c.branch) parts.push(`[${c.branch}]`);
      const pplural = c.progress_entries === 1 ? "" : "s";
      parts.push(`${c.progress_entries} progress${pplural}`);
      parts.push(`visto ${formatDateTime(c.last_seen_at)}`);
      lines.push(`- ${parts.join(" — ")}`);
    }
  }
  lines.push("");
  lines.push(`Fuente: ${data.source}`);
  return lines.join("\n");
}
