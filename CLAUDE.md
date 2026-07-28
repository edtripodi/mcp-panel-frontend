# mcp-panel-frontend — Frontend Agent (delegado)

> Este archivo es un **adapter delgado**: la source of truth de las reglas vive en los
> agents cross-proyecto en `~/.claude/claude-agents/`. Consultalos antes de tocar código no trivial.
>
> Última edición: 2026-07-27 · Formato: delegado (experimento)

---

## ⚠ El panel corre en MODO LOCAL (desconectado)

Desde 2026-07-27 este repo **no habla con ningún backend**. Antes de tocar
cualquier cosa relacionada con datos, auth o infraestructura, leé esto:

- **Todo el REST** lo resuelve un mock en memoria (`src/mocks/`), inyectado como
  `adapter` de la instancia axios `mcp` (`src/api/managementClient.ts`). Los ~250
  call sites y sus `useQuery`/`useMutation` quedaron **intactos**.
- **Los dos WebSocket** (`/ws` bus de logs, `/ws/chat`) y el **stream SSE** del
  sandbox también son mock (`src/mocks/ws/`, `src/mocks/sse/`).
- **No hay submódulos.** `src/core` y `src/modules/serviceAuth` fueron
  eliminados junto con los aliases `@core` / `@auth` y las peer deps que
  arrastraban (`jwt-decode`, `qs`, `@capacitor/core`).
- **No hay SSO.** La sesión es sintética (`src/auth/session.ts` +
  `src/auth/LoginProvider.tsx`); `logout()` y `redirectToLogin()` son locales.
- **No hay ninguna URL de infraestructura real** en el repo.

**Cómo agregar un endpoint al mock:** ver el bloque de documentación al inicio de
`src/mocks/index.ts`. Si el panel pega a una ruta sin handler, el adapter lo
avisa por consola (`[mock-api] sin handler para …`) y devuelve un 404
estructurado.

**Estado:** vive en memoria y se pierde al recargar. Las mutations sí escriben
de verdad mientras dura la sesión.

Las secciones de abajo que hablan de submódulos, SSO o backends siguen siendo
útiles como **contexto histórico** del diseño, pero no describen el estado
actual del código.

---

## Identidad del proyecto

- **Repo:** `mcp-panel-frontend` (`package.json` name: `mcp-admin-panel`)
- **Slug MCP** (`frontend_project`): `mcp-panel-frontend` ⚠ **CONFIRMAR** — no estaba declarado en el CLAUDE.md previo. Ajustar acá si el slug real es otro (ej. `fe_mcp_panel`).
- **Stack:** React + TypeScript + Vite, Tailwind, HeroUI, TanStack Query, react-router-dom
- **Submódulos:** ~~`src/core` / `src/modules/serviceAuth`~~ — **eliminados**. No quedan aliases ni imports hacia ellos.
- **Rol del panel:** herramienta administrativa del MCP Context Server — planes, bugs, feature requests, directivas, catálogo de services/endpoints, dashboards de actividad, sandbox de fix jobs
- **Backends consumidos:** ninguno. El dataset sale de `src/mocks/data/`.
- **Mobile:** este proyecto **NO** tiene build móvil. No hay `serviceMovil`. Ignorar reglas mobile-only al aplicar los agents.

---

## Peculiaridades vs el canon Boxito (fe_boxito)

Este proyecto **se aparta** del CLAUDE.md canónico en estos 12 puntos. Cuando tocás algo relacionado, **estas reglas ganan** sobre lo que digan los agents genéricos:

### 1. Alertas — inline, NO `useAlert`

`useAlert` **no existe** en este repo (es convención de `fe_boxito`).

- **Errores de mutation/query:** inline con `<ApiErrorMessage error={mutation.error} />` justo encima del action bar del form/sección.
- **Success:** silencioso — `qc.invalidateQueries(...)` + callback `onSuccess`. El cambio visual confirma la acción.
- **Avisos afirmativos** (ej. "este cambio purga datos retroactivamente"): bloque inline (`bg-warning-50 border border-warning-200`) o `<Chip color="warning" variant="flat">`. **NO toasts, NO librerías externas.**
- El interceptor axios solo **redirecciona a login en 401**; el resto lo maneja el componente con `ApiErrorMessage`.

→ Detalle: `estructura-logica` §7 y §8.

### 2. Auth — sesión local, sin SSO

**Actualizado (modo local).** Toda la auth vive en `src/auth/`:

- `session.ts` — store externo module-level con la sesión sintética. Exporta
  `logout()` / `redirectToLogin()` como funciones sueltas (las importan `Layout`
  y `WorkspaceContext`, que antes las tomaban de `@core`).
- `LoginProvider.tsx` — provider local con la misma superficie que consumía el
  panel (`status`, `isError`, `authTokens`). No hay canje de ticket.
- `mockAuthService.ts` — los 8 métodos de auth que usa `/profile`, en memoria.
- `token.ts` — sigue siendo el **único** lector del access token.

Nada de esto sale a la red. El `AuthProvider` grande de Boxito (empresas /
sucursales / LiveKit / MUI) sigue sin existir acá, por diseño.

### 3. Sin `React.StrictMode`

El motivo original (el bootstrap SSO del submódulo rompía con el double-run del
`useEffect`) **ya no aplica**: el `LoginProvider` local es idempotente. Se
mantiene apagado igual, porque varias vistas asumen un solo mount en dev — sobre
todo las que abren WebSocket o miden layout. El comentario en `main.tsx` explica
esto.

### 4. Aliases — ya no hay

`@core` y `@auth` se eliminaron junto con los submódulos. `vite.config.ts` no
declara `resolve.alias` y `tsconfig.json` no excluye nada más que los tests.
Todos los imports del panel son relativos.

### 5. Barras de búsqueda con URL — patrón obligatorio "estado local + commit"

`<Input value={filters.q}>` directo **pierde caracteres bajo tipeo rápido** (bug reproducible en el pipeline `setSp → history → useSearchParams → re-render` de react-router-dom). Todo `*Filters.tsx` con Input texto que persiste a URL sigue el patrón `inputText` local + commit en Enter/blur.

→ Detalle: `estructura-logica` §13. Referencias en repo: `NotesFilters`, `PlansFilters`, `CatalogFilters`.

### 6. `setSp` con forma funcional obligatoria

Cuando computa el nuevo `URLSearchParams` desde el actual (patch parcial), leer `sp` del closure es un bug — "last write wins" bajo múltiples updates en el mismo tick. Usar `setSp((prev) => …)`, sacar `sp` de deps del `useCallback`.

→ Detalle: `estructura-logica` §14.

### 7. Charts hand-rolled — sin librería

Sin `recharts`, `d3`, `nivo`, `victory` (no están en `package.json` — no agregar sin discutirlo). Todos los charts son SVG + Tailwind + tokens HeroUI + `@heroui/tooltip`. Referencias: `FixJobCostDonut`, `FixJobDiffChart`, `FixJobPhaseMetricsChart`, `ActivityHeatmapView`, `SandboxEmptyState.SandboxStrip`.

→ Detalle: `estructura-ui-ux` §13 (strip proporcional, tooltip enriquecido, legend full-width sin `max-w-*`).

### 8. Vistas de actividad / dashboards densos — 2 patrones canónicos

Cuando una vista muestra métricas complejas y debe caber sin scroll en `xl`:
- **2 tabs** (segmented control custom): agregado principal + desglose por entidad.
- **Chips interactivos con hover-highlight**: strip de `<Chip>` sobre el chart, hover setea `hoveredEntity` con `useState` **local** al contenedor del chart (NO Context). `StatCards`, `Legend`, `top-buckets` NO reaccionan — quedan anclados al agregado.

→ Detalle: `estructura-ui-ux` §14 (patrones visuales) + `estructura-logica` §16 (estado local, derivación sin `useEffect`).

### 9. Cabecera de listado + resumen — grid 2 columnas

Páginas de listado (`/plans`, `/bugs`, `/directives`, `/feature-requests`): `xl:grid-cols-3` con `PlansFilters` en 2/3 y `PlansSummaryTable` en 1/3. Mobile/tablet apilan. `cacheNamespace` obligatorio y único por sección (mismo componente en 4 páginas necesita caches independientes).

→ Detalle: `estructura-ui-ux` §10 (patrón cabecera 2 columnas).

### 10. Grouping en listados — `PlansTable.groupBy`

`groupBy?: "scope" | "team" | "sprint"`. El pivot es sobre la página server-side actual (regla server-side filtering sigue vigente). Al activar grouping, `page_size` sube a 100. Vistas `mine_*` ignoran `groupBy` internamente. Selector serializado como view-mode en URL (`?group=`), **fuera** de `serializeFilters` — sobrevive a "Limpiar filtros".

**Contratos opt-out de `PlansFilters`:** `showKindFilter?: boolean` (default `true`), `showXlsxExport?: boolean` (default `true`). Se apagan por sección cuando el `kind` está lockeado o cuando el resumen ya cumple el rol operativo del dump.

→ Detalle: `estructura-logica` §15.

### 11. Tablas — header sticky obligatorio

Todo `<Table>` con `removeWrapper` dentro de un contenedor scrolleable tiene el `<thead>` fijo al top. Se aplica vía el slot `th` de `classNames`: `sticky top-0 z-10 text-left bg-default-100 …` (el `bg-default-100` en `th` es la superficie opaca del sticky). Aplica en Plans, Bugs, FR, Directivas, Devs, Teams, Grants, Catalog, Audit, Sandbox, Metrics, Profile, Time, Notes, Ideas, Config y `SSOUsersPicker`. Excepción registrada: `MountHistoryTable` usa `top-[var(--history-tb-h,48px)]` porque hay otro chrome sticky ancestral que ocupa el `top: 0`.

Al crear una tabla nueva, copiá el `TABLE_CLASS_NAMES` de la tabla homóloga (`PLANS_TABLE_CLASS_NAMES` para Plans/Notes/Ideas, o el local de `TeamsTable`/`DevsPage`/etc.). Nunca omitir el `sticky top-0 z-10` "porque el listado es corto".

→ Detalle: `estructura-ui-ux` §10 (tablas — header sticky).

### 12. Marcadores de fila que cuelgan del borde — `RowStatusBadges`

Las pastillas icon-only que señalizan "corre en Prod" / "corre en Sandbox" al costado de una fila (Infraestructura: registry FE/BE, historial de deploys) van **siempre** por `Infraestructura/components/RowStatusBadge.tsx`. Nunca copiar el `<span className="absolute … -translate-x-1/2">` a mano: el pill sobresale 8px del borde de la fila y ese voladizo lo recorta cualquier ancestro con `overflow` ≠ `visible` que no tenga padding-left suficiente — el clipping ocurre en el **padding box**, no en el borde.

Dos consecuencias que ya nos mordieron:

- Columnas con `xl:overflow-y-auto xl:overflow-x-hidden` y solo `pr-*` se comen el badge **entero** (bug xl-only: debajo de `xl` el scroller pasa a ser el body, que sí tiene `p-4`). Fix aplicado en `BeUnifiedDetailPanel.tsx`: `xl:-ml-3 xl:pl-3` en las dos columnas del split 5+3 — extiende el clip box sin mover el contenido.
- El badge **no lleva `z-*`**: con `z-10` empata con el `th sticky` de §11 y, por tree order, se le monta encima al scrollear.

El tooltip nunca es el culpable — HeroUI lo portaliza a `document.body`. Si algo se corta, es el trigger.

→ Detalle: `estructura-ui-ux` §8 trampa K.

---

## Agents — source of truth

Reglas completas en `~/.claude/claude-agents/`:

| Consulta | Agent | Highlights relevantes |
|---|---|---|
| Ubicación de archivo, naming, aliases, submódulos, `_VIEW.md`, path roots, template del plan MCP | `estructura-directorios` | §2 componentes global/shared/local · §4 aliases · §5 naming (prefijos HTTP) · §6 estructura de página · §7 `_VIEW.md` · §13 plan auto-suficiente |
| HeroUI FULL, tokens (3 niveles), grid responsivo, layouts (Shell 3-paneles, cabecera 2 cols), charts hand-rolled, prevención doble render en modales, 11 reglas preventivas de layout/a11y | `estructura-ui-ux` | §3 HeroUI rules · §4 tokens jerárquicos · §7 responsive mobile-first · §8 patrones por componente · §9 layouts · §10 cabecera 2 cols · §13 charts · §14 vistas densas · "Prevención doble render" · "Prevención bugs sutiles layout/a11y" |
| State manual, TanStack Query, mutations, `ApiErrorMessage` inline, defensivo, URL search params, `setSp` funcional, auth Boxito (`LoginProvider`, `getAccessToken`, `utilsAuth.logout`), 11 reglas preventivas de state/async | `estructura-logica` | §2-4 state manual · §5 TanStack Query · §7-8 alertas (proyecto usa `ApiErrorMessage`) · §9 agnóstico + matriz anti-doble-chrome · §13-14 URL params + `setSp` · §15 grouping · §18 auth · §20 prevención bugs sutiles |
| Feature nueva, workflow MCP, SOLID + Clean Architecture, rediseño puro, 10 modos operativos, protocolo de sesión | `patron-consistente` | §5 protocolo inicio · §6 10 modos · §7 rediseño puro (0% cambios lógicos) · §8 comandos user → MCP · §9 cuándo loguear · §10 reglas de oro MCP · §11 workflow canónico · §12 DoD consolidada |

---

## Reglas de invocación

**Antes de tocar código no trivial → invocá `patron-consistente`.** Es el punto de entrada canónico. Delega solo al especialista cuando la duda es puntual (naming, un token, un patrón concreto).

**Para dudas puntuales** (no hace falta plan MCP):
- "¿Dónde va este componente?" → `estructura-directorios`.
- "¿Qué token uso?" / "¿Cómo hago el layout?" → `estructura-ui-ux`.
- "¿Cómo manejo esta mutation?" / "¿Bindeo URL params?" → `estructura-logica`.

**Para features / auditorías / rediseños / sincronización** → `patron-consistente` (activa el modo apropiado del menú de 10).

---

## Cascada de reglas

1. **Este archivo (CLAUDE.md del proyecto)** — peculiaridades del proyecto (§Peculiaridades arriba).
2. **`~/.claude/claude-agents/`** — reglas canónicas cross-proyecto (source of truth de la mayor parte).
3. **`~/.claude/CLAUDE.md`** — metodología del equipo Boxito (MCP, planes, `log_progress`, sprints, notes, idioma).

Si algo de §Peculiaridades contradice a un agent, **gana este CLAUDE.md**. Si un agent contradice al CLAUDE.md global del equipo Boxito en algo del workflow MCP, **gana el CLAUDE.md global** (métodos + tools + slugs).

---

## Notas rápidas del stack

- **Env vars:** ninguna. No hay `.env`, ni `config/env.js`, ni `define` en
  `vite.config.ts`. Correr es `npm install && npm run dev`.
- **Aliases:** ninguno. Todos los imports son relativos.
- **Helper único de token:** `src/auth/token.ts` → `getAccessToken()`. NUNCA leer el blob de sesión desde otro archivo.
- **Logout:** `logout()` de `src/auth/session.ts`. NUNCA inventar logout casero.
- **Dataset del mock:** `src/mocks/data/`. Es determinista (PRNG con semilla
  fija) salvo las fechas, que son relativas al arranque. Para agrandar el
  universo de prueba, tocá `data/catalog.ts` primero — el resto cuelga de ahí.
- **Puerto:** dev en `5173`, `preview` en `4173`, container en `8080`.
- **Deploy:** GitHub Pages (project site), vía `.github/workflows/deploy.yml` en
  push a `main`. Dos cosas que NO hay que "corregir" pensando que son un error:
  `base: "/mcp-panel-frontend/"` en `vite.config.ts` (el subpath del repo — con
  `/` los assets dan 404) y `HashRouter` en `App.tsx` (Pages no tiene fallback
  SPA: con `BrowserRouter`, recargar en `/plans` devuelve el 404 de Pages). Los
  query params de los filtros funcionan igual detrás del hash.

---

## Reversión

Este es un experimento. Si el modelo se pierde por falta de contexto pasivo, el CLAUDE.md previo está en git (`git log -- CLAUDE.md` → `git show <sha>:CLAUDE.md`). Restaurar con `git checkout <sha> -- CLAUDE.md`.
