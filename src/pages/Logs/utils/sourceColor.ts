// Prefijo de fuente coloreado, estilo `kubectl logs --prefix` /
// `docker compose logs`: con varias fuentes mezcladas en el mismo feed, el
// color es lo que deja seguir una sola sin leer la columna.
//
// **No compite con la paleta de nivel** aunque el repo pida "una sola paleta
// por dominio" (`estructura-ui-ux` §13.b): viven en columnas distintas y
// dicen cosas distintas — el nivel es severidad (semántica), la fuente es
// identidad (arbitraria). La excepción está documentada en el `_VIEW.md`.

/** Seis tokens que rotan. Todos del theme; ninguno hardcodeado. */
const PALETTE: readonly string[] = [
  "text-primary",
  "text-secondary",
  "text-success",
  "text-warning",
  "text-danger",
  "text-default-500",
];

/** Hash estable (djb2 acotado): el mismo slug siempre cae en el mismo color,
 *  entre sesiones y entre terminales. Sin estado, sin registro global. */
function hash(key: string): number {
  let h = 5381;
  for (let i = 0; i < key.length; i += 1) {
    h = ((h << 5) + h + key.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function sourceColor(sourceKey: string): string {
  return PALETTE[hash(sourceKey) % PALETTE.length];
}
