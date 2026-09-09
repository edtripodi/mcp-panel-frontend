# `views/pipeline-cost/` — Costos del pipeline (`?stack=pipeline`)

> 3ª tab del eje `stack` de `/infraestructura`. Plan MCP **#2406**, integra la
> directiva **#2368** (`service:mcp` → `mcp_admin_panel`).
>
> Primer `_VIEW.md` de sub-vista de esta página: el raíz ya estaba en 539
> líneas contra un límite de 300, así que sólo gana un puntero a este archivo.

## Qué es

Trazabilidad **económica y temporal** del pipeline automático — los bugs que
arregla el auto-fixer y las features que implementa el executor. Responde
"cuánto salió cada ticket, qué etapa se comió la plata, y cuánto de ese tiempo
fue cómputo real vs. esperando a un humano".

No habla de entornos: es la única tab de la página donde `secondary`=Sandbox y
`success`=Producción **no** aplican como lenguaje.

**El dato que ordena todo el diseño**: bugs son el **76% de los tickets pero el
35% del costo**; features el 24% y el 65%. Un dashboard que cuente tickets en
vez de plata cuenta la historia al revés. Por eso el primer KPI es el costo y
la tab default es el resumen, no la tabla.

## Los 3 endpoints

| Endpoint | Rol | Doc del catálogo |
|---|---|---|
| `GET /api/management/pipeline/runs` | Bandeja: 1 ítem por **ticket** (Plan) | endpoint **2940** |
| `GET /api/management/pipeline/runs/summary` | La factura: `by_service`, `by_stage`/`by_phase`/`by_model`, `by_period`, `top_runs` | ⚠ **no sincronizado** |
| `GET /api/management/pipeline/runs/{plan_id}` | Desglose por etapa de UN ticket | endpoint **2941** |

⚠ **`/runs/summary` no está en el catálogo del MCP.** El MCP server no tiene
`mcp_sync` propio (gotcha del `ServiceDoc`), así que su contrato se resolvió
pegándole al backend real, no leyendo doc. Si cambia, no hay nada que avise:
los tests del modelo son la única red.

**La unidad es el Plan, no el job.** Es la única clave que cruza el ticket
completo — un bug con requeue tiene N `fix_job`, un feature pasa por triage →
design → executor — y `phase_exec` sólo garantiza `plan_id` en el 100% de sus
filas.

## Discrepancias del contrato encontradas verificando (#2406)

Las cuatro son del tipo que **degrada a `undefined` en silencio**: no rompen,
dibujan un cero plausible. Es el mismo modo de falla del FR #2165.

| # | Lo intuitivo | Lo real |
|:-:|---|---|
| 1 | `duplicates` tiene una forma | **summary → `rows`**, detalle → **`count`** |
| 2 | Un tipo de entrada de breakdown | **Dos**: `by_service` = `{runs, turns, agent_time_s, idle_time_s}` · `by_stage`/`by_phase`/`by_model`/`by_round` = `{count, num_turns, duration_s}` |
| 3 | `by_period` como los demás | usa `turns` (no `num_turns`) y **no trae** `idle_time_s` |
| 4 | — | el summary ecoa `bucket` y `dedupe`; el detalle trae `by_round[]` |

Más los tres nombres traicioneros del detalle, documentados en `api/types.ts`:
`ended_at` (no `finished_at`), `num_turns` (no `turns`), `answered_by` (no
`answered_by_email`).

**La #2 es la que justifica `PipelineCostSlice`**: sin normalizar las dos
formas, cada chart tendría que saber de qué query salió su dato.

## Trampas del backend y dónde se absorbe cada una

| # | Trampa | Capa |
|:-:|---|---|
| 1 | **`totals` NO es la suma de la página** — es el conjunto filtrado COMPLETO | Lógica: nunca se suma `items[]`. UI: "Mostrando 1–25 de 312" + copy explícito bajo el KPI |
| 2 | **`totals` está sujeto a la ACL del caller** — dos devs con el mismo filtro ven totales distintos | **No resoluble en el FE.** Copy de alcance bajo el KPI + FR al BE (`totals.scope`) |
| 3 | **`phases[]` incluye duplicados; `run`/`by_*` no** | `buildPipelineRunDetailModel`: se dibujan pero no suman. Test dedicado |
| 4 | **`gap_before_s: null` + `overlaps_previous: true` NO es dato faltante** | Modelo: clamp a `null`. UI: banner **neutro**, no de error |
| 5 | **`by_period` agrupa por cuándo ARRANCÓ el ticket, no por cuándo se gastó** — US$993 vs US$1.275 sobre la misma ventana de 4 días | UI: footnote **siempre visible** bajo el chart, no tooltip |
| 6 | **CSV silencioso**: `plan_status`/`plan_priority` no aceptan CSV — lo ignoran y devuelven **todo**, sin 400 | Tipo: son `string`, no `string[]`. Test de regresión |
| 7 | `by_phase`/`by_stage`/`by_model` **no tienen por qué** sumar `totals.cost_usd` (salen de otra query sobre `phase_exec`) | La cifra oficial del centro de la dona es `totals.cost_usd`, que se pasa explícito |

## Estructura

```
PipelineCostView                      ← orquestador; ÚNICO que hostea el drawer
├─ PipelineCostKpiStrip               ← costo, tickets, promedio, turnos, cómputo, espera
├─ PipelineCostViewTabs               ← nav custom role=tablist (NO <Tabs> de HeroUI)
│  └─ rightSlot → PipelineCostDateRangeFilter  ← SelectorRangoFechas inline, FUERA del tablist
├─ tab "Resumen" → DashboardTab
│  ├─ PipelineCostOverTimeChart       ← combo barras+línea, doble eje · by_period
│  ├─ PipelineCostBreakdownChart      ← combo genérico + prop `palette` · by_stage
│  ├─ PipelineCostDonut               ← dona genérica + prop `palette` · by_service
│  ├─ PipelineCostProportionStrip     ← primitivo · by_model Y composición de tiempo
│  └─ PipelineCostTopRunsList         ← top-5 → onOpenRun
├─ tab "Runs" → PipelineRunsTab
│  ├─ PipelineRunFiltersBar           ← porteada al InfraFiltersSlot
│  │  └─ PipelineRunAdvancedFiltersPopover
│  └─ PipelineRunsTable               ← th sticky top-0, SIN offset
└─ InfraDetailDrawer (?drawer=run:<plan_id>)
   └─ PipelineRunDetailDrawerBody     ← montada condicional + key={planId}
      ├─ PipelineRunTimelineQualityBanner
      ├─ PipelineRunWaterfall         ← UN componente, prop mode: "stage" | "timeline"
      ├─ PipelineRunQuestionsList
      ├─ PipelineRunJobsList
      └─ PipelineRunEventsList
└─ PlansModal (ficha del plan · state local, NO en la URL)
   ← lo abre PlanRefLink desde cualquier `#id` de la vista, vía Context
```

**Naming**: la carpeta se nombra por la **feature** (`pipeline-cost`), los
símbolos por la **entidad/contrato** (`PipelineRun*` para wire, `PipelineCost*`
para vista). Nunca `Pipeline*` pelado — `src/pages/Pipeline/` ya existe y es
otra cosa (los **jobs** de triage/design/feature, contra `/pipeline/summary`).
`PipelineQuestion` (jobs) y `PipelineRunQuestion` (runs) son tipos distintos
con campos incompatibles.

## Catálogo de charts — por qué cada forma

Todos hand-rolled (SVG + Tailwind + tokens HeroUI). **Cero recharts**: la
excepción legacy de `Metrics/components/charts/` no es un permiso.

| # | Chart | Forma | Por qué |
|:-:|---|---|---|
| 1 | Serie temporal | **Combo** barras+línea, doble eje | Es la referencia que pidió el user (`FixJobPhaseMetricsChart`) y el único chart con orden X cronológico real |
| 2 | Costo por etapa | **Combo**: 2 barras + línea de promedio | La línea de promedio es la métrica de **eficiencia** y es ortogonal al total: `design` gasta poco en total y mucho por corrida. Con sólo barras, ese dato no existe. Orden = flujo real, **no** alfabético ni por costo |
| 3 | Costo por servicio | **Dona** | 3-6 categorías con jerarquía clara (40%/23%/15%) |
| 4 | Costo por modelo | **Strip proporcional**, NO dona | Rango de ~30× (sonnet 72,3% vs haiku 1,9%): la rebanada de haiku es invisible en una dona y el tooltip queda como único acceso al dato. Piso de ancho por segmento |
| 5 | Composición temporal | **Strip** (reusa el primitivo de #4) | Parte-todo con semántica de tiempo, no de plata |

**`mcp` con US$0 aparece en la legend.** `FixJobCostDonut` filtra
`cost_usd > 0`; acá **no**. `mcp` es auto-consumido y da 0,0%; filtrarlo haría
desaparecer un service real y se leería como bug de datos. No genera arco pero
sí fila, con la aclaración "sin costo".

**`idle_time_s` va en `default-300` neutro, NO en `warning`/`danger`.** Es el
**97,2%** del reloj de pared medido. Es cola + humano contestando + recreate del
sandbox: no cuesta plata y no es "malo". Pintarlo de naranja convertiría el dato
más útil del panel en un falso problema.

## El waterfall — la pieza difícil

Hasta **124 fases** en un ticket real, con `exact_ratio` que puede ser **0.0**.

**Decisión central: el modo default NO usa el eje temporal en absoluto.**

### Modo A — "Por etapa" (default, siempre disponible)

- Agrupa por el par **`(stage, round)`**: un ticket real da ~15 grupos, que es
  una lista navegable. Sólo por stage daría 4 grupos de 26 filas — el problema
  que el colapso venía a resolver.
- ⚠ **El orden es el de `round`, no el de aparición** (corregido 2026-08-02).
  El `round` es un contador **global** del ticket: la ronda 0 corre todas sus
  etapas, después la 1, después la 2. El orden de aparición queda sólo como
  desempate DENTRO de una ronda (el `sort` es estable). Los grupos sin `round`
  (feasibility, triage) van primero; el bucket "sin etapa" sigue yendo al
  final, fuera del orden por ronda. Hay tests de regresión de las tres cosas.

  El plan 1957 había decidido lo contrario, asumiendo `round` como contador
  **por etapa** ("`design` corre sus rondas 0 y 1 antes de que el executor
  arranque la suya"). La premisa era falsa: `phases[]` llega **agrupado por
  job**, y eso es lo que hacía salir las dos rondas del `design` pegadas —
  no la secuencia real. El síntoma reportado fue que el waterfall se leía
  como un agrupamiento por tipo de etapa.
- Colapsado por default (15 grupos abiertos = 91 filas de golpe).
- Barras escaladas contra el máximo **de su grupo**, nunca el global: si no,
  una ronda de 2s queda invisible al lado de una de 400s.
- Usa sólo `duration_s`, que siempre es confiable. `exact_ratio: 0.0` es
  irrelevante en este modo.
- Duplicadas: `opacity-35` + badge "duplicado de #N". **Excluidas de la suma**
  pero ocupan su fila — así se ve *por qué* hay más filas que costo.
- Solapadas: `border-l-2 border-warning` + tooltip. Sin indentación falsa.

### Modo B — "Cronología real" (opt-in, gated)

- Gantt multi-carril con lane-packing por intervalos solapados.
- **Se OCULTA el tab entero si `exact_ratio <= 0.3`** — no se deshabilita. Un
  botón muerto invita a clickearlo y no explica nada. Mismo patrón que
  `showPorDev` de `ActivityHeatmapTabs`.
- `exact_start: false` → borde punteado + prefijo `≈`.
- **El gate vive dentro del componente**, no en el orquestador: el padre no
  tiene por qué saber qué hace confiable a un eje temporal.

Un solo componente con prop `mode`, no dos archivos: comparten modelo,
vocabulario visual y contrato con el padre.

## Lenguaje de color

`stage`, `model` y `service` **evitan `secondary` y `success` por completo**:
son datos puramente categóricos y esos dos tokens significan Sandbox/Producción
en el resto de la página (#2387).

`kind` y `outcome` **sí** reusan `Plans/utils/planChipColors`, incluido su
`success`. Decisión documentada, no accidental: (a) las tabs son mutuamente
excluyentes — quien está en "Costos" no tiene los badges de entorno en
pantalla; (b) esos chips **siempre** llevan texto, nunca color solo; (c) romper
`success`=positivo en toda la app costaría más consistencia de la que protege
una pureza local.

⚠ La paleta de `utils/pipelineCostPalette.ts` es un mapa de **clases Tailwind
estáticas**, NO `lib/chartColors.ts`. Ese archivo devuelve strings
`hsl(var(--heroui-*))` para quien necesita un color real (`stroke` de SVG,
`style` inline, recharts); acá las clases se escriben completas porque una
clase construida (`` `fill-${x}` ``) se purga del bundle y el chart sale gris.
Son dos mecanismos no intercambiables.

## Capa de datos

| Query key | staleTime | gcTime | Extra |
|---|---|---|---|
| `["getListarPipelineRuns", fp, orderBy, page, pageSize]` | 10s | **2min** | `keepPreviousData`, poll **8s** si hay `finished_at: null` |
| `["getPipelineCostSummary", fp, bucket]` | 30s | **2min** | **sin polling** |
| `["getPipelineRunDetail", planId]` | 5s | default | poll **4s** si vive, `enabled`, **retry que nunca reintenta 4xx** |

**Prefijo distinto por hook, obligatorio**: con una key genérica compartida, un
`invalidateQueries` de uno tiraría el cache del otro.

**`gcTime` de 2min** en lista y summary porque el espacio de keys es
combinatorio (filtros × orderBy × página): sin techo, el cache crece con cada
combinación que el user prueba. El detalle no lo necesita — un `planId` por vez.

**Polling de 8s en la tabla**, más relajado que los 5s de builds BE: es una
agregación pesada (el backend ordena en Python sobre todas las filas porque
`totals` las necesita igual) y no hay cronómetro en pantalla que lo justifique.
El detalle va a 4s porque es donde el user mira activamente.

**`mcp.get` inline en los 3 hooks**, sin wrappers en `managementClient.ts`:
endpoints de un solo consumidor. Precedente: `usePlansList`,
`usePipelineSummary`.

**Un `build*` sólo donde hay derivación no trivial.** El summary la tiene
(normalización de las dos formas, orden, %, top-N); el detalle la tiene (dedupe,
clamp, agrupamiento). **La lista no** — es ~1:1 con los items, así que sólo
lleva `sanitizePipelineRunOrderBy`. Mismo criterio que distingue
`useBeMatrixData` (sin build) de `useBeCommitMatrix` (con).

## URL state

Todo prefijado **`pr_*`** en el `useSearchParams` compartido. **No se extiende
`InfraFilters`** con los ~28 campos: sería una explosión del tipo central que
FE y BE ni tocan.

| Param | Rol |
|---|---|
| `pr_*` | Filtros de dominio |
| `pr_order` | Orden server-side, **saneado** |
| `pr_page` | Página, reset a 1 en todo patch de filtro |
| `pr_bucket` | Bucket temporal — **view-mode** |
| `view=dashboard\|table` | **View-mode**, fuera de "Limpiar filtros" |
| `drawer=run:<plan_id>` | Reusa `filters.drawer` de `useInfraFilters` |
| `pr_from` / `pr_to` | Rango de fechas del selector de la fila de tabs (`startedSince`/`startedUntil`) |

**El rango de fechas vive en la fila de las tabs, no en la barra de filtros de
la tab Runs**: escribe `startedSince`/`startedUntil`, que consumen *los dos*
endpoints, así que la ventana vale para el resumen y para la tabla y las cifras
siguen cerrando entre ambos. Filtra por **cuándo arrancó el ticket**, el mismo
criterio con el que `by_period` agrupa (trampa #5) — usar otro campo haría que
el eje X del chart y su propio filtro hablaran de cosas distintas.

⚠ **`isoToYmd` NO es `iso.slice(0, 10)`** en `PipelineCostDateRangeFilter`. El
filtro viaja en ISO UTC y el selector opera en YMD **local**: en ARG (UTC-3) el
`until` de un día se serializa como `T02:59:59Z` del día siguiente, así que el
slice devolvería un día de más y un bookmark recargado mostraría "24/07 - 31/07"
sobre un filtro que cierra el 30/07.

Los `pr_*` **no se limpian al cambiar de stack**: persisten sin efecto mientras
`stack !== "pipeline"`, igual que hoy hacen `q`/`leased`.

**`order_by` saneado en un solo punto** (al hidratar de la URL), porque los
headers de columna nunca escriben string libre: mapean por
`COLUMN_TO_ORDER_BY`, un `Record` tipado donde un campo inexistente no compila.
Con eso la URL es el único vector posible de un `400 invalid_order_by` — y el
backend tira 400, no degrada.

**`dedupe` es la única excepción a "los booleanos sólo viajan en `true`"**: su
default server-side ya es `true`, así que el valor a transmitir es el `false`.
Sin eso, apagar el dedupe desde la UI no haría nada y el user vería el costo
deduplicado creyendo ver el crudo.

## Tabla

**8 columnas en `xl`** (Ticket, Tipo, Servicio, Resultado, Costo, Turnos,
Cómputo, Inicio) + 15 togglables por `TableColumnsMenu`. Debajo de `xl` caen a
4 + `overflow-x-auto` con `min-w-[720px]`. **No** hay conversión a cards
(duplica el árbol de render; requiere aprobación explícita).

**`th sticky top-0 z-10` SIN offset de CSS var** — a diferencia de
`BeCommitMatrix` (`--matrix-banner-h`) y `MountHistoryTable`
(`--history-tb-h`): acá el KPI strip y el segmented control viven **fuera** del
scroller de la tabla, son hermanos `shrink-0` del contenedor flex. No hay dos
sticky compitiendo por la misma línea, así que no hace falta `ResizeObserver`.

`TABLE_CLASS_NAMES` **copiado** de `PLANS_TABLE_CLASS_NAMES`, no importado
(regla §11 y el propio comentario del archivo fuente).

**`null` ≠ `0`** en `generations`/`workers`/`work_discarded`: son `null` en todo
el histórico pre-migración 0076 y se muestran "—", no cero. Afirmar 0 sería
afirmar algo que el dato no dice.

## Casos de error

| Caso | Tratamiento |
|---|---|
| `400 invalid_order_by` | Estructuralmente inalcanzable con UI normal. Si ocurre, `ApiErrorMessage` inline |
| `401` | Interceptor global (`redirectToLogin("PIRED")`) |
| `403` en el detalle | Sin reintento. Drawer **queda abierto** con el error inline — no se auto-cierra, decide el user |
| `404 run_not_found` | **No es error**: el ticket existe pero nunca pasó por el pipeline. Empty-state neutro |
| `503 pipeline_runs_unavailable` | Mensaje bloqueante distinto |
| `200 items: []` | ⚠ **Ambiguo** entre "sin resultados" y "tablas PG-only no provisionadas". Heurística temporal: sin filtros + vacío → aviso suave; con filtros → empty plano. **Es adivinanza**, documentada como workaround hasta el FR de `pipeline_available` |

## Dos superficies sobre el mismo ticket

Conviven a propósito y **no** son redundantes:

| Gesto | Abre | Qué muestra | Dónde vive el estado |
|---|---|---|---|
| Click en la **fila** (tabla Runs, "Los más caros") | `InfraDetailDrawer` | Desglose por etapa — el dato de ESTA vista | `?drawer=run:<plan_id>` |
| Click en el **`#id`** | `PlansModal` `{kind:"detail"}` | La ficha del plan — el dato del catálogo | `useState` local |

El `#id` clickeable clona el `bug #N` de `FixJobCard` en la tab Auto-fix de
`/bugs`: mismo affordance (`text-primary hover:underline`), mismo destino.

**La ficha NO va a la URL**: el `?drawer=` ya está tomado por el desglose y los
dos pueden estar abiertos a la vez (la ficha se abre desde adentro del drawer).
Mismo criterio que `BeUnifiedDetailPanel`, que también hostea un `PlansModal`
con state local.

**`PlanRefLink` distribuye el callback por Context, no por props.** Los `#id`
no viven en un solo lugar: celda de tabla, lista de los más caros, prosa del
banner de costo fantasma, hints del popover de filtros avanzados y cuerpo del
drawer. Por props habría que atravesar `PipelineRunsTab` →
`PipelineRunFiltersBar` → popover sólo para que un paréntesis sea clickeable.
Es un **callback**, no estado: no re-rendea a nadie, así que no aplica la razón
por la que el hover de los charts es `useState` local (CLAUDE.md §8).

Dos trampas que el componente ya absorbe:

- **`stopPropagation` obligatorio.** Casi todos los sitios donde se monta están
  adentro de una fila que ya tiene su `onClick`. Sin frenar el burbujeo, un
  click abriría el drawer y la ficha a la vez.
- **`PipelineCostTopRunsList` usa `div role="button"`, no `<button>`.** Un
  `<button>` adentro de otro es HTML inválido, y ahí el `#id` va dentro de la
  fila clickeable. El `onKeyDown` (Enter/Espacio) se cablea a mano para no
  perder el teclado.

Los `#id` que viven dentro de un `Tooltip content="…"` (`PipelineRunsTable`,
`PipelineRunWaterfall`) quedan como **texto plano a propósito**: un link que
sólo existe mientras el puntero está sobre otra cosa es una trampa, no un
atajo.

## Contrato SOLID

- **Ninguna celda ni ningún chart monta `Modal` ni `Drawer`.** Burbujean
  `onOpenRun(planId)` hasta `PipelineCostView`, único que hostea el drawer
  **y el `PlansModal`**.
- `PipelineCostView` es el único que lee/escribe `filters.drawer`.
- **El wrapper de la vista es `relative overflow-hidden`.** El `overflow-hidden`
  no es cosmético: el drawer cerrado se estaciona en `translate-x-full`, o sea
  pegado al borde derecho del wrapper y hacia afuera. Sin clip acá el único
  ancestro que recorta es el root de la página, que clipea en su **padding
  box** — y el `p-6` quedaba como una franja por la que se veía el borde y el
  header del drawer cerrado. Mismo par que la col de detalle de
  `FeUnifiedView`.
- **Los charts reciben el modelo por props y nunca fetchean** (DIP) — mismo
  contrato que `FixJobCostDonut`.
- `PipelineCostBreakdownChart` y `PipelineCostDonut` son **OCP sobre
  `FixJobCostDonut`**: generalizan vía prop `palette` en vez de los mapas
  hardcodeados `PHASE_FILL`/`PHASE_BG`/`PHASE_LABEL`, que sólo sirven para el
  set fijo del fixer y no para claves dinámicas.
- **El waterfall es UN componente con prop `mode`.** El gate de `exact_ratio`
  vive adentro.
- `PipelineRunDetailDrawerBody` **sí** puede hostear modales locales: no es una
  celda, es la superficie de detalle. Mismo rol que `BeUnifiedDetailPanel`.
- **`types/pipelineRunModel.ts` nunca se importa desde `api/types.ts`.**
  Dirección: contrato ← derivado, nunca al revés.
- **Los filtros no conocen TanStack Query.**

## Tests

```bash
node --experimental-strip-types --import ./ts-resolve.mjs \
  src/pages/Infraestructura/views/pipeline-cost/hooks/buildPipelineCostSummaryModel.test.ts
```

3 suites, 79 casos:

- **`buildPipelineCostSummaryModel`** (23) — adaptación de **las dos formas** de
  breakdown, orden de flujo vs. costo, `mcp` en US$0 preservado, y `NaN`/
  `Infinity` en todos los divisores.
- **`buildPipelineRunDetailModel`** (27) — duplicados fuera de la suma pero
  visibles, `timelineMode` en sus 3 valores, gate del Modo B en 0.3, gap
  negativo hostil → `null`, pregunta abierta → `durationS: null` fuera del
  total, keys distintas para dos fases del mismo `(stage, round, phase)`, y el
  orden por ronda global (con aparición como desempate, sin `round` primero y
  sin etapa al final).
- **`serializePipelineRunFilters`** (29) — CSV sólo donde el backend lo acepta,
  `dedupe` en las dos direcciones, `NaN` omitido, branch `summary` sin
  `order_by`/`page`, whitelist de `order_by` congelada, fingerprint estable
  ante arrays desordenados.

## Pendiente del backend

Ver el `log_progress` de cierre del plan #2406. En orden de impacto:
`totals.scope` (el FE no puede saber si el total está recortado por ACL),
`pipeline_available` (desambiguar el `200 items: []`), y **sincronizar
`/runs/summary` en el catálogo**.
