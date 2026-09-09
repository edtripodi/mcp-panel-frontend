/** Query params de `/feature-requests` que describen **qué se está mirando**,
 *  no **qué se está filtrando**.
 *
 *  Existen porque `filtersToUrl` construye un `URLSearchParams` limpio desde
 *  cero: cualquier patch o reset de la barra de filtros los borraría. El
 *  síntoma más visible sería "Limpiar filtros" devolviéndote a la tab Listado
 *  desde la tab Pipeline, pero también se lleva puesto el stage, el bucket, el
 *  job abierto y los dos view modes.
 *
 *  - `tab` — tab activa (list | pipeline).
 *  - `ui` — view mode (table|cards) de la tab Listado.
 *  - `pipeline_ui` — view mode de la tab Pipeline. Clave propia porque las dos
 *    tabs conviven en la misma URL; ver `PipelineJobsSection.viewModeParam`.
 *  - `stage` / `bucket` / `job` — navegación interna de las bandejas.
 */
export const FR_VIEW_PARAMS: ReadonlySet<string> = new Set([
  "tab", "ui", "pipeline_ui", "stage", "bucket", "job",
]);

export function isFrViewParam(key: string): boolean {
  return FR_VIEW_PARAMS.has(key);
}
