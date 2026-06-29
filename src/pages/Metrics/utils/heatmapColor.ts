/** Bucket de intensidad para una celda del Activity Heatmap.
 *
 *  Devuelve la clase Tailwind `bg-*` correspondiente. Las clases están
 *  declaradas como literales para que el JIT de Tailwind las detecte —
 *  no concatenar dinámicamente.
 *
 *  Escala logarítmica para que celdas con count chico sigan siendo
 *  visibles cuando el max es muy alto (la diferencia 1 vs 200 no debería
 *  hacer que el "1" desaparezca). */
const SCALE = [
  "bg-default-100",
  "bg-primary/10",
  "bg-primary/20",
  "bg-primary/30",
  "bg-primary/50",
  "bg-primary/70",
  "bg-primary",
] as const;

export function heatmapColor(count: number, max: number): string {
  if (count <= 0 || max <= 0) return SCALE[0];
  const ratio = Math.log1p(count) / Math.log1p(max);
  if (ratio < 0.18) return SCALE[1];
  if (ratio < 0.34) return SCALE[2];
  if (ratio < 0.5) return SCALE[3];
  if (ratio < 0.66) return SCALE[4];
  if (ratio < 0.83) return SCALE[5];
  return SCALE[6];
}

/** Devuelve la escala ordenada — útil para renderizar la leyenda. */
export const HEATMAP_SCALE: readonly string[] = SCALE;
