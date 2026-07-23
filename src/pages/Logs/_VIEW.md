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
    ├── LogsFilters.tsx         bloque único: entorno · ventana · nivel · logger · búsqueda
    ├── LogsEnvTabs.tsx         3 tabs de entorno (sandbox | producción | ambos)
    ├── LogsToolbar.tsx         vivo · pausa · seguir · wrap · limpiar · descargar · recargar
    ├── LogsFeed.tsx            viewport + windowing propio + filas/dividers/lag
    ├── LogsConnectionChip.tsx  estado del bus + reintento manual
    └── LogLineModal.tsx        detalle de una línea (JSON + CopyButton)
```

Fuera de la carpeta: `src/api/logsClient.ts` (REST), `src/api/logsWsClient.ts` (singleton del bus), `src/lib/config.ts` (`MCP_WS_URL`), `src/components/SelectorRangoHoras/` (selector de ventana, compartido), `src/pages/Infraestructura/components/InfraLogsDrawerBody.tsx` (embed).

## Layout de la columna de filtros

Los filtros van **arriba** de la columna izquierda y el árbol abajo, con el scroll: los filtros fijan el universo (entorno, ventana, nivel, logger, texto) y el árbol elige dentro de ese universo. Es también el orden en que se lee el estado de la consola sin tener que scrollear hasta el pie.

```
┌ tabs de entorno ─────────────────────────────┐
│  Sandbox  │  Producción  │  Ambos            │
├──────────────────────────────────────────────┤
│ [ Nivel — todos          ▾ ]  [🕐]  [↺]      │   ← una fila
│ [ Texto ▾ | Enter para aplicar             ] │
│ [ Logger — 42 en la ventana                ] │
└──────────────────────────────────────────────┘
```

| Control | Widget | Por qué |
|---|---|---|
| Entorno | **3 tabs** (`LogsEnvTabs`) | Es el eje excluyente del contrato — fuentes, topics y particiones están separadas por env. Merece un control siempre visible, no un desplegable. Mismo lenguaje visual que `InfraStackSubTabs`. |
| Nivel | `Select` multi | Es el único filtro que el server acepta como csv; el multi-select mapea 1:1. |
| Ventana | `SelectorRangoHoras` **icon-only** | Comparte fila con el nivel. El rango vigente se lee en el tooltip y el menú de presets vive en el popover. Ver abajo. |
| Limpiar | Icon button + `AppTooltip variant="action"` | Sin label inline: es una acción secundaria y compite por el ancho de una columna de 3/12. Deshabilitado sin filtros activos, con el tooltip explicando por qué. |
| Búsqueda | `Input` + `SearchModeSelector` (`Texto` / `Regex`) | Ver abajo. |
| Logger | `Autocomplete` con `allowsCustomValue` | **Después** de la búsqueda: se elige sobre lo que ya se está mirando, no antes de mirar. Ver abajo. |

**Densidad**: ningún control lleva `label` ni `description`. En una columna de 3/12 cada label flotante cuesta ~20px de alto y cada description otros ~16px; el placeholder dice lo mismo (`"Nivel — todos"`, `"Logger — 42 en la ventana"`) y el `aria-label` cubre la accesibilidad. Los cuatro controles quedan parejos a 32px. Las tabs mantienen `min-h-11` en mobile (target táctil) y se compactan a `md:min-h-9`.

### `SelectorRangoHoras` (`src/components/SelectorRangoHoras/`)

Hermano de `SelectorRangoFechas`: misma forma (header con label + "Reiniciar", `Select` `size="sm" variant="bordered"` con `renderValue` que muestra el rango literal en modo personalizado, y popover con el picker + "Aceptar") en la unidad que necesita una consola de runtime — minutos y horas en vez de días, semanas y meses. Presets `15m/1h/6h/24h/7d` + `custom` con `DateRangePicker granularity="minute"`.

Tiene además un modo **`iconOnly`** — el que usa `/logs`: un botón con reloj cuyo tooltip muestra la ventana vigente y un popover con los presets.

Las **dos capas son superficies separadas**, igual que en el hermano: el popover del rango personalizado envuelve al de los presets y `abrirCustom` cierra uno antes de abrir el otro con los mismos 150ms de delay. Dibujar el picker adentro del menú de presets hacía crecer el popover y le rompía el layout.

El editor del rango se renderiza **abierto** — `RangeCalendar` + dos `TimeInput` + "Aceptar" en la misma superficie — en vez de un `DateRangePicker` colapsado. Dos razones: ahorra el click de desplegar el calendario, y el calendario del `DateRangePicker` abre en su propio overlay anclado debajo del campo, justo encima del botón "Aceptar". `@heroui/calendar` y `@heroui/date-input` no están declarados en el `package.json` pero son dependencias duras de `@heroui/date-picker` (que sí lo está), con versión fija — mismo caso que `@heroui/checkbox`, ya importado por `CriteriaSearchBar`, `SbxBeFilters` e `IdeaPromoteModal`. El tooltip sobre el trigger usa el patrón del repo (`AppTooltip > <span className="inline-flex"> > PopoverTrigger`), igual que `SwitchWorktreePopover`: sin el `<span>` intermedio, tooltip y popover se pisan los refs.

Dos diferencias con el hermano, ambas deliberadas:

1. **El preset es controlado.** En `SelectorRangoFechas` vive en estado local; acá vive en la URL como view-mode (`?preset=`) y sobrevive a "Limpiar filtros".
2. **`onChange` emite el preset junto con el rango.** Con un preset relativo los dos timestamps van vacíos: la ventana se resuelve contra el ancla del consumidor (`resolveLogsRange`), no se congela en la URL. Sólo `custom` escribe `since`/`until`.

La tabla de ventanas (`RANGO_HORAS_WINDOW_MS`) es la única fuente: `types/filters.ts` re-exporta el alias `LogsRangePreset = RangoHorasKey` en vez de duplicarla.

### Logger — de dónde sale la lista

**El MCP no expone ningún endpoint de loggers.** Los tres endpoints de logs del catálogo son `/logs`, `/logs/ingest` y `/logs/sources`, y `sources` llega hasta `(env, kind, slug, component)` — el logger es un campo de la línea, no una dimensión del catálogo. Así que la lista se deriva de una **muestra de líneas** (`LOGGER_SAMPLE_LIMIT = 500` por target), con los loggers ordenados por frecuencia y su contador al costado.

- La query del catálogo (`["getBuscarLogs", "loggers", …]`, `staleTime` 60s) **no manda** `logger`, `level`, `q` ni `regex`: el desplegable ofrece todos los de la ventana, no sólo los que sobreviven al filtro actual — si no, elegir uno colapsaría la lista a ese mismo.
- Su ancla es propia y se fija al montar: el desplegable no necesita seguir al segundo y un `since` móvil sería una query key nueva por render.
- `allowsCustomValue`: un logger que todavía no apareció en la muestra se puede escribir igual, y el valor activo siempre está en la lista aunque venga de un deep-link a una ventana vieja.

Si en algún momento el backend expone un `/logs/loggers` (distinct por ventana), esto se reemplaza por esa query sin tocar la UI.

### Búsqueda unificada (texto | regex)

Un solo input con el `SearchModeSelector` compartido en el `startContent` (se le agregó el modo `"regex"` al union). El server acepta `q` y `regex` a la vez, pero **el FE manda uno solo**: combinarlos desde un único campo sería mentirle al usuario sobre qué está aplicando. El modo se deriva de cuál de los dos params viene en la URL y se conserva en estado local mientras el input está vacío. Los params de la URL no cambiaron — los links viejos siguen funcionando.

El commit del `Autocomplete` pasa por un `useRef` espejo del texto: dentro de un mismo evento HeroUI dispara `onInputChange` y después `onSelectionChange`, y el segundo handler leería un state todavía sin aplicar. Con el ref, los tres caminos (elegir de la lista, tipear un valor propio, limpiar con la X) commitean el valor correcto.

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
| `text` | `LogsFilters` | `{logger, search}` | Estado local de los inputs antes del commit. |
| `mode` | `LogsFilters` | `SearchMode` | Texto vs. regex del input unificado. |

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
| `useQuery` | `GET /api/management/logs` × N targets (muestra) | `["getBuscarLogs", "loggers", {env, targets, since, until}]` | Catálogo de loggers del desplegable (`staleTime` 60s, sin filtros de texto/nivel). |
| `useSyncExternalStore` | `GET /ws` | — | `logsWs` singleton; connect on mount / disconnect on unmount. |

No hay mutations: la consola es de sólo lectura.

## Componentes hijos

### `LogsConsolePanel` ★

`{selection, filters, onPatchFilters, view, onPatchView, variant?, onOpenFullConsole?}`. **Agnóstico al contenedor**: no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni X de cierre. En `/logs` el padre es una `Card`; en `/infraestructura` es el `InfraDetailDrawer`, que ya trae header y X. `variant="embedded"` se lleva los filtros adentro (el drawer no tiene columna lateral) y habilita el CTA "Abrir consola completa".

### `LogSourceTree`

`{data, isLoading, error, envs, selection, onChange}`. Checkboxes tri-estado con `<button role="checkbox" aria-checked="mixed">` — no hay `@heroui/checkbox` declarado en el `package.json`. Target táctil real de 44px en mobile (`h-11 w-11 md:h-4 md:w-4`). El `kind` `unknown` va en su propio grupo con aviso; las fuentes `stale` llevan texto contextual ("Sin reportar hace 42 min"), nunca `-`.

### `LogsFeed`

`{items, wrap, follow, isLoading, emptyLabel, onSelectLine?, selectedId?, hoveredSource?, onHoverSource?}`. Windowing propio sobre filas de alto fijo (`ROW_H = 22`); con `wrap` activo las filas dejan de medir igual, así que se apaga y se rendea la cola del buffer **avisando cuántas líneas quedaron arriba**.

- **`wrap` viene activado por defecto**: un mensaje cortado esconde justo la parte que importa (el traceback, el payload) y obliga a abrir el detalle.
- **El offset del window se aplica con `padding`, no con `transform`.** Un ancestro transformado crea un containing block y rompe el `position: sticky` del separador de día.
- **Toda fila de alto fijo lleva `overflow-hidden`.** Sin eso, el contenido que no entra en los 22px se derrama sobre la fila siguiente y se lee superpuesto — pasaba con las marcas de `lag`, cuyo texto wrapea en una columna angosta.
- **Las columnas de ancho fijo llevan `whitespace-nowrap` y hay que medirlas, no estimarlas.** La celda de hora era `w-[86px]`, pero `HH:mm:ss.SSS` son 12 caracteres que a `text-xs` de `ui-monospace` miden ~86.4px: el último dígito wrapeaba a una segunda línea, dejaba un dígito huérfano bajo cada timestamp y estiraba la fila a 32px, rompiendo el `ROW_H = 22` del windowing. Quedó en `w-[92px]` + `whitespace-nowrap`. Se ve igual en el histórico, pero sólo se hizo evidente con el volumen de líneas del vivo.
- **El separador de día es `sticky top-0` con superficie opaca** (`bg-content1`): queda anclado mientras se recorren logs de esa fecha y el siguiente lo empuja. Con windowing el divider real puede haber quedado fuera de la ventana montada, así que se inyecta uno **sintético** al principio (`dayAtIndex` busca la línea más cercana hacia arriba) y se descuenta su alto del `paddingTop` para no correr la cuenta del scroll. El divider de "en vivo" **no** es sticky: marca un punto del stream, no un tramo.

### `LogsFilters` · `LogsEnvTabs` · `LogsToolbar` · `LogsConnectionChip` · `LogLineModal`

`LogsFilters` es el bloque único de filtros (entorno, ventana, nivel, logger, búsqueda) y lo montan las dos variantes: en `/logs` arriba de la columna izquierda, en el embed adentro del panel — ver "Layout de la columna de filtros". Toolbar icon-only con `aria-label` + `AppTooltip variant="action"`; chip de conexión calcado de `ChatConnectionChip`; modal centrado `size="lg"` con header/body/footer y `onClose`.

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

## Cómo habilitar el live tail

El histórico funciona hoy sin tocar nada. El **tail en vivo** depende de que `/ws` sea alcanzable, y ahí falta una pieza de infra.

### Estado verificado (2026-07-23, sobre `mcp-admin.indetec.com.ar`)

| Path | Código | Quién atiende |
|---|---|---|
| `/api/management/*` | 401 `application/json` | MCP `:8765` |
| `/mcp/mcp` | 401 `application/json` | MCP `:8765` |
| `/ws/chat` | **101 Switching Protocols** | supervisor `:8770` |
| **`/ws`** | **200 `text/html`** | **fallback del SPA** |
| `/ws/` · `/ws/logs` · `/mcp/ws` · `/events` | 200 `text/html` | fallback del SPA |
| `/api/management/ws` | 401 `application/json` | MCP, ruta inexistente bajo ese prefijo |
| `/brief` | 200 `text/html` | fallback del SPA |

El 401 es la prueba de que esos paths **sí** llegan al MCP (contesta el `BearerAuthMiddleware`). **No hay atajo**: `proxy_pass` preserva el path, así que ningún prefijo ya publicado alcanza el `/ws` del MCP — hace falta el location propio, no hay workaround desde el FE.

Hay que probarlo **con `--http1.1`**: sobre HTTP/2 (Cloudflare negocia h2 por default) el mecanismo `Upgrade:` no existe y `/ws/chat` devuelve un 404 engañoso.

```bash
curl -sI --http1.1 -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  https://mcp-admin.indetec.com.ar/ws
```

El 200 con `text/html` dice que nginx nunca ruteó `/ws` al MCP: si hubiera llegado y el server no soportara WS, el `EndpointDoc` avisa que el síntoma sería un **401** (el handshake cae en el `BearerAuthMiddleware`), no un HTML.

### Lo que falta en el nginx público

`/ws` lo sirve **el mismo proceso** que `/api/management/*` (`mcp_server.management_http.ws`), que escucha en el **puerto 8765** del host — no es el supervisor del chat (`:8770`, otro upstream). Alcanza con un location propio:

```nginx
# Bus de eventos del MCP (live tail de logs). Mismo upstream que
# /api/management/*, que ya está proxeado.
location = /ws {
    proxy_pass http://127.0.0.1:8765;

    proxy_http_version 1.1;
    proxy_set_header Upgrade    $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host       $host;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Conexión long-lived: sin esto nginx la corta a los 60s.
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    proxy_buffering off;
}
```

- **`location = /ws` (match exacto), no `location /ws`.** El prefijo capturaría también `/ws/chat` y lo mandaría al 8765 en vez del supervisor. Con el match exacto no hay forma de pisar el chat.
- **No hace falta tocar `Authorization`**: el bearer viaja en el primer frame del protocolo, no en headers.

Cuando ese bloque exista, la consola se enciende sola: no hay flag ni código que borrar.

### Live tail en localhost

El MCP escucha en `localhost:8765` **del host**, no está publicado. Con un túnel alcanza:

```bash
ssh -N -L 8765:localhost:8765 <user>@<host-del-mcp>
```

Y después una de las dos, según convenga:

| Variable | Efecto |
|---|---|
| `VITE_DEV_WS_TARGET=http://localhost:8765` | El dev server proxea `/ws` al túnel. Mismo origin, sin CORS. |
| `VITE_MCP_WS_URL=ws://localhost:8765/ws` | El cliente va derecho al túnel, sin pasar por el proxy de Vite. |

El proxy de dev declara **`/ws/chat` antes que `/ws`**: `http-proxy` matchea por orden de inserción (no por prefijo más largo, como nginx), así que sin esa entrada explícita apuntar el bus a un túnel se llevaría puesto el chat.

Ambas variables están documentadas en `.env.example`. Sin ninguna, el histórico anda igual y el vivo queda en "sólo histórico".

### Sin túnel — bus falso (2026-07-23)

Como el túnel necesita acceso SSH al host del MCP, el contrato se validó contra un **bus falso** que implementa el `EndpointDoc mcp GET /ws` frame por frame (auth con timeout de 10s, 4400/4401/4403/4408, `subscribed` como set completo, globs, techo de 50 topics, `lag`, `pong`), escuchando en `:8765` para que `VITE_DEV_WS_TARGET=http://localhost:8765` alcance sin tocar nada más. Única dependencia: `websockets`.

**Resultado: 11/11.** Handshake por el proxy (101) · `auth` con el JWT real de la sesión SSO → `ready` · `subscribe` sin selección = `logs.sandbox.*.*` · seleccionar un service produce el diff correcto (`unsubscribe` del anterior + `subscribe` del nuevo) · `subscribed` adoptado como set completo · `ping→pong` cada 25s · lote de render cada 250ms sin lag a 8 ev/s · banda de backpressure ante el frame `lag` · caída del bus ⇒ backoff `1·2·4·8·16·30s` con buffer e histórico intactos · "Reconectar ahora" resetea el contador · bus caído desde el arranque ⇒ `unavailable` tras 2 intentos, sin loop.

También confirmó que el split del proxy dev **no rompe el chat**: con `/ws` apuntando al bus local, `/ws/chat` siguió dando 101 contra el supervisor público.

Los dos scripts (`mock_bus.py` y una sonda headless que replica la secuencia del cliente) no están en el repo todavía — si se hacen permanentes, van a `tools/`.

## Pendientes / TODOs

- **Nota #681**: alias `@` para `src/` e infra de tests (`vitest`). Candidatos naturales a primer test, todos handlers puros: `sourceSelection`, `serializeFilters`, `topicsForSelection`, `mergeLogLines`, `liveFilter`.
- **`location = /ws` en el nginx público** — sigue faltando (verificado 2026-07-23; ver "Cómo habilitar el live tail"). Es el único bloqueante del live tail; **el cliente ya está verificado 11/11 contra el bus falso**, así que cuando el bloque exista se enciende solo. Sin bug ni FR abiertos por decisión del user (registrado en la nota #685).
- **Túnel SSH end-to-end contra el bus real** — único tramo del circuito sin verificar: la máquina de desarrollo no tiene el `<user>@<host-del-mcp>` ni acceso SSH configurado.
- **Histograma de volumen por nivel** — chart hand-rolled sobre la ventana consultada. Se dejó afuera para no agregar superficie especulativa antes de usar la consola en serio.
- **Producción sin ingesta** — el selector de entorno ya la contempla; cuando se habilite, no hay cambio de código: aparecen fuentes en `by_env.prod`.
