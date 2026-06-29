import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import type {
  ActivityHeatmap,
  ActivityHeatmapDevBreakdown,
} from "../../../api/types";
import { ActivityHeatmapMatrix } from "./ActivityHeatmapMatrix";

const MAX_VISIBLE_DEVS = 10;

export interface ActivityHeatmapByDevListProps {
  data: ActivityHeatmap;
}

/** Top devs ordenados por `total` desc, cada uno con su propio mini-heatmap
 *  (modo compact de `ActivityHeatmapMatrix`). Solo se renderiza cuando el
 *  filtro NO fija un dev específico (el caller decide). */
export function ActivityHeatmapByDevList({
  data,
}: ActivityHeatmapByDevListProps) {
  const entries = (data.by_dev ?? []).filter(Boolean);
  if (entries.length === 0) return null;

  const sorted = [...entries].sort((a, b) => b.total - a.total);
  const visible = sorted.slice(0, MAX_VISIBLE_DEVS);
  const overflow = sorted.length - visible.length;

  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-2">
        <h3 className="text-base font-semibold text-foreground">
          Desglose por dev
        </h3>
        <span className="text-xs text-default-500">
          Top {visible.length} por cantidad de eventos
        </span>
      </div>

      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
        {visible.map((entry) => (
          <div
            key={entry.dev_id}
            className="col-span-4 md:col-span-4 xl:col-span-6"
          >
            <DevHeatmapCard entry={entry} parent={data} />
          </div>
        ))}
      </div>

      {overflow > 0 && (
        <p className="text-xs italic text-default-400">
          Mostrando {visible.length} de {sorted.length} devs — filtrá por
          dev o team para drill-down individual.
        </p>
      )}
    </div>
  );
}

function DevHeatmapCard({
  entry, parent,
}: {
  entry: ActivityHeatmapDevBreakdown;
  parent: ActivityHeatmap;
}) {
  const synthetic: ActivityHeatmap = {
    since: parent.since,
    until: parent.until,
    tz: parent.tz,
    sources: parent.sources,
    total_events: entry.total,
    cells: entry.cells ?? [],
    marginals: { by_dow: [], by_hour: [] },
    top_buckets: [],
    by_dev: [],
  };

  const displayName = entry.name?.trim() || "Dev sin nombre cargado";
  const displayEmail = entry.email?.trim() || "Email no disponible";

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-wrap items-baseline gap-2 pb-2">
        <span className="text-sm font-semibold text-foreground">
          {displayName}
        </span>
        <span className="text-xs text-default-500">{displayEmail}</span>
        <Chip size="sm" variant="flat" color="primary">
          {entry.total} {entry.total === 1 ? "evento" : "eventos"}
        </Chip>
      </CardHeader>
      <CardBody className="pt-0">
        <ActivityHeatmapMatrix data={synthetic} compact />
      </CardBody>
    </Card>
  );
}
