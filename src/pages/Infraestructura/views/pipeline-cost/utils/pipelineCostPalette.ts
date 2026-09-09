/** Paleta de la vista de costos.
 *
 *  ⚠ **Esto es un mapa de clases Tailwind ESTÁTICAS, no `lib/chartColors.ts`.**
 *  Son dos mecanismos que no se intercambian:
 *
 *  - `lib/chartColors.ts` devuelve strings `hsl(var(--heroui-*))` para
 *    consumidores que necesitan un color real (atributo `stroke` de SVG,
 *    `style` inline, recharts).
 *  - Acá las clases se escriben completas (`fill-warning-300`) porque los
 *    charts hand-rolled del proyecto las aplican vía `className`, y Tailwind
 *    sólo conserva las clases que ve literales en el código. Una clase
 *    construida (`` `fill-${x}` ``) se purga del bundle y el chart sale gris.
 *
 *  ## Por qué `stage` y `model` evitan `secondary` y `success`
 *
 *  `/infraestructura` tiene un lenguaje de color congelado desde #2387:
 *  `secondary` = Sandbox, `success` = Producción. `stage` y `model` son datos
 *  **puramente categóricos** — el color es relleno arbitrario —, así que usar
 *  esos dos tokens acá se leería por reflejo como "esto es Sandbox/Prod".
 *
 *  La excepción deliberada son `kind` y `outcome`, que **sí** tienen semántica
 *  bien/mal establecida en toda la app y reusan `Plans/utils/planChipColors`
 *  incluido su `success`. Se banca porque: (a) las tabs de Infraestructura son
 *  mutuamente excluyentes — quien está en "Costos" no tiene los badges de
 *  entorno en pantalla; (b) esos chips **siempre** llevan texto, nunca color
 *  solo. */

/** Orden de flujo real del pipeline. Las columnas del chart de etapas se
 *  ordenan por acá y NO por costo ni alfabéticamente: así el gráfico se lee
 *  como el recorrido del ticket.
 *
 *  `fix` y `execute` nunca conviven en un mismo ticket (son mutuamente
 *  excluyentes por `kind`: `fix` es de bugs, `execute` de features), así que
 *  compartir posición en el orden no genera ambigüedad — son el mismo rol en
 *  dos kinds distintos. */
export const STAGE_ORDER: Record<string, number> = {
  triage: 0,
  design: 1,
  fix: 2,
  execute: 2,
  validate: 3,
  verify: 4,
  document: 5,
};

export const STAGE_LABEL: Record<string, string> = {
  triage: "Triage",
  design: "Diseño",
  fix: "Fix",
  execute: "Ejecución",
  validate: "Validación",
  verify: "Verificación",
  document: "Documentación",
};

/** Clases de una categoría del chart: relleno SVG + swatch de legend. */
export interface CostPaletteEntry {
  fill: string;
  bg: string;
}

const FALLBACK: CostPaletteEntry = {
  fill: "fill-default-300",
  bg: "bg-default-300",
};

const STAGE_PALETTE: Record<string, CostPaletteEntry> = {
  triage: { fill: "fill-default-400", bg: "bg-default-400" },
  design: { fill: "fill-warning-300", bg: "bg-warning-300" },
  execute: { fill: "fill-warning", bg: "bg-warning" },
  fix: { fill: "fill-primary", bg: "bg-primary" },
  validate: { fill: "fill-primary-300", bg: "bg-primary-300" },
  verify: { fill: "fill-primary-400", bg: "bg-primary-400" },
  document: { fill: "fill-default-300", bg: "bg-default-300" },
};

/** `opus` = `danger` es deliberado: es el más caro por token, y el chart de
 *  modelos existe justamente para mostrar eso.
 *
 *  Reusa `primary`/`danger` sin chocar con `stage` porque **nunca comparten
 *  leyenda en la misma superficie**: son dos charts separados. */
const MODEL_PALETTE: Record<string, CostPaletteEntry> = {
  sonnet: { fill: "fill-primary", bg: "bg-primary" },
  opus: { fill: "fill-danger", bg: "bg-danger" },
  haiku: { fill: "fill-default-400", bg: "bg-default-400" },
};

/** Rueda para dimensiones de claves abiertas (`by_service`: cualquier backend
 *  del catálogo). Asignación por posición — determinística mientras el orden
 *  de las slices lo sea, que es lo que garantiza el desempate alfabético de
 *  `buildPipelineCostSummaryModel`.
 *
 *  Sin `secondary` ni `success`, por lo mismo que `stage`/`model`. */
const SERVICE_WHEEL: CostPaletteEntry[] = [
  { fill: "fill-primary", bg: "bg-primary" },
  { fill: "fill-warning", bg: "bg-warning" },
  { fill: "fill-danger", bg: "bg-danger" },
  { fill: "fill-primary-300", bg: "bg-primary-300" },
  { fill: "fill-warning-300", bg: "bg-warning-300" },
  { fill: "fill-danger-300", bg: "bg-danger-300" },
  { fill: "fill-primary-600", bg: "bg-primary-600" },
  { fill: "fill-warning-600", bg: "bg-warning-600" },
  { fill: "fill-default-400", bg: "bg-default-400" },
  { fill: "fill-default-500", bg: "bg-default-500" },
];

/** Resuelve las clases de una categoría. Es la prop `palette` que hace
 *  genéricos a los charts (OCP): el componente no sabe si está dibujando
 *  etapas, modelos o servicios. */
export type CostPalette = (key: string, index: number) => CostPaletteEntry;

export const stagePalette: CostPalette = (key) =>
  STAGE_PALETTE[key] ?? FALLBACK;

export const modelPalette: CostPalette = (key) =>
  MODEL_PALETTE[key] ?? FALLBACK;

export const servicePalette: CostPalette = (_key, index) =>
  SERVICE_WHEEL[index % SERVICE_WHEEL.length] ?? FALLBACK;

/** Chips de `outcome`.
 *
 *  Éste es el caso que **sí** usa `success`, a diferencia de `stage`/`model`.
 *  `outcome` tiene semántica bien/mal establecida en toda la app (Plans, Bugs,
 *  FRs), así que romper la convención `success` = positivo costaría más
 *  consistencia de la que protegería una pureza local del lenguaje de entorno.
 *  Se banca porque los chips **siempre** llevan texto, nunca color solo, y
 *  porque las tabs de Infraestructura son mutuamente excluyentes: quien está
 *  en "Costos" no tiene los badges `success` = Prod de FE/BE en pantalla.
 *
 *  Los 7 valores del contrato. `no_fix_needed` va `bordered` para no colisionar
 *  con el flat de `merged` — mismo criterio que `STATUS_CHIP_PROPS` de Plans. */
export const OUTCOME_CHIP_PROPS: Record<
  string,
  {
    color: "default" | "primary" | "secondary" | "success" | "warning" | "danger";
    variant: "flat" | "bordered";
  }
> = {
  merged: { color: "success", variant: "flat" },
  no_fix_needed: { color: "success", variant: "bordered" },
  ready_review: { color: "warning", variant: "flat" },
  running: { color: "primary", variant: "flat" },
  needs_human: { color: "danger", variant: "flat" },
  blocked: { color: "danger", variant: "bordered" },
  cancelled: { color: "default", variant: "flat" },
};

/** Composición del tiempo. `idle` va **neutro y no `warning`**: es cola +
 *  espera humana + recreate del sandbox. No cuesta plata y no es "malo" — es
 *  información, no alarma. Pintarlo de naranja convertiría el dato más útil
 *  del panel en un falso problema. */
export const TIME_COMPOSITION_PALETTE = {
  agent: { fill: "fill-primary", bg: "bg-primary" },
  idle: { fill: "fill-default-300", bg: "bg-default-300" },
} as const;
