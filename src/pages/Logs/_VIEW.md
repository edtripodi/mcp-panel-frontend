# LogsPage

## Identificación

- **Path**: `src/pages/Logs/`
- **Ruta router**: `/logs` (`App.tsx`), NAV del sidebar con icono `ScrollText` entre Infraestructura y Chat IA.
- **Módulo**: panel raíz (`src/pages/`) — este repo no usa la forma `src/modules/serviceXxx/src/pages/`.
- **Última revisión**: 2026-07-23 · plan MCP **#2231** (Fases 1-7) · sprint #92.

## Propósito

Consola de los logs de runtime de los 9 stacks Django + los FE. Combina el **histórico** (`GET /api/management/logs`, retención 14 días, sin DEBUG) con el **tail en vivo** (`GET /ws`, bus Redis pub/sub donde publica Vector). El árbol de la izquierda sale de `GET /api/management/logs/sources` — el catálogo se llena solo desde la ingesta, así que lista lo que **logueó**, no lo que existe.

El mismo `LogsConsolePanel` se embebe en `/infraestructura` (drawer `logs:<slug>`) para ver, desde el detalle de un service/FE, qué está logueando lo que corre ahora.

## Árbol de archivos

```
src/pages/Logs/
├── LogsPage.tsx                filtros URL + grid 4/8/12 + 2 Cards
├── _VIEW.md                    este archivo
├── types/
│   ├── filters.ts              LogsFiltersState · SourceSelection · LogsViewState · presets
│   ├── logLine.ts              LogLineVM · LogFeedItem · logLineId
│   └── logsWs.ts               frames del contrato · LogsWsStatus · LogsWsState · LogsLagMark
├── utils/
│   ├── serializeFilters.ts     URL ⇄ estado · rango · selección → targets del histórico
│   ├── sourceSelection.ts      álgebra del árbol (coverage, toggle, collapse, stale)
│   ├── topicsForSelection.ts   selección → topics del WS (techo 50, colapso en 2 pasos)
│   ├── mergeLogLines.ts        compareLogTs · merge de targets · juntura backfill↔live
│   ├── liveFilter.ts           filtro client-side autorizado del buffer + matchesSelection
│   ├── levelMeta.ts            paleta única por dominio + normalización de niveles
│   ├── formatLogTime.ts        HH:mm:ss.SSS en ART
│   └── downloadLogs.ts         dump .log del buffer visible
└── components/
    ├── LogsConsolePanel.tsx    ★ AGNÓSTICO — queries + WS adentro; lo usan ambas páginas
    ├── LogSourceTree.tsx       árbol env > kind > slug > componente, checkboxes tri-estado
    ├── LogsFilters.tsx         env · nivel · logger · texto · regex (local + commit)
    ├── LogsTimeRange.tsx       presets 15m/1h/6h/24h/7d + custom (DatePicker minuto)
    ├── LogsToolbar.tsx         vivo · pausa · seguir · wrap · limpiar · descargar · recargar
    ├── LogsFeed.tsx            viewport + windowing propio + filas/dividers/lag
    ├── LogsConnectionChip.tsx  estado del bus + reintento manual
    └── LogLineModal.tsx        detalle de una línea (JSON + CopyButton)
```

Fuera de la carpeta: `src/api/logsClient.ts` (REST), `src/api/logsWsClient.ts` (singleton del bus), `src/lib/config.ts` (`MCP_WS_URL`), `src/pages/Infraestructura/components/InfraLogsDrawerBody.tsx` (embed).

## Estado interno

| State | Dónde | Tipo | Para qué |
|---|---|---|---|
| `sp` (`useSearchParams`) | `LogsPage` | `URLSearchParams` | Única fuente de filtros y view-mode. |
| `state` | `LogsConsolePanel` | `{follow, wrap, paused, hoveredSource, clearedAt, limit, anchorMs}` | UI de la consola, un solo objeto por dominio. |
| `live` | `LogsConsolePanel` | `{lines, lags}` | Ring buffer del vivo (cap 5.000 líneas / 50 lags). |
| `pendingRef` | `LogsConsolePanel` | `useRef<LogsWsPayload[]>` | Acumula fuera de React entre flushes. |
| `pausedRef` | `LogsConsolePanel` | `useRef<boolean>` | Espejo para el `setInterval` de larga vida. |
| `viewport` | `LogsFeed` | `{top, height}` | Windowing. |
| `ui` | `LogSourceTree` | `{collapsedEnvs, expandedSlugs}` | Plegado del árbol. |
| `text` | `LogsFilters` | `{logger, q, regex}` | Estado local de los inputs antes del commit. |

Estado del WS: fuera de React, en el singleton `logsWs`; se lee con `useSyncExternalStore`.

## URL params

| Param | Tipo | Default | Semántica |
|---|---|---|---|
| `env` | `sandbox\|prod\|all` | `sandbox` | Entorno. **Siempre explícito en la URL** — el server asume `sandbox` si falta. |
| `src` | csv | "" | `log_key` / `log_key_pattern` / `logs.<env>.*.*` seleccionados. |
| `level` | csv | "" | `ERROR,WARNING,…` |
| `logger` | string | "" | Dotted path. |
| `q` | string | "" | Substring ILIKE (Input local + commit). |
| `regex` | string | "" | POSIX; 400 `invalid_regex` se muestra con `ApiErrorMessage`. |
| `since` / `until` | ISO-8601 | "" | Sólo con `preset=custom`. |
| `preset` | `15m\|1h\|6h\|24h\|7d\|custom` | `1h` | **View-mode**: fuera de `hasActiveLogsFilters`, sobrevive a "Limpiar filtros". |
| `live` | `0\|1` | `1` | View-mode: enganchar el bus tras el backfill. |
| `line` | string | "" | View-mode: línea abierta en el modal de detalle. |

`filtersToUrl(filters, view)` es el **único escritor** y toma las dos mitades juntas a propósito: construye un `URLSearchParams` nuevo, así que si el view-mode no entrara por parámetro, "Limpiar filtros" se llevaría puesto el preset y la línea abierta.

## Queries / WS

| Hook | Endpoint | Query key | Trigger |
|---|---|---|---|
| `useQuery` | `GET /api/management/logs/sources` | `["getListarFuentesLogs", env]` | Mount de `LogsPage` y del embed (`staleTime` 60s, misma key ⇒ dedup). |
| `useQuery` | `GET /api/management/logs` × N targets | `["getBuscarLogs", {env, targets, …}]` | Cambio de filtros/selección/rango/limit. `placeholderData: keepPreviousData`. |
| `useSyncExternalStore` | `GET /ws` | — | `logsWs` singleton; connect on mount / disconnect on unmount. |

No hay mutations: la consola es de sólo lectura.

## Componentes hijos

### `LogsConsolePanel` ★

`{selection, filters, onPatchFilters, view, onPatchView, variant?, onOpenFullConsole?}`. **Agnóstico al contenedor**: no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni X de cierre. En `/logs` el padre es una `Card`; en `/infraestructura` es el `InfraDetailDrawer`, que ya trae header y X. `variant="embedded"` se lleva los filtros adentro (el drawer no tiene columna lateral) y habilita el CTA "Abrir consola completa".

### `LogSourceTree`

`{data, isLoading, error, envs, selection, onChange}`. Checkboxes tri-estado con `<button role="checkbox" aria-checked="mixed">` — no hay `@heroui/checkbox` declarado en el `package.json`. Target táctil real de 44px en mobile (`h-11 w-11 md:h-4 md:w-4`). El `kind` `unknown` va en su propio grupo con aviso; las fuentes `stale` llevan texto contextual ("Sin reportar hace 42 min"), nunca `-`.

### `LogsFeed`

`{items, wrap, follow, isLoading, emptyLabel, onSelectLine?, selectedId?, hoveredSource?, onHoverSource?}`. Windowing propio sobre filas de alto fijo (`ROW_H = 22`); con `wrap` activo las filas dejan de medir igual, así que se apaga y se rendea la cola del buffer **avisando cuántas líneas quedaron arriba**.

### `LogsFilters` · `LogsTimeRange` · `LogsToolbar` · `LogsConnectionChip` · `LogLineModal`

Filtros server-side con inputs local+commit; rango con presets + custom a nivel minuto; toolbar icon-only con `aria-label` + `AppTooltip variant="action"`; chip de conexión calcado de `ChatConnectionChip`; modal centrado `size="lg"` con header/body/footer y `onClose`.

## Componentes shared usados

`ApiErrorMessage` (único canal de error), `AppTooltip` (`components/ChartTooltipCard`), `CopyButton`, `formatDateTime` (`pages/Plans/utils`), `InfraDetailDrawer` (reusado por el embed, no duplicado), HeroUI `Card`/`Chip`/`Button`/`Input`/`Select`/`Skeleton`/`Modal`/`DatePicker`.

## Decisiones de diseño

1. **Página propia + embed.** La consola necesita el alto del viewport y su propio juego de URL params; como tab de Infraestructura se ahogaría contra los 7 params que esa página ya usa.
2. **Dos stores separados, nunca mezclados**: histórico por TanStack Query, live por ring buffer imperativo del singleton. La consola renderiza `backfill ++ live` con dedup por identidad en la juntura (`logLineId`) — no con una ventana temporal frágil.
3. **Las líneas NO viven en el estado del store WS.** A ~27 ev/s, un `setState` por línea repinta la consola entera. El cliente expone `onEvent()` aparte de `subscribe()`; el panel acumula en un `useRef` y vuelca cada 250 ms (un re-render por tick).
4. **Selección en tres granularidades** (`logs.<env>.*.*` / `…<slug>.*` / `…<slug>.<comp>`) con collapse automático hacia arriba: mantiene la URL corta y baja la cantidad de topics del `subscribe` (techo de 50 por conexión).
5. **`sourceSelection.ts` separado de `topicsForSelection.ts`** (desvío declarado del plan): el árbol necesita el álgebra desde la Fase 2, antes de que exista el live tail, y son dos responsabilidades — QUÉ está seleccionado vs. CÓMO se pide.
6. **N targets, no filtrado client-side.** `GET /logs` acepta UN `service` y UN `component` (sólo `level` es csv). Una selección de N fuentes se resuelve con N requests filtrados server-side y un merge en el cliente. Techo `MAX_LOGS_QUERY_TARGETS = 12`: arriba de eso colapsa a nivel service y, si aún sobra, corta **avisando en la UI**.
7. **Excepción de filtrado client-side, autorizada y documentada en código** (`utils/liveFilter.ts`): el bus sólo filtra por topic, así que `level`/`q`/`regex` se aplican sobre el buffer del vivo. El histórico sigue 100% server-side.
8. **Ancla del rango.** Con preset relativo el `since` se calcula contra el instante de montaje/recarga, no contra `Date.now()` de cada render: el `since` es parte de la query key y un valor móvil dispararía refetch infinito. Además es la semántica correcta — el backfill cubre hasta que abriste, de ahí manda el live.
9. **"Cargar más" por `limit`, no por cursor.** El histórico ordena `ts DESC` y trunca; subir el limit de 200 en 200 (techo 2000, el del endpoint) trae exactamente las más viejas.
10. **"Limpiar" es un corte por timestamp, no un borrado**: lo que llega después sigue entrando y el backfill queda intacto en la cache.
11. **Conexión scoped a la vista** (connect on mount / disconnect on unmount), a diferencia del chat que sobrevive al cambio de ruta: el volumen de logs no justifica mantenerla viva.
12. **Hora en ART, comparaciones y export en UTC.** `formatLogTime` usa `Intl` con `America/Argentina/Buenos_Aires` y agrega los milisegundos a mano; `compareLogTs` compara por valor (`Date.parse`) porque el histórico devuelve `+00:00` y el WS `Z`.

## Edge cases

- `LogSourceTree.tsx` — `data.count === 0`: el catálogo vacío no es un error, es "todavía no llegó ningún log"; el copy lo explica.
- `LogSourceTree.tsx` — entorno sin fuentes: se rendea igual con su explicación (`prod` todavía no ingesta) en vez de desaparecer.
- `logsWsClient.ts` — estado **`unavailable`**: hoy el nginx público no tiene `location /ws`, el handshake vuelve 200 text/html y el browser cierra sin código útil. Tras 2 intentos sin haber llegado nunca a `ready` (`everReady`) se corta el loop y el histórico queda intacto. Cuando el proxy exista se enciende solo — no hay flag que borrar.
- `logsWsClient.ts` — `intentionalClose`: el handler de `close` corre asincrónico; sin el flag, el reset del `disconnect()` haría que un unmount programe una reconexión.
- `logsWsClient.ts` — 4400/4401/4403 son terminales y no reintentan; 4408 lo cubre el timeout de auth del propio cliente.
- `LogsFeed.tsx` — con `wrap` activo el windowing se apaga y se muestra la cola del buffer con aviso explícito de cuántas líneas quedaron arriba.
- `serializeFilters.ts` — `parseLogKey` devuelve `null` para cualquier key que no tenga la forma de 4 segmentos; los consumidores filtran con `filter(Boolean)`.
- `liveFilter.ts` — un `regex` inválido no filtra nada (el POSIX del server y el de JS no son el mismo dialecto): se muestra de más antes que esconder, y el error real del server ya aparece con `ApiErrorMessage`.
- `InfraLogsDrawerBody.tsx` — slug ausente del catálogo: explica por qué (un FE recién deployado no aparece hasta que alguien le pegue) y ofrece abrir la consola completa igual.

## Pendientes / TODOs

- **Nota #681**: alias `@` para `src/` e infra de tests (`vitest`). Candidatos naturales a primer test, todos handlers puros: `sourceSelection`, `serializeFilters`, `topicsForSelection`, `mergeLogLines`, `liveFilter`.
- **`location /ws` en el nginx público** — hablado con Giuliano, sin bug ni FR abiertos por decisión del user. Mientras no exista, sólo se ejercita la rama de degradación del cliente WS.
- **Histograma de volumen por nivel** — chart hand-rolled sobre la ventana consultada. Se dejó afuera para no agregar superficie especulativa antes de usar la consola en serio.
- **Producción sin ingesta** — el selector de entorno ya la contempla; cuando se habilite, no hay cambio de código: aparecen fuentes en `by_env.prod`.
