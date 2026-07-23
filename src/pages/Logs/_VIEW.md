# LogsPage

## Identificación

- **Path**: `src/pages/Logs/`
- **Ruta router**: `/logs` (`App.tsx`), NAV del sidebar con icono `ScrollText` entre Infraestructura y Chat IA.
- **Módulo**: panel raíz (`src/pages/`) — este repo no usa la forma `src/modules/serviceXxx/src/pages/`.
- **Última revisión**: 2026-07-23 · base `e3f53a8` · plan MCP **#2231** (Fases 1-2).

## Propósito

Consola de los logs de runtime de los 9 stacks Django + los FE. Combina el **histórico** (`GET /api/management/logs`, retención 14 días, sin DEBUG) con el **live tail** (`GET /ws`, bus Redis pub/sub donde publica Vector). El árbol de la izquierda sale de `GET /api/management/logs/sources` — el catálogo se llena solo desde la ingesta, así que lista lo que **logueó**, no lo que existe.

El mismo `LogsConsolePanel` se embebe en `/infraestructura` (drawer `logs:<slug>`) para ver qué está logueando lo que corre ahora.

## Árbol de archivos

```
src/pages/Logs/
├── LogsPage.tsx                filtros URL + grid 4/8/12 + 2 Cards
├── _VIEW.md                    este archivo
├── types/
│   └── filters.ts              LogsFiltersState · SourceSelection · LogsViewState · presets
├── utils/
│   ├── serializeFilters.ts     URL ⇄ estado · rango · selección → targets del histórico
│   └── sourceSelection.ts      álgebra del árbol (coverage, toggle, collapse, stale)
└── components/
    └── LogSourceTree.tsx       árbol env > kind > slug > componente, checkboxes tri-estado
```

Pendientes de fases posteriores: `LogsConsolePanel.tsx`, `LogsFilters.tsx`, `LogsTimeRange.tsx`, `LogsFeed.tsx`, `LogsToolbar.tsx`, `LogsConnectionChip.tsx`, `LogLineModal.tsx`, `utils/{topicsForSelection,mergeLogLines,formatLogTime,levelMeta,downloadLogs}.ts`, `types/{logsWs,logLine}.ts`.

## Estado interno

| State | Tipo | Para qué |
|---|---|---|
| `sp` (`useSearchParams`) | `URLSearchParams` | Única fuente de los filtros y del view-mode. |
| `ui` (`LogSourceTree`) | `{collapsedEnvs, expandedSlugs}` | Plegado del árbol. Local al componente, derivado en render — sin `useEffect` de sincronización. |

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
| `live` | `0\|1` | `1` | View-mode: enganchar el WS tras el backfill. |
| `line` | string | "" | View-mode: línea abierta en el modal de detalle. |

`filtersToUrl(filters, view)` es el **único escritor** de la URL, y toma las dos mitades juntas a propósito: construye un `URLSearchParams` nuevo, así que si el view-mode no entrara por parámetro, "Limpiar filtros" se llevaría puesto el preset y la línea abierta.

## Queries / Mutations

| Hook | Backend | Endpoint | Query key | Trigger |
|---|---|---|---|---|
| `useQuery` | mcp | `GET /api/management/logs/sources` | `["getListarFuentesLogs", env]` | Mount de la página (`staleTime` 60s). Misma key que usa la consola → dedup. |

## Componentes hijos

### `LogSourceTree`

`{data, isLoading, error, envs, selection, onChange}`. Dibuja `tree[env][kind][slug]` con checkboxes tri-estado (`<button role="checkbox" aria-checked="mixed">` — no hay `@heroui/checkbox` en el proyecto). Sin `Card` ni header propios: el contenedor los pone.

- El `kind` `unknown` aparece en su propio grupo con un aviso — significa que Vector mira un container fuera del catálogo.
- Las fuentes `stale` se marcan con texto contextual ("Sin reportar hace 42 min"), nunca `-`.
- El `log_key` viene armado de `/sources` y se usa **tal cual**; el cliente jamás concatena un topic.

## Componentes shared usados

`ApiErrorMessage` (único canal de error), `AppTooltip` (`components/ChartTooltipCard`), `formatDateTime` (`pages/Plans/utils`), HeroUI `Card`/`Chip`/`Skeleton`/`Button`.

## Decisiones de diseño

1. **Página propia + embed.** La consola necesita el alto del viewport y su propio juego de URL params; como tab de Infraestructura se ahogaría contra los 7 params que esa página ya usa.
2. **Dos stores separados**: histórico por TanStack Query, live por ring buffer imperativo del singleton WS. La consola renderiza `backfill ++ live` con dedup en la juntura.
3. **Selección en tres granularidades** (`logs.<env>.*.*` / `…<slug>.*` / `…<slug>.<comp>`), con collapse automático hacia arriba: mantiene la URL corta y, sobre todo, baja la cantidad de topics del `subscribe` (techo de 50 por conexión).
4. **`sourceSelection.ts` separado de `topicsForSelection.ts`** (desvío declarado respecto del plan #2231): el árbol necesita el álgebra desde la Fase 2, antes de que exista el live tail, y son dos responsabilidades — QUÉ está seleccionado vs. CÓMO se pide.
5. **N targets, no filtrado client-side.** `GET /logs` acepta UN `service` y UN `component` (a diferencia de `level`, que sí es csv). Una selección de N fuentes se resuelve con N requests filtrados server-side y un merge en el cliente. Techo `MAX_LOGS_QUERY_TARGETS = 12`: arriba de eso colapsa a nivel service y, si aún sobra, corta **avisando en la UI**.
6. **Ancla del rango.** Con preset relativo el `since` se calcula contra el instante en que la consola se montó/recargó, no contra `Date.now()` de cada render: el `since` es parte de la query key y un valor móvil dispararía refetch infinito. Además es la semántica correcta — el backfill cubre hasta que abriste, de ahí en adelante manda el live.

## Edge cases

- `LogSourceTree.tsx` — `data.count === 0`: el catálogo vacío no es un error, es "todavía no llegó ningún log"; el copy lo explica en vez de mostrar un vacío mudo.
- `LogSourceTree.tsx` — entorno sin fuentes: se rendea igual con su explicación (`prod` todavía no ingesta), en vez de desaparecer del árbol.
- `serializeFilters.ts` — `parseLogKey` devuelve `null` para cualquier key que no tenga la forma de 4 segmentos; los consumidores filtran con `filter(Boolean)`.
- `serializeFilters.ts` — el comodín de entorno en la selección hace que el filtro por `service` no aporte nada: se resuelve con una sola query del entorno entero.

## Pendientes / TODOs

- Plan **#2231** Fases 3-7: histórico, live tail, pulido, embed en Infraestructura, cierre MCP.
- **Nota #681**: alias `@` para `src/` e infra de tests (`vitest`). Candidatos naturales a primer test: `sourceSelection`, `serializeFilters`, y los `mergeLogLines`/`topicsForSelection` de la Fase 4 — todos handlers puros.
- El live tail depende de `location /ws` en el nginx público (hoy no existe: el handshake cae al fallback del SPA). El cliente degrada a `unavailable` y se enciende solo cuando el proxy exista — sin flag que borrar.
