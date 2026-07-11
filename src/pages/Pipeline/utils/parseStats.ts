import type { FeatureVerdictStatsSample } from "../../../api/types";

// Los `docker stats` que emite el validator vienen como strings con unidad
// ("146.4MiB", "0.05%", "1.5kB / 838B"). Para graficar necesitamos números
// normalizados. Este módulo no formatea de vuelta — para eso hay helpers de
// display separados.

const UNIT_MULT: Record<string, number> = {
  b: 1,
  kb: 1_000, kib: 1_024,
  mb: 1_000_000, mib: 1_048_576,
  gb: 1_000_000_000, gib: 1_073_741_824,
};

/** Parsea "146.4MiB", "1.5kB", "0B" a bytes. Devuelve `NaN` si no matchea. */
export function parseBytes(raw: string | null | undefined): number {
  if (!raw) return NaN;
  const m = raw.trim().match(/^([\d.]+)\s*([a-zA-Z]+)$/);
  if (!m) return NaN;
  const [, num, unit] = m;
  const mult = UNIT_MULT[unit.toLowerCase()];
  if (mult == null) return NaN;
  return Number(num) * mult;
}

/** Parsea "0.05%" → 0.05. Devuelve `NaN` si no matchea. */
export function parsePercent(raw: string | null | undefined): number {
  if (!raw) return NaN;
  const m = raw.trim().match(/^([\d.]+)\s*%$/);
  return m ? Number(m[1]) : NaN;
}

/** Parsea "1.5kB / 838B" a `{in, out}` bytes. Convención del daemon docker:
 *  primera magnitud = ingreso, segunda = egreso. */
export function parseIOPair(raw: string | null | undefined): { in: number; out: number } {
  const empty = { in: NaN, out: NaN };
  if (!raw) return empty;
  const [a, b] = raw.split("/").map((s) => s.trim());
  return { in: parseBytes(a), out: parseBytes(b) };
}

/** Métricas normalizadas de UNA muestra. Cada campo puede ser NaN si el
 *  string original no matcheó (el chart filtra NaN antes de dibujar). */
export interface NormalizedSample {
  t: number;
  container: string;
  memBytes: number;
  cpuPct: number;
  netInBytes: number;
  netOutBytes: number;
  blockReadBytes: number;
  blockWriteBytes: number;
}

export function normalizeSample(s: FeatureVerdictStatsSample): NormalizedSample {
  const net = parseIOPair(s.net_io);
  const block = parseIOPair(s.block_io);
  return {
    t: s.t,
    container: s.container,
    memBytes: parseBytes(s.mem),
    cpuPct: parsePercent(s.cpu_pct),
    netInBytes: net.in,
    netOutBytes: net.out,
    blockReadBytes: block.in,
    blockWriteBytes: block.out,
  };
}

/** Devuelve la lista única de containers presentes en las muestras, en el
 *  orden de aparición (estable). */
export function containersOf(samples: FeatureVerdictStatsSample[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const s of samples) {
    if (!seen.has(s.container)) {
      seen.add(s.container);
      list.push(s.container);
    }
  }
  return list;
}

// El backend nombra containers como "{validator_label} · r{round}" cuando
// telemetra en varias rondas (todas las muestras del job aterrizan en el mismo
// `stats.samples`). Estos helpers permiten separar por ronda en el FE sin
// tener que confiar en un array paralelo del backend.
const CONTAINER_ROUND_RE = /\s*·\s*r(\d+)\s*$/i;

/** Extrae la ronda del nombre del container. `null` si no matchea. */
export function parseContainerRound(name: string): number | null {
  const m = name.match(CONTAINER_ROUND_RE);
  return m ? Number(m[1]) : null;
}

/** Devuelve el nombre del container sin el sufijo "· rN" (para display). */
export function stripContainerRound(name: string): string {
  return name.replace(CONTAINER_ROUND_RE, "");
}

/** Formatea bytes → "146.4 MiB" para labels/tooltips (base binaria, 1 decimal). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}
