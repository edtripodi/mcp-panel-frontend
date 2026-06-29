import type {
  ActivityHeatmap,
  ActivityHeatmapCell,
  ActivityHeatmapDevBreakdown,
} from "../../../api/types";

/** Mock determinístico del response del Activity Heatmap. Se usa en F3-F4
 *  para que la viz se pueda iterar sin BE. **Borrar este archivo en F5**
 *  cuando el endpoint exista en sandbox/dev. */
export function buildHeatmapMock(): ActivityHeatmap {
  const cells: ActivityHeatmapCell[] = [];
  for (let dow = 0; dow < 7; dow++) {
    for (let hour = 0; hour < 24; hour++) {
      const count = scoreFor(dow, hour);
      if (count > 0) cells.push({ dow, hour, count });
    }
  }

  const by_dow: { dow: number; count: number }[] = [];
  for (let dow = 0; dow < 7; dow++) {
    by_dow.push({
      dow,
      count: cells
        .filter((c) => c.dow === dow)
        .reduce((s, c) => s + c.count, 0),
    });
  }

  const by_hour: { hour: number; count: number }[] = [];
  for (let hour = 0; hour < 24; hour++) {
    by_hour.push({
      hour,
      count: cells
        .filter((c) => c.hour === hour)
        .reduce((s, c) => s + c.count, 0),
    });
  }

  const top_buckets = [...cells]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const total_events = cells.reduce((s, c) => s + c.count, 0);

  const by_dev: ActivityHeatmapDevBreakdown[] = [
    mockDev(1, "damian@rtogp.com", "E. Damián Tripodi", 1.0, cells),
    mockDev(2, "giuliano@rtogp.com", "Giuliano", 0.7, cells),
    mockDev(3, "lautaro@rtogp.com", "Lautaro", 0.45, cells),
  ];

  return {
    since: "2026-05-30",
    until: "2026-06-29",
    tz: "America/Argentina/Buenos_Aires",
    sources: ["progress_entry", "plan_event"],
    total_events,
    cells,
    marginals: { by_dow, by_hour },
    top_buckets,
    by_dev,
  };
}

/** Distribución sintética: working hours (Lun-Vie, 9-17) altas; tarde/noche
 *  decreciente; weekends bajos. Determinístico — sin Math.random. */
function scoreFor(dow: number, hour: number): number {
  const weekend = dow >= 5;
  const weekendMul = weekend ? 0.2 : 1.0;

  let base = 0;
  if (hour >= 9 && hour <= 17) base = 30;
  else if (hour >= 18 && hour <= 21) base = 12;
  else if (hour >= 7 && hour <= 8) base = 8;
  else if (hour >= 22 && hour <= 23) base = 4;
  else base = 0;

  const dowWobble = [1.1, 1.2, 1.0, 0.9, 0.7, 0.3, 0.15][dow] ?? 1;
  return Math.round(base * dowWobble * weekendMul);
}

function mockDev(
  id: number, email: string, name: string,
  intensity: number, baseCells: ActivityHeatmapCell[],
): ActivityHeatmapDevBreakdown {
  const cells = baseCells.map((c) => ({
    dow: c.dow,
    hour: c.hour,
    count: Math.max(0, Math.round(c.count * intensity / 3)),
  })).filter((c) => c.count > 0);
  const total = cells.reduce((s, c) => s + c.count, 0);
  return { dev_id: id, email, name, total, cells };
}
