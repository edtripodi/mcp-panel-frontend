# LogsPage

## Identificación

- **Path**: `src/pages/Logs/`
- **Ruta router**: `/logs` (`App.tsx`), NAV del sidebar con icono `ScrollText` entre Infraestructura y Chat IA.
- **Módulo**: panel raíz (`src/pages/`) — este repo no usa la forma `src/modules/serviceXxx/src/pages/`.
- **Última revisión**: 2026-07-23 · plan MCP **#2249** (rediseño a multiplexor, fases 1-7) · sucesor del **#2231** (que creó la página) · sprint #92.

## Propósito

Consola de los logs de runtime de los 9 stacks Django + los FE, tratada como **un multiplexor de terminales** (tmux) y no como una página de listado: hasta **4 terminales** simultáneos, cada uno con sus fuentes y sus filtros, apilados o en grilla.

Combina el **histórico** (`GET /api/management/logs`, retención 14 días, sin DEBUG) con el **tail en vivo** (`GET /ws`, bus Redis pub/sub donde publica Vector). El árbol de la izquierda sale de `GET /api/management/logs/sources` — el catálogo se llena solo desde la ingesta, así que lista lo que **logueó**, no lo que existe.

El mismo `LogsWorkspace` se embebe en `/infraestructura` (drawer `logs:<slug>`) con **un** terminal, para ver desde el detalle de un service/FE qué está logueando lo que corre ahora.

## Árbol de archivos

```
src/pages/Logs/
├── LogsPage.tsx                URL (global + por terminal) · columna de fuentes · drawer mobile
├── _VIEW.md                    este archivo
├── types/
│   ├── filters.ts              filtros globales ⊕ por terminal · LogsViewState · presets
│   ├── logLine.ts              LogLineVM · LogFeedItem · logLineId
│   └── logsWs.ts               frames del contrato · LogsWsStatus · LogsWsState · LogsLagMark
├── utils/
│   ├── paneState.ts            URL ⇄ N terminales (sufijo numérico) · foco · zoom · presupuesto
│   ├── serializeFilters.ts     params del server · rango · selección → targets del histórico
│   ├── sourceSelection.ts      álgebra del árbol (coverage, toggle, collapse, stale)
│   ├── topicsForSelection.ts   selección → topics del WS (techo 50, colapso en 2 pasos)
│   ├── mergeLogLines.ts        compareLogTs · merge de targets · juntura backfill↔live
│   ├── liveFilter.ts           filtro client-side autorizado del buffer + matchesSelection
│   ├── selectionRange.ts       {anchorId, focusId} → rango derivado de líneas
│   ├── formatLogLines.ts       formateo compartido copia ↔ descarga (texto y JSON)
│   ├── levelMeta.ts            paleta única por dominio · letra por nivel · effectiveLevels
│   ├── sourceColor.ts          hash estable slug → token (prefijo estilo kubectl --prefix)
│   ├── layoutStorage.ts        fracciones del layout en localStorage
│   ├── formatLogTime.ts        HH:mm:ss.SSS en ART (entero y en piezas)
│   ├── logColumns.ts           specs, anchos MEDIDOS y recorte por ancho del terminal
│   └── downloadLogs.ts         dump .log del buffer visible
└── components/
    ├── LogsWorkspace.tsx      ★ dueño del bus: conexión, ring buffer, flush, unión de topics
    ├── LogsPaneGrid.tsx        layout apilado | grilla + separadores como pistas del grid
    ├── LogsConsolePanel.tsx   ★ UN terminal, agnóstico al contenedor; lo usan ambas páginas
    ├── LogsPaneHeader.tsx      número, qué mira, acciones del terminal
    ├── LogsSplitFeed.tsx       banda congelada arriba / tail en vivo abajo + separador
    ├── LogsStatusBar.tsx       status line de 20px al pie del terminal
    ├── ResizeHandle.tsx        separador arrastrable, `horizontal | vertical`, sin librería
    ├── LogsFeed.tsx            viewport + windowing propio + selección por rango
    ├── LogSourceTree.tsx       árbol env > kind > slug > componente; la fila ES el checkbox
    ├── LogsFilters.tsx         entorno · ventana · nivel · DEBUG · logger · búsqueda
    ├── LogsLevelSummary.tsx    volumen por nivel de la ventana (SVG a mano, sin librería)
    ├── LogsEnvTabs.tsx         3 tabs de entorno (sandbox | producción | ambos)
    ├── LogsToolbar.tsx         vivo · pausa · seguir · wrap · limpiar · descargar · recargar
    └── LogsConnectionChip.tsx  estado del bus + reintento manual (vive en la status bar)
```

Fuera de la carpeta: `src/api/logsClient.ts` (REST), `src/api/logsWsClient.ts` (singleton del bus), `src/lib/config.ts` (`MCP_WS_URL`), `src/components/ViewModeSwitch.tsx` (switch Apilada|Grilla, compartido), `src/components/SelectorRangoHoras/` (selector de ventana, compartido), `src/pages/Infraestructura/components/InfraLogsDrawerBody.tsx` (embed).

## Anatomía de un terminal

```
┌ [1] gotita/celery_worker                 <pausa><wrap><zoom><x> ┐  header
├─────────────────────────────────────────────────────────────────┤
│ hora        l  mensaje                                          │  columnas
│ 17:46:00.029 I  Task repartos…                                  │
│ …                                          (banda congelada)    │
├══════════════════ arrastrar ════════════════════════════════════┤  ResizeHandle
│ EN VIVO +37  congelado 17:46:12            [volver al final]    │
│ 17:46:13.004 I  …                              (tail en vivo)   │
├─────────────────────────────────────────────────────────────────┤
│ 200 líneas · 1 hora · sin debug · 2 fuentes · en vivo           │  status bar
└─────────────────────────────────────────────────────────────────┘
```

El **encabezado** dice qué mira y qué se le puede hacer; la **status bar** (20px) se llevó lo que antes eran dos bandas horizontales enteras: contadores, ventana, nivel, estado de la conexión y el botón de "cargar 200 más viejas".

## Layout de la columna de filtros

Los filtros van **arriba** de la columna izquierda, el árbol en el medio (con el scroll) y el resumen por nivel al pie: los filtros fijan el universo, el árbol elige dentro de ese universo, y el resumen dice qué hay ahí adentro. La columna se pliega a un rail de 48px (`?tree=0`) cuando el ancho lo vale más que la selección.

| Control | Widget | Por qué |
|---|---|---|
| Entorno | **3 tabs** (`LogsEnvTabs`) | Es el eje excluyente del contrato — fuentes, topics y particiones están separadas por env. Merece un control siempre visible. Mismo lenguaje visual que `InfraStackSubTabs`. |
| Nivel | `Select` multi | Es el único filtro que el server acepta como csv; el multi-select mapea 1:1. |
| DEBUG | Botón toggle `DBG` | View-mode, no filtro. Ver "DEBUG" abajo. |
| Ventana | `SelectorRangoHoras` **icon-only** | Comparte fila con el nivel. El rango vigente se lee en el tooltip. |
| Limpiar | Icon button + `AppTooltip variant="action"` | Acción secundaria; deshabilitado sin filtros activos, con el tooltip explicando por qué. |
| Búsqueda | `Input` + `SearchModeSelector` (`Texto` / `Regex`) | Un solo input: el server acepta `q` y `regex` juntos, pero mandar los dos desde un campo sería mentir sobre qué se aplica. |
| Logger | `Autocomplete` con `allowsCustomValue` | **Después** de la búsqueda: se elige sobre lo que ya se está mirando. |

**Densidad**: ningún control lleva `label` ni `description` — el placeholder dice lo mismo y el `aria-label` cubre la accesibilidad.

**Logger — de dónde sale la lista.** El MCP no expone endpoint de loggers (`/logs/sources` llega hasta `(env, kind, slug, component)`), así que se deriva de una **muestra** de 500 líneas por target, ordenada por frecuencia. La query no manda `logger`/`level`/`q`/`regex`: el desplegable ofrece todos los de la ventana, no sólo los que sobreviven al filtro actual. Comparte ancla y query key con `LogsLevelSummary`, así que TanStack sirve **una sola** request para los dos.

**`SelectorRangoHoras`** (compartido, hermano de `SelectorRangoFechas`): presets `15m/1h/6h/24h/7d` + `custom`, con el editor del rango **abierto** (`RangeCalendar` + dos `TimeInput` + "Aceptar") en vez de un `DateRangePicker` colapsado — ahorra el click y evita que el overlay del calendario tape el botón. Dos diferencias con el hermano: el preset es **controlado** (vive en la URL como view-mode) y `onChange` emite preset + rango juntos, porque con preset relativo los timestamps van vacíos y la ventana se resuelve contra el ancla del consumidor (`resolveLogsRange`).

## Estado, URL y persistencia

| Dónde | Qué |
|---|---|
| **URL global** | `env`, `since`, `until` (filtros) · `preset`, `live`, `tree`, `debug`, `ui`, `focus`, `zoom` (view-mode) |
| **URL por terminal** | `src`, `level`, `logger`, `q`, `regex` — con **sufijo numérico** del 2 al 4 (`src2`, `level2`, …). El terminal 1 no lleva sufijo, así que **un link viejo de un solo terminal sigue funcionando tal cual**. La cantidad de terminales se **deriva** de qué sufijos están presentes. |
| **localStorage** | `mcp-panel:cols:logs-feed` (columnas) · `mcp-panel:view-mode:logs-panes` (apilada/grilla) · `mcp-panel:logs:layout` = `{split, stackRows[], gridCol, gridRow}` |
| **`LogsWorkspace`** | ring buffer del vivo + lags + `pendingRef` + fracciones del layout |
| **`LogsConsolePanel`** | `detachedAt`, `pausedAt`, `wrap`, `{anchorId, focusId}`, `clearedAt`, `limit`, `anchorMs`, `hoveredSource` |
| **`LogsFeed`** | `viewport {top, height, width}`, `atBottom` |
| **`LogSourceTree`** | `{collapsedEnvs, expandedSlugs}` |
| **`LogsFilters`** | `{logger, search}` local + `mode` (texto/regex) |

`logsStateToUrl(global, panes, view)` es el **único escritor** y toma las tres mitades juntas a propósito: construye un `URLSearchParams` nuevo, así que si el view-mode no entrara por parámetro, "Limpiar filtros" se llevaría puesto el preset, el live y el layout. `setSp` va en **forma funcional** en todos los writers: leer `sp` del closure pierde updates cuando entran dos patches en el mismo tick.

Estado del WS: fuera de React, en el singleton `logsWs`; se lee con `useSyncExternalStore`.

## Queries / WS

| Hook | Endpoint | Query key | Trigger |
|---|---|---|---|
| `useQuery` | `GET /logs/sources` | `["getListarFuentesLogs", env]` | Mount de `LogsPage` y del embed (`staleTime` 60s, misma key ⇒ dedup). |
| `useQuery` | `GET /logs` × N targets | `["getBuscarLogs", {env, targets, …, debug}]` | Por terminal. Cambio de filtros/selección/rango/limit. `placeholderData: keepPreviousData`. |
| `useQuery` | `GET /logs` × N targets (muestra) | `["getBuscarLogs", "loggers", {…}]` | Catálogo de loggers **y** resumen por nivel (misma key ⇒ una sola request). |
| `useSyncExternalStore` | `GET /ws` | — | `logsWs` singleton, **propiedad exclusiva de `LogsWorkspace`**. |

No hay mutations: la consola es de sólo lectura.

## Componentes hijos

### `LogsWorkspace` ★ — dueño del bus

`logsWs` es un singleton module-level con `setTopics()` **global**: con N paneles montados los N se pisarían la suscripción y ganaría el último. Por eso la conexión vive acá arriba y no en el terminal — se calcula la **unión** de topics de todos los terminales, se hace **un solo flush** (250ms) sobre **un solo ring buffer** (5.000 líneas / 50 lags), y cada terminal deriva su vista con `matchesSelection` + `matchesLiveFilters`. De paso cierra un bug latente: `/logs` y el drawer `logs:` de `/infraestructura` podían abrir la conexión los dos a la vez.

Un terminal sin selección se expande al comodín de entorno **antes** de unir, así la unión es homogénea y `topicsForSelection` la colapsa de una pasada contra el techo de 50 del contrato.

### `LogsConsolePanel` ★ — un terminal

**Agnóstico al contenedor**: no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni X de cierre. En `/logs` el padre es una `Card`; en `/infraestructura` es el `InfraDetailDrawer`, que ya trae header y X. `variant="embedded"` se lleva los filtros adentro (el drawer no tiene columna lateral) y habilita el CTA "Abrir consola completa".

Conserva su `useQuery` del histórico, su toolbar y su selección de líneas; recibe `liveLines`/`lags` por props. **Colapsado por el zoom de otro terminal sigue montado** (desmontarlo perdería su histórico cargado, su selección y su corte de "limpiar"), y por eso el rail puede decir cuántas líneas tiene sin que nadie las cuente por él.

### `LogsFeed`

Windowing propio sobre filas de alto fijo (`ROW_H = 20`, `text-[11px]`); con `wrap` activo las filas dejan de medir igual, así que se apaga y se rendea la cola del buffer **avisando cuántas líneas quedaron arriba**.

- **El menú de columnas define el máximo; el ancho del terminal define qué entra de ese máximo** (`columnsForWidth`). Cortes: `< 520px` → `hora · nivel · mensaje`; `520–860px` → `+ fuente`; `> 860px` → `+ fecha` y las opcionales prendidas. **No se escribe nada en la preferencia guardada**: angostar un terminal no es pedir que la columna deje de interesar. La copia usa el máximo del menú y no lo efectivo — una línea pegada en un ticket sin fecha no se puede ubicar. Además la columna `fuente` se apaga sola cuando el terminal mira **una** sola fuente: repetiría 200 veces lo que dice el encabezado.
- **El ancho y el alto se miden una vez de forma imperativa antes de observar.** En una pestaña oculta (`/logs` abierta en segundo plano con Ctrl+click) el navegador **no entrega notificaciones del `ResizeObserver`, ni siquiera la inicial**, y el feed se quedaba con los valores por defecto: windowing sobre un viewport que no existe y columnas que no entran.
- **Selección por rango**: click ancla, `Shift`+click extiende, `Ctrl/Cmd+A` todo lo visible, `Escape` limpia, `Ctrl/Cmd+C` copia texto con las columnas visibles, `Ctrl/Cmd+Shift+C` copia el JSON crudo del server. El rango se **deriva en render** de `{anchorId, focusId}`: guardar un `Set` se desincronizaría, porque al buffer del vivo le entran líneas todo el tiempo. Si una de las dos anclas ya no está, el rango colapsa a la que sobrevive.
- **Dos trampas de la copia, las dos atajadas**: un arrastre de selección nativa del browser termina en un `click`, así que el click se ignora cuando `getSelection()` no está vacío (y por eso tampoco hay `select-none`); y `Ctrl+C` con texto marcado a mano **no** se intercepta — gana la copia nativa, porque el usuario pidió ESE pedazo.
- **La hora es lo más fuerte de la fila**, el nivel es una **letra** (`D I W E C`) con el nombre completo en el `title`, y la fuente lleva color por hash estable (`sourceColor`, estilo `kubectl logs --prefix`). La paleta de fuente **no compite** con la de nivel porque viven en columnas distintas — excepción explícita a "una sola paleta por dominio".
- **El offset del window se aplica con `padding`, no con `transform`.** Un ancestro transformado crea un containing block y rompe el `position: sticky` del separador de día.
- **Toda fila de alto fijo lleva `overflow-hidden`.** Sin eso, lo que no entra se derrama sobre la fila siguiente y se lee superpuesto — pasaba con las marcas de `lag`.
- **Las columnas de ancho fijo se miden, no se estiman.** Medido en el browser sobre `ui-monospace` a `text-[11px]`: un carácter mide **6.60px** (a `text-xs` medía 7.20). Historia: la celda de hora era `w-[86px]` para 12 caracteres que medían ~86.4px, el último dígito wrapeaba y estiraba la fila de 22px a 32px, rompiendo el `ROW_H` del windowing.
- **El separador de día es `sticky top-0`** con superficie opaca. Con windowing el divider real puede quedar fuera de la ventana montada, así que se inyecta uno **sintético** al principio y se descuenta su alto del `paddingTop`. El divider de "en vivo" **no** es sticky: marca un punto del stream, no un tramo.
- **Fallback de campo vacío: `—`.** Excepción explícita a "nunca `-`/`Sin datos`": en una celda de 44px no entra una frase, y el dato completo con su contexto vive en la copia como JSON (que es lo que reemplazó al modal de detalle).

### `LogSourceTree`

Árbol `entorno > kind > proyecto > componente` dibujado directo del `tree` de `/logs/sources`. **La fila entera es el checkbox** (`SelectableRow`): el `role="checkbox"` + `aria-checked` (`true|false|mixed`) va en el contenedor y el cuadradito es decorativo (`aria-hidden`). Antes había tres focusables anidados por fila y había que apuntarle a 16px para elegir una fuente; envolver todo en un `<button>` habría dado botones anidados y habría roto el disclosure. El disclosure queda como hermano que **corta la propagación**, y el `onKeyDown` de la fila ignora lo que no viene de ella misma. Con más de un terminal, cada fila muestra `[1][2]` **inline** — un badge con voladizo lo recortaría el `overflow-y-auto` de la columna (trampa K del CLAUDE.md §12).

### `LogsPaneGrid` · `ResizeHandle` · `LogsSplitFeed`

`LogsPaneGrid` reparte la pantalla: apilado (`gridTemplateRows` en `fr`) o grilla (los dos ejes). `LogsSplitFeed` parte **un** terminal en banda congelada + tail en vivo. Los tres separadores son el mismo `ResizeHandle`: `role="separator"`, `aria-orientation`, `aria-valuenow/min/max`, teclado (flechas al 2%, `Home`/`End`), `touch-none`, y arrastre con `setPointerCapture` — los `pointermove` siguen llegando al mismo nodo aunque el puntero se vaya afuera, así que no hay listener global que limpiar. El origen y el tamaño del contenedor se congelan en el `pointerdown`: el grid se re-layoutea en cada move y medirlo ahí daría una referencia móvil.

## DEBUG

El histórico **no tiene DEBUG**: Vector lo filtra antes de persistir (confirmado en el `EndpointDoc` de `mcp GET /api/management/logs` — el 99.7% del DEBUG del stack era `daphne.http_protocol` emitiendo una línea por chunk HTTP, ~1.2 GB/día). Por el **bus sí viaja**.

Semántica (`effectiveLevels`): sin niveles elegidos, el implícito es `INFO,WARNING,ERROR,CRITICAL`. Con niveles elegidos a mano **se respeta la elección tal cual, DEBUG incluido** — un `?level=DEBUG` viejo sigue significando lo mismo, y ahí el toggle queda deshabilitado con el motivo en el tooltip. El toggle es view-mode (`?debug=1`): no ensucia el `?level=` y sobrevive a "Limpiar filtros".

## Responsive

- **`md` y arriba**: columna de fuentes + consola, con la columna plegable a un rail de 48px. El ancho va por **variable CSS en un solo grid** — dos layouts distintos por breakpoint sería render dual.
- **Debajo de `md`**: la columna no se rendea y la consola se queda con la pantalla entera; el panel de fuentes vive en un `<Drawer>` que abre el botón "Fuentes" del encabezado. El breakpoint se lee con `useSyncExternalStore` + `matchMedia` y **no** con un `useEffect` de sincronización, que es lo que garantiza que `LogsFilters` y `LogSourceTree` se monten **una sola vez** (tienen query y estado de inputs propios).
- La **grilla cae a apilado por derivación** en mobile: el `?ui=grid` queda intacto y vuelve solo al girar el teléfono o al abrir el link en una pantalla grande. Partir 375px en dos daría dos terminales de 185px.
- El switch de layout no se ofrece en mobile: un control que no puede cambiar nada es peor que no tenerlo.

## Componentes shared usados

`ApiErrorMessage` (único canal de error), `AppTooltip` (`components/ChartTooltipCard`), `CopyButton`, `TableColumnsMenu` + `lib/tableColumns`, `ViewModeSwitch` (extendido por `options`), `SelectorRangoHoras`, `SearchModeSelector`, `formatDateTime` (`pages/Plans/utils`), `InfraDetailDrawer` (reusado por el embed, no duplicado), HeroUI `Card`/`Chip`/`Button`/`Input`/`Select`/`Autocomplete`/`Skeleton`/`Drawer`.

## Decisiones de diseño

1. **Página propia + embed.** La consola necesita el alto del viewport y su propio juego de URL params; como tab de Infraestructura se ahogaría contra los 7 params que esa página ya usa.
2. **Dos stores separados, nunca mezclados**: histórico por TanStack Query, live por ring buffer imperativo. Se renderiza `backfill ++ live` con dedup por identidad en la juntura (`logLineId`), no con una ventana temporal frágil.
3. **Las líneas NO viven en el estado del store WS.** A ~27 ev/s un `setState` por línea repinta la consola entera: se acumula en un `useRef` y se vuelca cada 250ms.
4. **`env` y ventana son globales; fuentes, nivel, logger y búsqueda son por terminal.** El `env` particiona topics y fuentes en el contrato — cuatro entornos abiertos no significan nada — y la ventana define el ancla del histórico. Todo lo demás sí es por terminal: el caso real es "gotita entero en el 1, sólo los ERROR de boxit_v2 en el 2".
5. **URL sufijada, no un separador dentro de un param.** Es legible a ojo, no tiene problemas de escaping (un `;` se rompe apenas el texto buscado lo contiene) y el terminal 1 sin sufijo mantiene vivos los links viejos. Un terminal recién abierto se sostiene con un `src<N>=` vacío.
6. **N targets, no filtrado client-side.** `GET /logs` acepta UN `service` y UN `component` (sólo `level` es csv). Techo global `MAX_LOGS_QUERY_TARGETS = 12` **repartido entre los terminales** (`targetBudget`, mínimo 2): con 4 terminales a 12 cada uno serían 48 requests paralelos por refresh. Arriba del techo colapsa a nivel service y, si aún sobra, corta **avisando en la UI**.
7. **Excepción de filtrado client-side, autorizada y documentada en código** (`utils/liveFilter.ts`): el bus sólo filtra por topic, así que nivel/`q`/`regex` se aplican sobre el buffer del vivo. El histórico sigue 100% server-side.
8. **Ancla del rango.** Con preset relativo el `since` se calcula contra el instante de montaje/recarga: es parte de la query key y un valor móvil dispararía refetch infinito. Además es la semántica correcta — el backfill cubre hasta que abriste, de ahí manda el live.
9. **`detachedAt` en vez de `follow`.** Soltar el feed guarda un timestamp y la banda de lectura se filtra por `ts <= detachedAt`, así que **no crece**: el scroll no se mueve bajo el dedo. `follow` es derivado (`detachedAt === null`) — un solo estado en vez de dos que puedan discrepar. El gesto de scroll y el botón de la toolbar escriben el mismo estado. `STICK_EPS = 24` y no los 100px del chat: con filas de 20px, 100px significa que subir cuatro líneas todavía cuenta como "estoy en el fondo".
10. **La pausa es otra cosa que el detach**: congela **todo** el terminal, banda del vivo incluida. Se aplica derivando la vista contra `pausedAt` y no cortando el flush, que es compartido — cortarlo dejaría sin líneas a los otros tres terminales.
11. **`LogsSplitFeed` se monta siempre, aunque no parta.** Si el feed cambiara de posición en el árbol, React lo remontaría y el scroll saltaría al tope del buffer justo cuando el usuario acaba de frenar sobre la línea que quería leer — el bug exacto que el split existe para evitar. Por eso las bandas condicionales rendean `null` en vez de no rendearse.
12. **Hora en ART, comparaciones y export en UTC.** El texto copiado lleva el timestamp completo en ART (lo que el usuario estaba mirando); el dump `.log` y el JSON van en UTC, que es el idioma de la base.
13. **Las columnas y las fracciones del layout persisten en localStorage, no en la URL.** Es preferencia de quien mira, no parte de la vista que se comparte: un link a una línea de ERROR tiene que abrirse igual para todos. Las fracciones se guardan **como fracciones, no en píxeles** — un valor en px queda mal apenas cambia el tamaño de la ventana. `/logs` y el drawer de Infraestructura comparten el mismo `tableId` a propósito: es la misma consola.
14. **Se dio de baja `LogLineModal`.** `container`, `stream` y `lineno` pasaron a columnas apagadas por default y el registro crudo se copia con `Ctrl+Shift+C`. Consecuencia aceptada: los deep-links `?line=<id>` ya no abren nada (siguen abriendo la consola).
15. **Las dos vistas del multiplexor usan el `ViewModeSwitch` compartido** (`?ui=stack|grid`, seed desde `mcp-panel:view-mode:logs-panes`), extendido por `options` (OCP) en vez de forkeado. Se rendea siempre que esté disponible, incluso con un solo terminal: con uno las dos vistas se ven igual y así no hay un control que aparezca y desaparezca.
16. **`stack` es el default y no `grid`.** Una línea de log es ancha, no alta: partir el ancho a la mitad es la operación más cara que se le puede hacer a esta pantalla, así que es opt-in.
17. **Los separadores son pistas del grid, no elementos `absolute`.** Un `absolute` con voladizo lo recorta cualquier ancestro con `overflow` distinto de `visible` (trampa K); una pista de 6px no tiene nada que recortar. Las pistas de los terminales van en `minmax(0, Xfr)` y no en `Xfr`: el mínimo automático de una pista es su `min-content`, así que la fila de columnas fijas del feed ensanchaba la celda por encima de su fracción y el segundo terminal se derramaba fuera de la Card. Por lo mismo, toda la cadena de flex-column del terminal lleva `min-w-0` además de `min-h-0`.
18. **En la grilla hay una sola división vertical para las dos filas.** Con cuatro terminales se dibujan **dos** separadores verticales (uno por fila) que escriben la misma fracción: cruzar uno solo con el horizontal los dejaría superpuestos en el centro peleándose el hit-testing, y dos divisiones distintas harían leer la grilla como cuatro paneles sueltos. Con tres, el de abajo ocupa el ancho entero y el vertical mueve sólo la fila de arriba.
19. **Header de página de una línea.** El resto del panel usa `h1` + párrafo; acá el alto es el recurso escaso y el párrafo no aporta nada después de la primera visita. Excepción consciente a la consistencia del panel.
20. **El foco de terminal se toma con `mousedown` en fase de captura**: hay que ganarle al `click` de la fila (que selecciona) y a los botones de la toolbar, que si no tendrían que avisar cada uno. Cerrar un terminal **renumera** los que siguen y recalcula foco y zoom ahí mismo, en vez de dejarlos apuntando a algo que ya no existe.

## Edge cases

- `LogSourceTree` — catálogo vacío (`count === 0`): no es un error, es "todavía no llegó ningún log"; el copy lo explica. Entorno sin fuentes: se rendea igual con su explicación (`prod` todavía no ingesta).
- `LogsWorkspace` — la unión puede pasar el techo de 50 topics: el aviso vive **arriba**, donde se calcula la unión, porque el techo es del bus y no de un terminal. El de "colapsé a nivel service" se queda en el terminal, que es donde corresponde.
- **Ring compartido y pausa larga**: con tráfico alto, el ring de 5.000 puede comerse por el lado viejo líneas que un terminal pausado estaba mirando. Es inherente al buffer único que hace posible el multi-pane; el mecanismo real para leer un tramo viejo es el detach.
- `logsWsClient` — `intentionalClose`: el handler de `close` corre asincrónico; sin el flag, el reset del `disconnect()` haría que un unmount programe una reconexión. 4400/4401/4403 son terminales y no reintentan; 4408 lo cubre el timeout de auth del propio cliente. Tras 2 intentos sin haber llegado nunca a `ready` queda en `unavailable` y corta el loop, con el histórico intacto.
- `LogsFeed` — agregar contenido abajo **no** dispara `scroll`, así que "estoy en el fondo" también se recalcula cuando cambia `items.length`; si no, el FAB no aparecería nunca con el feed desenganchado y quieto.
- `LogsFeed` — el catálogo de columnas puede crecer: `getStoredVisibility` mergea el storage sobre los defaults, así que una columna nueva aparece con su default aunque el usuario ya tenga preferencia guardada.
- `paneState` — `zoom`/`focus` que apuntan a un terminal inexistente (link viejo, terminal cerrado) se clampean al leer la URL: si no, la consola quedaría maximizada en la nada.
- `serializeFilters` — `parseLogKey` devuelve `null` para cualquier key que no tenga 4 segmentos; los consumidores filtran con `filter(Boolean)`.
- `liveFilter` — un `regex` inválido no filtra nada (el POSIX del server y el de JS no son el mismo dialecto): se muestra de más antes que esconder, y el error real del server ya aparece con `ApiErrorMessage`.
- `layoutStorage` — JSON corrupto o de otra versión cae a los defaults en vez de romper la página.
- `InfraLogsDrawerBody` — slug ausente del catálogo: explica por qué (un FE recién deployado no aparece hasta que alguien le pegue) y ofrece abrir la consola completa igual.

## Live tail — estado del bus

**El bus funciona y ya estaba bien configurado.** Verificado en la fase 1 del #2249 en dev contra el bus real: la consola levanta con `En vivo · 16 fuentes` y las líneas entran solas.

**El diagnóstico del #2231 era incorrecto y quedó desmentido.** Aquellas dos pasadas concluyeron "el nginx no rutea `/ws`" a partir de un probe externo contra el host público que devolvía 200 `text/html` primero y 404 después; el `location` ya estaba puesto y el bus ya respondía. No hubo ningún cambio de infra que esperar — **la conclusión estaba mal, no la configuración**. Queda anotado porque durante dos sesiones se dio por bloqueante algo que no lo era, y el costo fue armar un bus falso para validar el cliente.

Lecciones del probe, que es donde estuvo el error:

- **Probar con un cliente WS real, no con curl.** Cloudflare corta `curl` con 403 `error code: 1010` por User-Agent, y sobre HTTP/2 (que CF negocia por default) el mecanismo `Upgrade:` ni existe, así que da un 404 engañoso. Con curl hay que forzar `--http1.1`.
- **Antes de acusar a la infra, probá desde el dev server.** El camino que importa es el que usa la app; un probe externo que falla no prueba que el `location` no exista, y fue exactamente lo que pasó acá.
- **El `location` del nginx es `= /ws` (match exacto), no `/ws`.** El prefijo capturaría `/ws/chat` y lo mandaría al `:8765` en vez del supervisor `:8770`, rompiendo el chat.
- **El bearer viaja en el primer frame del protocolo, no en headers** — el browser no puede setear headers en el handshake. Si el middleware de bearer deja de exceptuar `/ws`, el síntoma es un 401.
- **El cliente está verificado 11/11** contra un bus falso que implementa el `EndpointDoc` frame por frame (auth con timeout, 4400/4401/4403/4408, `subscribed` como set completo, globs, techo de 50, `lag`, `pong`, backoff `1·2·4·8·16·30s`, "Reconectar ahora"). Si el live tail no anda, el problema no es el cliente.

**En localhost** el MCP escucha en `localhost:8765` del host y no está publicado: con un túnel (`ssh -N -L 8765:localhost:8765 <user>@<host>`) más `VITE_DEV_WS_TARGET=http://localhost:8765` (el dev server proxea, mismo origin) o `VITE_MCP_WS_URL=ws://localhost:8765/ws` (derecho al túnel). Las dos están en `.env.example`. El proxy de dev declara **`/ws/chat` antes que `/ws`**: `http-proxy` matchea por orden de inserción, no por prefijo más largo como nginx.

## Pendientes / TODOs

- **Nota #681**: alias `@` para `src/` e infra de tests (`vitest`). Candidatos naturales a primer test, todos handlers puros: `selectionRange`, `paneState`, `formatLogLines`, `layoutStorage`, `columnsForWidth`, `effectiveLevels`, `sourceSelection`, `serializeFilters`, `topicsForSelection`, `mergeLogLines`, `liveFilter`.
- **Fila seleccionada a alto variable** — con `wrap` apagado, mostrar completa sólo la fila seleccionada permitiría dejar el windowing prendido siempre. Requiere medirla con `ResizeObserver` y sumarle el alto extra al padding del window.
- **Flush incremental** (filtrar sólo el batch nuevo por terminal en vez de re-filtrar el buffer entero). **No se implementa hasta medirlo**: con 4 terminales el flush re-corre 4 × (filtro sobre 5.000 + merge + `buildFeedItems`) cada 250ms.
- **Túnel SSH end-to-end contra el bus real** — la máquina de desarrollo no tiene acceso SSH al host del MCP; el bus se validó desde el dev server contra el `:8765` ya publicado.
- **Producción sin ingesta** — el selector de entorno ya la contempla; cuando se habilite no hay cambio de código: aparecen fuentes en `by_env.prod`.
