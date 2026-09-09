// COPIA de `Plans/utils/tableClassNames.PLANS_TABLE_CLASS_NAMES`, no un import.
//
// La regla del proyecto (CLAUDE.md §11) y el comentario del archivo fuente
// dicen copiar y no acoplar: si Plans cambia su look, no arrastra a esta tabla.
//
// `th sticky top-0` **sin offset de CSS var**, a diferencia de
// `matrix/BeCommitMatrix` (`top-[var(--matrix-banner-h)]`) y de
// `MountHistoryTable` (`top-[var(--history-tb-h)]`): acá el KPI strip y el
// segmented control viven FUERA del scroller de la tabla — son hermanos
// `shrink-0` del contenedor flex —, así que no hay dos elementos sticky
// compitiendo por la misma línea. No hace falta `ResizeObserver` ni medir nada.
//
// El `bg-default-100` del `th` no es decorativo: es la superficie opaca que
// hace que las filas pasen por debajo en vez de traslucirse.

export const PIPELINE_RUNS_TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-2.5 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};
