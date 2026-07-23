# mcp-panel-frontend — Frontend Agent (delegado)

> Este archivo es un **adapter delgado**: la source of truth de las reglas vive en los
> agents cross-proyecto en `~/.claude/claude-agents/`. Consultalos antes de tocar código no trivial.
>
> Última edición: 2026-07-08 · Formato: delegado (experimento)

---

## Identidad del proyecto

- **Repo:** `mcp-panel-frontend` (`package.json` name: `mcp-admin-panel`)
- **Slug MCP** (`frontend_project`): `mcp-panel-frontend` ⚠ **CONFIRMAR** — no estaba declarado en el CLAUDE.md previo. Ajustar acá si el slug real es otro (ej. `fe_mcp_panel`).
- **Stack:** React + TypeScript + Vite, Tailwind, HeroUI, TanStack Query, react-router-dom
- **Submódulos:** `src/core` (`@core`, branch `sbx`), `src/modules/serviceAuth` (`@auth`, branch `master`)
- **Rol del panel:** herramienta administrativa del MCP Context Server — planes, bugs, feature requests, directivas, catálogo de services/endpoints, dashboards de actividad, sandbox de fix jobs
- **Backends consumidos:** el MCP Context Server (auto-consumido). No consume `boxit_v2`, `gotita`, `manager_productos`, etc.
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

### 2. Auth — solo `LoginProvider`, NO `AuthProvider` grande

- `LoginProvider` del submódulo SÍ va en `App.tsx`.
- `AuthProvider` grande (empresas / sucursales / LiveKit / MUI) **NO va** — arrastra deps pesadas y conceptos que no aplican al panel admin.
- Vistas UI del submódulo (`MiPerfil`, `MiEmpresa`, `PanelUsuarios`) **no se rutean** acá. Si necesitás equivalente, vista propia — no forkear ni stubear.

→ Detalle: `estructura-logica` §18.

### 3. Sin `React.StrictMode`

Incompatible con el bootstrap SSO de `LoginProvider` — genera loop de login en dev por el double-run de `useEffect`. Comentario obligatorio en `main.tsx` explicando el motivo.

→ Detalle: `estructura-logica` §18 "StrictMode".

### 4. Aliases solo en `vite.config.ts`

**NO** en `tsconfig.json` `paths`. Motivo: tsc trazaría el interior del submódulo y explotaría por errores internos. `tsconfig.json` lleva `exclude: ["src/core", "src/modules/serviceAuth"]`.

→ Detalle: `estructura-directorios` §4.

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

- **Env vars** (inyectadas por Vite `define`, leídas como `process.env.*`):
  - `PATH_API_AUTH` default `""` (mismo origin — proxy Vite/nginx redirige). **No poner host absoluto en dev** — genera loop de login por CORS.
  - `PATH_FRONT_LOGIN` default `https://sbx-authapp.boxito.com.ar`.
  - `APP_NAME` default = slug del proyecto.
- **Peers obligatorios en `package.json`** (arrastrados por `serviceAuth`): `jwt-decode`, `qs`, `@capacitor/core`.
- **Aliases:** `@core` → `src/core`, `@auth` → `src/modules/serviceAuth/src`.
- **Helper único de token:** `src/auth/token.ts` → `getAccessToken()`. NUNCA leer `localStorage["authTokens"]` desde otro archivo.
- **Logout:** `utilsAuth.logout()` (importado de `@core/utils/utilsAuth`). NUNCA inventar logout casero.

---

## Reversión

Este es un experimento. Si el modelo se pierde por falta de contexto pasivo, el CLAUDE.md previo está en git (`git log -- CLAUDE.md` → `git show <sha>:CLAUDE.md`). Restaurar con `git checkout <sha> -- CLAUDE.md`.
