# LogsPage

## Identificación

- **Path**: `src/pages/Logs/`
- **Ruta router**: `/logs` (`App.tsx`), NAV del sidebar con icono `ScrollText` entre Infraestructura y Chat IA.
- **Módulo**: panel raíz (`src/pages/`) — este repo no usa la forma `src/modules/serviceXxx/src/pages/`.
- **Última revisión**: 2026-07-24 · plan MCP **#2253** (LogsTerminal autónomo con identidad estable por ID + chrome de ventana propio: rename, minimize/max/close por ID) sobre las seis mejoras multiplexor del #2250 (barra de menú por terminal).

## Propósito

Consola de los logs de runtime de los 9 stacks Django + los FE, tratada como **un multiplexor de terminales** (tmux) y no como una página de listado: hasta **4 terminales** simultáneos, cada uno con sus fuentes y sus filtros, apilados o en grilla.

Combina el **histórico** (`GET /api/management/logs`, retención 14 días, sin DEBUG) con el **tail en vivo** (`GET /ws`, bus Redis pub/sub donde publica Vector). El catálogo del menú de contenedores sale de `GET /api/management/logs/sources` — se llena solo desde la ingesta, así que lista lo que **logueó**, no lo que existe.

**La página no tiene filtros propios.** Cada terminal se encuadra solo desde su barra de menú: entorno, contenedores, niveles, logger, búsqueda y ventana. No hay columna lateral ni terminal "enfocado".

El mismo `LogsWorkspace` se embebe en `/infraestructura` (drawer `logs:<slug>`) con **un** terminal, para ver desde el detalle de un service/FE qué está logueando lo que corre ahora.

## Árbol de archivos

```
src/pages/Logs/
├── LogsPage.tsx                URL ⇄ terminales · header · workspace (sin filtros propios)
├── _VIEW.md                    este archivo
├── types/
│   ├── filters.ts              LogsFiltersState (todo por terminal) · LogsViewState · presets
│   ├── terminal.ts             TerminalId · TerminalIdentity (id + name + minimized + filters)
│   ├── logLine.ts              LogLineVM · LogFeedItem · logLineId
│   └── logsWs.ts               frames del contrato · LogsWsStatus · LogsWsState · LogsLagMark
├── utils/
│   ├── paneState.ts            URL ⇄ N terminales (**keyed por ID** + migración legacy)
│   ├── terminalIdentity.ts     nextTerminalId (a..z, aa..zz) · defaultTerminalName
│   ├── serializeFilters.ts     params del server · rango · selección → targets del histórico
│   ├── sourceSelection.ts      álgebra del árbol (coverage, toggle, collapse, stale)
│   ├── topicsForSelection.ts   selección → topics del WS (techo 50, colapso en 2 pasos)
│   ├── mergeLogLines.ts        compareLogTs · merge de targets · juntura backfill↔live
│   ├── liveFilter.ts           filtro client-side autorizado del buffer + matchesSelection
│   ├── selectionRange.ts       {anchorId, focusId} → rango derivado de líneas
│   ├── formatLogLines.ts       formateo compartido copia ↔ descarga (texto y JSON)
│   ├── levelMeta.ts            paleta única por dominio · letra por nivel · normalización
│   ├── sourceColor.ts          hash estable slug → token (prefijo estilo kubectl --prefix)
│   ├── layoutStorage.ts        fracciones del layout en localStorage
│   ├── feedZoom.ts             niveles de zoom del feed (texto + fila + anchos)
│   ├── formatLogTime.ts        HH:mm:ss.SSS en ART (entero y en piezas)
│   ├── logColumns.ts           specs, anchos MEDIDOS y recorte por ancho del terminal
│   └── downloadLogs.ts         dump .log del buffer visible
└── components/
    ├── LogsWorkspace.tsx      ★ dueño del bus: conexión, ring buffer, flush, unión de topics
    ├── LogsPaneGrid.tsx        layout apilado | grilla + visibles/minimizados + separadores
    ├── LogsTerminal/          ★ UN terminal autónomo (identidad por ID + chrome de ventana)
    │   ├── LogsTerminal.tsx   ★ el terminal en sí (ex-LogsConsolePanel), agnóstico al contenedor
    │   ├── LogsTerminalWindowBar.tsx  chrome 24px: [<id>] · nombre · drag · — □ ×
    │   ├── LogsTerminalName.tsx       nombre editable, F2/doble-click → input
    │   ├── LogsTerminalContextMenu.tsx  click-derecho: aplicar rango a otros terminales
    │   └── _VIEW.md            contrato del submódulo
    ├── LogsFilterBar.tsx      ★ barra de menú del terminal: los 4 menús + buscador + rango
    ├── LogsMenuBar.tsx         primitivas de barra de menú de escritorio (cascada, hover)
    ├── LogsSourcesMenu.tsx     catálogo como cascada de submenús + "Seleccionar todos"
    ├── LogsPreferencesMenu.tsx contenido del menú Preferencias (lo que eran icon buttons)
    ├── LogsSplitFeed.tsx       banda congelada arriba / tail en vivo abajo + separador
    ├── LogsStatusBar.tsx       status line de 20px al pie del terminal
    ├── ResizeHandle.tsx        separador arrastrable, `horizontal | vertical`, sin librería
    ├── LogsFeed.tsx            viewport + windowing propio + selección por rango
    ├── LogsEnvTabs.tsx         3 tabs de entorno (lo usa el embed, no la barra)
    ├── LogsToolbar.tsx         los dos controles que NO van al menú: vivo y pausa
    └── LogsConnectionChip.tsx  estado del bus + reintento manual (vive en la status bar)
```

Fuera de la carpeta: `src/api/logsClient.ts` (REST), `src/api/logsWsClient.ts` (singleton del bus), `src/lib/config.ts` (`MCP_WS_URL`), `src/components/ViewModeSwitch.tsx` (switch Apilada|Grilla, compartido), `src/components/SelectorRangoHoras/` (selector de ventana, compartido), `src/pages/Infraestructura/components/InfraLogsDrawerBody.tsx` (embed).

## Identidad de terminales (#2253)

Desde el #2253 cada terminal es una **entidad con ID estable**, no una posición. La identidad vive en `TerminalIdentity { id, name, minimized, filters }` (ver `types/terminal.ts`) y sobrevive al reordenar: `React key={id}` garantiza que la instancia de `LogsTerminal` no se remonte al cambiar de slot, así el `useState<ConsoleState>` interno (histórico cargado, `pausedAt`, selección de líneas, corte de "limpiar") viaja con el contenido.

### Contrato de identidad

- **`TerminalId`** = string corto (`a`, `b`, `c`, …, `z`, `aa`, `ab`, …), generado por `nextTerminalId(existing)`. **No se recicla dentro de la misma sesión de URL**: si cerrás `c` y creás uno nuevo, entra como `d`. Evita que un link `zoom=c` compartido reabra un terminal reciclado que no era el original. Al recargar la página el pool arranca de cero.
- **`name`** — editable desde la barra de ventana (`LogsTerminalName`). Vacío ⇒ **default derivado** en render (`Terminal N` con la posición actual): al reordenar renumera solo. Un nombre custom **no se toca** al mover.
- **`minimized`** — estado propio del terminal, ortogonal al zoom. Ver §"Chrome de ventana".
- **`filters`** — los mismos de siempre (`LogsFiltersState`), indexados en la URL por ID.

### Chrome de ventana (`LogsTerminalWindowBar`)

Barra de 24px arriba de cada terminal. Muestra a la izquierda el **ID estable** entre corchetes (`[a]`, `[b]`, …) — se mantiene fijo aunque el terminal se reordene, y es el mismo identificador que expone el menú contextual del click derecho para elegir a qué terminal aplicar un rango. La posición visible (`[N]`) que antes vivía a la izquierda se sacó del todo (también de la `LogsFilterBar`): mezclaba dos ejes distintos (posición vs identidad) y el ID estable era lo que faltaba. A la derecha las **tres acciones canónicas de una ventana**:

- **`—`** minimize/restore. Set/unset del flag `minimized` en la URL.
- **`□`/`▭`** maximize/restore. Toggle del `view.zoom` al `id` de este terminal.
- **`×`** close. Deshabilitado si es único terminal (tooltip explica).

El drag para reordenar arranca **desde la zona draggable de la barra** (entre el nombre y los botones), no desde el `[N]` de la filter bar (que queda como label puro). Es la convención de escritorio y evita cruzarse con clicks para abrir menús. Payload = `id`; el drop lo cachea el outer container del terminal, no la barra (dos handlers dispararían `movePane` doble).

Doble-click en el fondo de la barra hace toggle del zoom (patrón de titlebar nativo). El nombre y los botones `stopPropagation` para no gatillar zoom por accidente.

**Foco visual**: cuando `isActive`, la barra pinta `bg-primary-50 border-primary`. El borde del outer container ya NO marca active (evita doble señal); sólo pinta `border-dashed` al recibir un drop.

**En el embed** (`variant="embedded"` del drawer de infra) la barra NO se rendea: el drawer ya trae header y X, la chrome sería redundante.

### `LogsTerminal` = un terminal autónomo

`components/LogsTerminal/LogsTerminal.tsx` (ex-`LogsConsolePanel`) es el terminal en sí. Recibe `id`, `index`, `name`, `filters`, y todos los callbacks; **cada instancia tiene su propio `useState<ConsoleState>` y sus propios `useEffect`** → aislamiento por diseño. Ningún context, ningún event bus interno. Un `patch({pausedAt: …})` de un terminal no afecta al otro.

Cuando `minimized || isCollapsed` (`reducedToChrome`), el componente rendea **sólo la WindowBar**. El resto del árbol (filter bar, feed, status bar) queda condicional pero el componente **sigue montado** — el `ConsoleState` interno sobrevive intacto al toggle de minimize/restore.

Ver `components/LogsTerminal/_VIEW.md` para el contrato completo del submódulo.

## Anatomía de un terminal

```
┌ [1] Prod errors                                        — □ ×    ┐  window bar (#2253)
├─────────────────────────────────────────────────────────────────┤
│ [1] Entorno▾ Contenedores▾ Niveles▾ Logger▾ [buscar] 🕐  ((•))⏸│  barra menú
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

La **window bar** (24px, #2253) tiene el nombre editable a la izquierda y minimize/max/close a la derecha; es también el handle del drag para reordenar. La **barra de menú** dice qué mira el terminal y deja cambiarlo sin salir de él; la **status bar** (20px) se llevó lo que antes eran dos bandas horizontales enteras: contadores, ventana, nivel, estado de la conexión y el botón de "cargar 200 más viejas".

## La barra de menú del terminal

Tiene la forma de una **barra de menú de aplicación de escritorio** (Archivo / Editar / Ver…), con los estilos del panel: títulos que despliegan, submenús en cascada y la casilla de cada ítem alineada en su columna.

```
[1]  Entorno sandbox │ Contenedores gotita │ Niveles sin debug │ Logger │ Preferencias │ [Texto▾ buscar…] 🕐 6 horas │ ((•)) ⏸
```

| Menú | Qué tiene |
|---|---|
| **Entorno** | `Todos` · `Sandbox` · `Producción`. Excluyentes: es el eje que particiona topics y particiones en el contrato, así que se comportan como radios. |
| **Contenedores** | El catálogo en cascada `entorno > kind > proyecto > componente`, con **"Seleccionar todos" como primer ítem de cada nivel**. |
| **Niveles** | Los cinco niveles como casillas, "Seleccionar todos" primero. DEBUG es **una opción más** — viene destildado, sin ceremonia. |
| **Logger** | Todos los loggers de la ventana, ordenados por frecuencia, con "Todos los loggers" para limpiar. |
| **Preferencias** | Seguir el final · Envolver mensajes largos · **Zoom del feed** (submenú) · Columnas (submenú) · Recargar · Vaciar · Descargar `.log` · Atajos de teclado… (**Maximizar y Cerrar viven en la window bar** desde el #2253 — duplicarlas en el menú confundía sobre cuál era la fuente de verdad). |

**Qué queda afuera del menú y por qué**: **el tail en vivo y la pausa** siguen siendo botones. Son los dos controles que se tocan en el medio de una sesión —"pará que quiero leer esto"— y esconderlos detrás de dos clicks los volvería inútiles; el resto son ajustes que se eligen una vez y se olvidan, que es exactamente lo que va en un menú. El botón de copiar también queda afuera, pero por otro motivo: aparece sólo cuando hay líneas seleccionadas, así que es contextual y no una opción.

Afuera de los menús, porque no se navegan sino que se ajustan: el **buscador** (texto/regex con `SearchModeSelector`, commit en Enter/blur) y el **selector de ventana** icon-only, con la ventana elegida **escrita al lado** (`6 horas`, o las dos fechas si el rango es a medida) — si no, saber qué se está mirando exige abrir el popover o esperar el tooltip.

**Tres reglas hacen que se sienta nativa** y están en `LogsMenuBar.tsx`, no en cada consumidor:

1. Un solo menú abierto a la vez.
2. Con la barra abierta, **pasar el mouse por otro título lo abre** — sin click. Es lo que separa una barra de menú de una fila de botones. Sin ningún menú abierto el hover no hace nada: si no, la barra se dispararía sola al pasar el mouse camino a otro control.
3. Los submenús se abren al hover de su fila y viven **dentro** de ella, así que el mouse puede cruzar de la fila al submenú sin que se cierre.

**Por qué a mano y no con HeroUI**: `Dropdown` no encadena submenús y `Popover` no sabe posicionar un submenú contra su fila.

**Los paneles se portalizan al `body` y se posicionan con `position: fixed` contra el rect de su trigger.** No es preferencia: la barra vive dentro de un terminal, que vive dentro de un `CardBody` con `overflow-hidden`, así que un panel `absolute` **se abre, existe en el DOM y no se ve** — queda recortado en el borde de la Card (trampa K del CLAUDE.md §12). Es el bug con el que salió la primera versión: verificar que el nodo exista no es verificar que se vea; hay que preguntarle a `elementFromPoint` si el panel está realmente ahí. Consecuencia: el cierre por click afuera ya no puede preguntar sólo por el contenedor de la barra —los paneles dejaron de ser sus descendientes— y reconoce además cualquier `[data-logs-menu]`.

**El doble click en "Seleccionar todos" baja la selección a los descendientes** uno por uno en vez de usar el comodín del nivel. El resultado visible es el mismo —un `logs.<env>.<slug>.*` ya cubre a sus componentes— pero deja la selección explícita, que es lo que querés cuando después vas a destildar dos componentes sueltos. El click simple marca con **el comodín más alto que cubra el conjunto**: el techo del bus son 50 topics por conexión, así que la granularidad se paga en canales.

**Logger — de dónde sale la lista.** El MCP no expone endpoint de loggers (`/logs/sources` llega hasta `(env, kind, slug, component)`), así que se deriva de una **muestra** de 500 líneas de las fuentes elegidas, ordenada por frecuencia. La query no manda `logger`/`level`/`q`/`regex`: el menú ofrece todos los de la ventana, no sólo los que sobreviven al filtro actual — si no, elegir uno colapsaría la lista a ese mismo. **El panel se monta sólo mientras el menú está abierto**, así que ese muestreo no se dispara hasta que alguien va a elegir un logger (con cuatro terminales, eran cuatro requests por carga que nadie pidió).

**`SelectorRangoHoras`** (compartido, hermano de `SelectorRangoFechas`): presets `15m/1h/6h/24h/7d` + `custom`, con el editor del rango **abierto** (`RangeCalendar` + dos `TimeInput` + "Aceptar") en vez de un `DateRangePicker` colapsado — ahorra el click y evita que el overlay del calendario tape el botón. El preset es **controlado** y `onChange` emite preset + rango juntos, porque con preset relativo los timestamps van vacíos y la ventana se resuelve contra el ancla del terminal (`resolveLogsRange`).

## Zoom del feed

Cuatro niveles por terminal (`Muy compacto` 10px · `Compacto` 11px, el default · `Normal` 12px · `Grande` 13px). Con cuatro terminales abiertos, el que estás mirando de cerca puede ir grande y los otros tres compactos.

**Cada nivel declara los tres números juntos** (`utils/feedZoom.ts`) y no hay forma de tocar uno sin los otros, porque el feed se rompe de dos maneras distintas: si la letra crece y la fila no, el contenido se derrama y la cuenta del windowing (`items.length * ROW_H`) deja de cerrar; si crece la fila pero no las columnas de ancho fijo, el timestamp wrapea —el bug histórico de `w-[86px]`— y estira la fila igual. Por eso los anchos pasaron de clases Tailwind a **píxeles calculados**: `LOG_COLUMN_PX` los tiene medidos a 11px y `logColumnWidth` los escala por el factor del nivel. Para una fuente monoespaciada el ancho es lineal con el tamaño, así que el factor es exacto y no una estimación.

## Qué se guarda entre sesiones

| Storage | Qué |
|---|---|
| `mcp-panel:logs:layout` | Fracciones del layout: `split`, `stackRows[]`, `gridCol`, `gridRow`. |
| `mcp-panel:cols:logs-feed` | Columnas del feed (compartido con el embed: es la misma consola). |
| `mcp-panel:view-mode:logs-panes` | Apilada o grilla. |
| `mcp-panel:logs:shortcuts` | Bindings del usuario para los atajos de teclado del workspace. |

**Los filtros de cada terminal NO se persisten** — sólo viven en la URL. Un `/logs` pelado abre un terminal vacío listo para configurar; para volver a una vista específica, se comparte o pega el link entero. Perpetuar los filtros pasados hacía que abrir la consola trajera lo último que uno estaba investigando en vez de un lienzo limpio, y no había forma de "olvidar" un filtro sin ir a limpiar localStorage a mano.

## Nada seleccionado ⇒ nada que mostrar

Hasta el #2249 una lista vacía significaba "todas": cómodo hasta que abrís cuatro terminales y tres te muestran el entorno entero porque todavía no los configuraste. Desde el **#2250** vacío significa **"todavía no elegiste"**, en fuentes y en niveles por igual:

- Sin contenedores o sin niveles el terminal **no pide nada** (ni query del histórico ni topics del bus) y el feed dice qué falta elegir.
- El histórico que ya había cargado **se suelta**: `keepPreviousData` sostiene la última respuesta para que cambiar un filtro no parpadee en blanco, pero cuando el terminal deja de tener algo que pedir, seguir mostrando las líneas de antes sería mentir.
- **`level` ausente y `level=` vacío significan cosas distintas**: ausente cae al default (todos menos DEBUG), vacío es "destildé todo". Sin esa distinción, cada link viejo sin `?level=` se abriría en blanco.

## Estado, URL y persistencia

| Dónde | Qué |
|---|---|
| **URL global** | `panes=a,b,c` (**orden posicional**) · `live` (la conexión al bus es una sola) · `ui` (layout) · `zoom` (`TerminalId | ""`) · `min=a,c` (CSV de minimizados). |
| **URL por terminal** | `env:<id>`, `preset:<id>`, `since:<id>`, `until:<id>`, `src:<id>`, `level:<id>`, `logger:<id>`, `q:<id>`, `regex:<id>`, `fs:<id>` (zoom del feed), `name:<id>` (sólo si el usuario lo cambió). Separador `:` — URL-safe, legible, y no colisiona con nada del schema legacy (`env`, `env2`, …). |
| **Migración legacy** | Un link viejo (`env=sandbox&src=…&level=INFO`) sigue abriendo la misma vista: `logsStateFromUrl` detecta ausencia de `panes=` + presencia de params sufijados y asigna IDs posicionales `a`..`d`; la URL se reescribe al schema nuevo apenas `LogsPage` corre el próximo `writeState`. |
| **localStorage** | `mcp-panel:cols:logs-feed` (columnas) · `mcp-panel:view-mode:logs-panes` (apilada/grilla) · `mcp-panel:logs:layout` = `{split, stackRows[], gridCol, gridRow}` |
| **`LogsWorkspace`** | ring buffer del vivo + lags + `pendingRef` + fracciones del layout + **`activePane: TerminalId | null`** (foco, sesión) |
| **`LogsTerminal`** | `detachedAt`, `pausedAt`, `wrap`, `{anchorId, focusId}`, `clearedAt`, `limit`, `anchorMs`, `hoveredSource` (por instancia — viaja con `key={id}` al reordenar) |
| **`LogsTerminalName`** | `editing: bool`, `draft: string` |
| **`LogsFeed`** | `viewport {top, height, width}`, `atBottom` |
| **`LogsFilterBar`** | qué menú está abierto + `{search}` local y `mode` (texto/regex) del buscador |
| **`LogsMenuBar`** | qué submenú está abierto, por fila |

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

### `LogsTerminal` ★ — un terminal autónomo

**Identidad por `id`, posición por `index`** (#2253). Vive en el submódulo `components/LogsTerminal/`; ver su `_VIEW.md` para el contrato completo. Rendea la window bar (chrome), la filter bar, el feed y la status bar. **Agnóstico al contenedor**: no rendea `Card`, `Modal`, `Drawer`, `<h1>`. En `/logs` el padre es una `Card`; en `/infraestructura` es el `InfraDetailDrawer`, que ya trae header y X — allí `showWindowBar={false}` esconde la chrome (redundante con el drawer).

Conserva su `useQuery` del histórico, su toolbar y su selección de líneas; recibe `liveLines`/`lags` por props. **Colapsado (por zoom de otro) o minimizado (por elección propia) sigue montado** — el `ConsoleState` interno (histórico cargado, `pausedAt`, selección, corte de "limpiar") sobrevive al toggle porque `key={id}` no cambia.

`variant="embedded"` habilita el CTA "Abrir consola completa" (sólo tiene sentido en el drawer).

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

Por eso viene **destildado por default** (`DEFAULT_LOG_LEVELS` = todos menos DEBUG): con DEBUG prendido el tail en vivo del sandbox es ilegible. Pero es **una opción más del menú Niveles** — el botón `DBG` aparte del #2249 se dio de baja junto con el view-mode `?debug=`, que era un segundo lugar donde vivía la misma decisión.

## Responsive

- **`md` y arriba**: la consola ocupa el ancho entero; cada terminal lleva su barra de menú.
- **Debajo de `md`**: la **grilla cae a apilado por derivación** — el `?ui=grid` queda intacto y vuelve solo al girar el teléfono o al abrir el link en una pantalla grande. Partir 375px en dos daría dos terminales de 185px. El switch de layout no se ofrece ahí: un control que no puede cambiar nada es peor que no tenerlo.
- El breakpoint se lee con `useSyncExternalStore` + `matchMedia`, no con un `useEffect` de sincronización.
- Los ítems de menú mantienen `min-h-11` en mobile (target táctil) y bajan a `md:min-h-7`.

## Componentes shared usados

`ApiErrorMessage` (único canal de error), `AppTooltip` (`components/ChartTooltipCard`), `CopyButton`, `TableColumnsMenu` + `lib/tableColumns`, `ViewModeSwitch` (extendido por `options`), `SelectorRangoHoras`, `SearchModeSelector`, `formatDateTime` (`pages/Plans/utils`), `InfraDetailDrawer` (reusado por el embed, no duplicado), HeroUI `Card`/`Chip`/`Button`/`Input`/`Select`/`Autocomplete`/`Skeleton`/`Drawer`.

## Decisiones de diseño

1. **Página propia + embed.** La consola necesita el alto del viewport y su propio juego de URL params; como tab de Infraestructura se ahogaría contra los 7 params que esa página ya usa.
2. **Dos stores separados, nunca mezclados**: histórico por TanStack Query, live por ring buffer imperativo. Se renderiza `backfill ++ live` con dedup por identidad en la juntura (`logLineId`), no con una ventana temporal frágil.
3. **Las líneas NO viven en el estado del store WS.** A ~27 ev/s un `setState` por línea repinta la consola entera: se acumula en un `useRef` y se vuelca cada 250ms.
4. **`env` y ventana son globales; fuentes, nivel, logger y búsqueda son por terminal.** El `env` particiona topics y fuentes en el contrato — cuatro entornos abiertos no significan nada — y la ventana define el ancla del histórico. Todo lo demás sí es por terminal: el caso real es "gotita entero en el 1, sólo los ERROR de boxit_v2 en el 2".
5. **URL keyed por ID con separador `:` desde el #2253** (antes: sufijo numérico posicional). El ID (`a`, `b`, `c`, …) es la identidad estable: al reordenar, el terminal sigue existiendo con el mismo ID aunque cambie de posición. `panes=a,b,c` define el orden posicional; los params van con `env:a`, `src:b`, etc. `logsStateFromUrl` detecta y **migra links viejos** (`env=…&src=…&env2=…`) asignando IDs `a`..`d` posicionales — la URL se reescribe al schema nuevo apenas corre el próximo `writeState`. Legible a ojo, sin problemas de escaping y sin ambigüedad de "quién es este terminal después de moverlo".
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
20. **Cerrar un terminal renumera los que siguen** en el `[N]` visible (`[3]` → `[2]`) pero **no cambia los IDs** de los que quedan — el zoom, el minimize y los links compartidos apuntan al ID y no a la posición, así que sobreviven al cierre de un terminal anterior. `removePane` limpia el zoom sólo si apuntaba al terminal cerrado.
21. **Cada terminal es autónomo — no hay terminal "enfocado"** (#2250). La columna lateral se dio de baja entera: con los filtros adentro de cada barra no queda nada compartido a lo que apuntarle, y con eso se fueron `?tree=`, `?focus=` y el rótulo "editando [N]", que existían sólo para desambiguar a quién le pegaba la columna.
22. **El entorno y la ventana también son de cada terminal** (#2250), revirtiendo la decisión #1 del #2249. El costo es que cada terminal ancla su histórico por separado; la ganancia es poder mirar la última hora de sandbox al lado de las 24h de prod, que es el caso que motivó el pedido.
23. **La copia es timestamp completo + mensaje**, y ya no sigue a las columnas visibles. Es lo que se pega en un ticket: nivel, fuente y logger son ruido cuando lo que mostrás es *qué pasó y cuándo*. Lo que se pierde no se pierde — `Ctrl+Shift+C` copia el registro crudo del server con todos los campos.
24. **`Esc Esc` cierra el terminal con foco**, y el menú lo anuncia en la columna de atajos como cualquier menú de escritorio. El primer `Esc` limpia la selección de líneas si hay algo seleccionado; el segundo dentro de 700ms cierra. La ventana de tiempo es lo que separa "dos veces seguidas" de "dos veces en la sesión".

    **El listener va en `window`, no en el contenedor del terminal.** Con el handler en el contenedor, el evento sólo llegaba si el foco del DOM estaba adentro —o sea, sólo si acababas de clickear una fila— y el atajo anunciado en el menú no hacía nada el resto del tiempo. Es el mismo error de razonamiento que el panel recortado: verificarlo con `element.focus()` explícito confirma el camino feliz y esconde el real.

25. **El terminal con foco se marca con un borde y lo toma el click en cualquier parte** (`onMouseDownCapture`, para ganarle al click de la fila que selecciona y a los botones de la barra). Es lo que responde a `Esc Esc`, así que hay que poder verlo antes de apretar: un atajo destructivo sin destinatario visible es una lotería. Con **un solo terminal no se marca nada** — no hay ambigüedad que resolver y el borde sería ruido permanente. El foco es estado del workspace y no de la URL: quién está parado en qué terminal es de esta sesión, no de la vista que se comparte, y se clampea en render para que cerrar el activo no deje colgado un índice que ya no existe.
26. **El guard anti-arrastre no aplica con `Shift`.** El click de fila se ignora cuando `getSelection()` no está vacío, para no pisar el arrastre de texto nativo; pero con `Shift` el browser **extiende** la selección de texto desde el click anterior, así que ese guard hacía imposible extender el rango de filas. Con `Shift` la intención es explícita: se limpia el texto marcado y se extiende el rango.
27. **Identidad estable por ID, no por posición** (#2253). Cada terminal tiene un `TerminalId` corto (`a`, `b`, …) que vive en la URL y se usa como `React key`. Al reordenar, la instancia de `LogsTerminal` no se remonta y todo el `ConsoleState` interno viaja con el contenido — el histórico cargado, la pausa, la selección de líneas y el corte de "limpiar" sobreviven al arrastre. Los IDs **no se reciclan dentro de la misma sesión** de URL: si cerrás `c`, el próximo terminal es `d`, no un `c` nuevo. Motivo: evitar que un link `zoom=c` compartido en su momento reabra un terminal reciclado que no era el original.

    **El `key` sólo reconcilia dentro de un mismo padre.** Por eso `LogsPaneGrid` en modo grilla pasa **siempre** por `GridLayout`, incluso con un solo terminal (`GRID_CELLS[1]` = una celda única, sin handles). Antes había una rama especial para `count === 1` que colgaba el terminal directo de un `<div>`, y al abrir el segundo la ruta del árbol del primero cambiaba a `<div>/GridLayout/<div>/<div cell>`; el key era el mismo pero el padre no, así que React desmontaba y remontaba el terminal — se perdían el scroll congelado, la selección de líneas, la pausa. Es la contracara de "keys sólo garantizan estabilidad dentro de un padre estable".
28. **`minimized` es propio del terminal, ortogonal al zoom** (#2253). Son dos gestos con dos intents distintos: "congelo esto y trabajo con los otros" (minimize) vs "quiero que esto ocupe toda la pantalla" (zoom). Mezclarlos ya mordió en diseños previos. `setMinimized` saca del zoom si se minimiza el zoomed (mutuamente excluyentes en el mismo terminal), pero un B minimizado coexiste con un A zoomed sin problema.
29. **Chrome de ventana con las tres acciones canónicas** (#2253). `— □ ×` a la derecha de la barra de 24px. El drag para reordenar vive en la zona draggable de esta barra (patrón de escritorio), no en el `[N]` de la filter bar como antes. El nombre editable, el `[N]` posicional y las acciones de ventana quedan **todos juntos en la chrome**: el filter bar sólo mira lo que el terminal muestra, no lo que ES.

## Edge cases

- `LogSourceTree` — catálogo vacío (`count === 0`): no es un error, es "todavía no llegó ningún log"; el copy lo explica. Entorno sin fuentes: se rendea igual con su explicación (`prod` todavía no ingesta).
- `LogsWorkspace` — la unión puede pasar el techo de 50 topics: el aviso vive **arriba**, donde se calcula la unión, porque el techo es del bus y no de un terminal. El de "colapsé a nivel service" se queda en el terminal, que es donde corresponde.
- **Ring compartido y pausa larga**: con tráfico alto, el ring de 5.000 puede comerse por el lado viejo líneas que un terminal pausado estaba mirando. Es inherente al buffer único que hace posible el multi-pane; el mecanismo real para leer un tramo viejo es el detach.
- `logsWsClient` — `intentionalClose`: el handler de `close` corre asincrónico; sin el flag, el reset del `disconnect()` haría que un unmount programe una reconexión. 4400/4401/4403 son terminales y no reintentan; 4408 lo cubre el timeout de auth del propio cliente. Tras 2 intentos sin haber llegado nunca a `ready` queda en `unavailable` y corta el loop, con el histórico intacto.
- `LogsFeed` — agregar contenido abajo **no** dispara `scroll`, así que "estoy en el fondo" también se recalcula cuando cambia `items.length`; si no, el FAB no aparecería nunca con el feed desenganchado y quieto.
- `LogsFeed` — el catálogo de columnas puede crecer: `getStoredVisibility` mergea el storage sobre los defaults, así que una columna nueva aparece con su default aunque el usuario ya tenga preferencia guardada.
- `paneState` — `zoom`/`min` que apuntan a un ID inexistente (link viejo con schema nuevo, terminal cerrado por otra pestaña) se clampean al leer la URL: `zoom` cae a `""`, IDs de `min` que no están en `panes` se ignoran. Además la URL legacy (sufijo numérico) se migra al schema por ID sin perder ningún filtro; ver §"Migración legacy".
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
