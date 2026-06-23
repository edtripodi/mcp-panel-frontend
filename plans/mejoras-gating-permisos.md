# Mejoras al gating de permisos del panel

## Tipo
modificar-pagina (multi-archivo, cross-cutting)

## Página
Múltiples páginas: `Layout`, `GrantsPage`, `DevsPage`, `DevDetail`, `LlmUsageCard`, `TeamsPage`, `AuditPage`, `GeneralMetricsView`.

## Contexto
El panel hoy decide qué renderizar con dos flags binarios (`is_admin`, `can_manage`) tomados de `GET /api/management/me`. Esto deja sin usar la riqueza del modelo de permisos del MCP, que distingue capabilities específicas (`manage_devs`, `manage_grants`, `manage_teams`) y scopes (`global:*`, `service:<slug>`, `frontend_project:<slug>`). Además, el endpoint `GET /api/management/me/workspace` ya entrega `effective_capabilities {scope: [caps]}` en una sola request — y lo estamos pidiendo por duplicado en `GeneralMetricsView` aparte de `/me` del Layout.

Auditoría hecha sobre el catálogo del MCP (`get_endpoint_doc` de `/me`, `/me/workspace`, `/capabilities`, `/devs/{id}/capabilities` y `view_container_doc::me_handler`). De los 4 gaps detectados originalmente, **3 son reales**: el gap de "tooltips de descripción en multi-select de capabilities" ya está implementado (`SelectCapability.tsx:86-89` + `TeamsPage.tsx:392`) y se descarta.

## APIs consumidas
- `mcp`: `GET /api/management/me/workspace` (reemplaza al `GET /me` actual en el bootstrap).
- `mcp`: `GET /api/management/capabilities` (ya consumido en `useCapabilities`, sin cambios de contrato).

## Archivos involucrados
```
src/
├── contexts/
│   └── WorkspaceContext.tsx                            [NUEVO]
├── components/
│   └── Layout.tsx                                       [modificar]
├── api/
│   ├── capabilities.ts                                  [modificar — filtrar internas]
│   └── types.ts                                         [ya tiene WorkspaceResponse]
└── pages/
    ├── Grants/GrantsPage.tsx                            [modificar gating]
    ├── Grants/components/GrantCreateForm.tsx            [chequeo per-scope]
    ├── Devs/DevsPage.tsx                                [gating manage_devs]
    ├── Devs/components/DevDetail.tsx                    [usar useWorkspace]
    ├── Devs/components/cards/LlmUsageCard.tsx           [gating fino]
    ├── TeamsPage.tsx                                    [gating manage_teams]
    └── Metrics/components/GeneralMetricsView.tsx        [usar useWorkspace]
```

## Componentes

### `WorkspaceContext.tsx` (nuevo)
- **Provider**: `<WorkspaceProvider>` hace un único `useQuery` con `queryKey: ["getWorkspace"]` contra `/api/management/me/workspace`, `staleTime: 5 * 60 * 1000` (el backend declara `ttl_seconds=300`).
- **Hook**: `useWorkspace()` devuelve
  ```ts
  {
    workspace: WorkspaceResponse | undefined,
    isLoading: boolean,
    error: unknown,
    isAdmin: boolean,
    canManage: boolean,
    has(capability: string, scope?: { type: 'service' | 'frontend_project' | 'global'; id?: string }): boolean,
  }
  ```
- **Lógica de `has`**:
  1. Si `workspace.me.is_admin` → `true`.
  2. Si no se pasa `scope` o `scope.type === 'global'` → busca en `effective_capabilities["global:*"]`.
  3. Si `scope.type` ∈ {`service`, `frontend_project`}: busca en `effective_capabilities[`${scope.type}:${scope.id}`]`.
  4. `false` por defecto.
- **`isAdmin`** = `workspace.me.is_admin`.
- **`canManage`** = `isAdmin || has('manage_devs') || has('manage_teams') || has('manage_grants')`.
- Sin children fallback feo: el provider espera al fetch y muestra `Spinner` global (igual que hoy).
- Si `!canManage`: el provider renderiza la pantalla "sin permisos" (mismo markup que hoy en `Layout.tsx:58-85`).

### `Layout.tsx`
- Quita el `useQuery` propio a `/me`.
- Envuelve el árbol con `<WorkspaceProvider>` (provider levanta el bloqueo de loading/no-permisos).
- Sustituye `me.is_admin` por `useWorkspace().isAdmin` en chip "admin".
- `NAV`: cada item declara `requires: { capability: string; scope?: ScopeRef } | { adminOnly: true }`. El filtro reemplaza el `adminOnly` boolean por `useWorkspace().has(...)` o `isAdmin`.

### `useCapabilities` (en `src/api/capabilities.ts`)
- Filtrar `provision_view` y `provision_ack` del array devuelto antes de cachear.
- Comentario corto explicando el porqué (citando la doc del endpoint).

### Resto de pantallas
- `GrantsPage`, `DevsPage`, `DevDetail`, `LlmUsageCard`, `TeamsPage`, `GeneralMetricsView`: quitan su `useQuery(/me)` individual y consumen `useWorkspace().has(...)`. Reemplazan las heurísticas binarias (`is_admin || can_manage`) por la capability específica de cada caso (ver Fase 2 más abajo para el mapeo).

## Decisiones congeladas
- **3 gaps reales** (el de tooltips de descripción se descarta: ya está implementado).
- **Context API autorizado explícitamente** por el user (override de regla 2 de CLAUDE.md del proyecto).
- **Per-scope check completo**: cada vista chequea por scope donde aplique (no solo global).
- **Capabilities internas filtradas**: `provision_view`, `provision_ack` (lo dice la doc de `/api/management/capabilities` — "NO se asignan a humanos").
- **Plan local** porque `mcp_panel_frontend` no está registrado como `FrontendProject` en el MCP. Tarea separada (gestionar con Giuliano admin) — se logueará en MEMORY/CLAUDE eventualmente como blocker.
- **`staleTime: 5 * 60 * 1000`** en el WorkspaceContext (matchea el `ttl_seconds=300` que devuelve el backend).
- **Invalidación**: las mutaciones existentes en `TeamsPage`, `GrantsPage` y `DevsPage` ya invalidan sus queries. Agregamos `qc.invalidateQueries(["getWorkspace"])` en las mutations que cambian memberships/grants/role del propio caller, para que su workspace se refresque.

## Fases

### Fase 1 — WorkspaceContext + migración del bootstrap
- Crear `src/contexts/WorkspaceContext.tsx` con `<WorkspaceProvider>` + `useWorkspace()`.
- `WorkspaceProvider` absorbe el manejo de `isLoading` y la pantalla "sin permisos" (hoy en `Layout.tsx:48-85`).
- Migrar `Layout.tsx` para envolver `<Outlet/>` con `<WorkspaceProvider>` y consumir `useWorkspace()`.
- Quitar la consulta duplicada a `/me/workspace` en `GeneralMetricsView.tsx:30-34` y reemplazarla por `useWorkspace()`.
- Quitar las consultas a `/me` en `GrantsPage.tsx:46`, `DevDetail.tsx:20`, `GeneralMetricsView.tsx:21` — todas pasan a `useWorkspace()`.
- DoD:
  - Al cargar el panel, en Network solo aparece **una** request a `/api/management/me/workspace`. Ninguna a `/me`.
  - `tsc --noEmit` clean.
  - Pantalla "sin permisos" sigue apareciendo si el dev no tiene `can_manage` (smoke con dev de bajo permiso si se puede).

### Fase 2 — Gating fino por capability y per-scope
- Refactor del `NAV` en `Layout.tsx`: campo `requires` por item.
  - `/devs` → `requires: { capability: 'manage_devs' }`
  - `/teams` → `requires: { capability: 'manage_teams' }`
  - `/grants` → `requires: { capability: 'manage_grants' }`
  - `/plans` → sin gate (solo autenticado + can_manage).
  - `/notes` → sin gate.
  - `/audit` → `requires: { adminOnly: true }` (mantener admin-only — es audit log).
  - `/metrics` → sin gate (cada bloque interno se autocontrola).
- Dentro de las vistas:
  - `GrantsPage.canCreate` (`GrantsPage.tsx:51`) → `useWorkspace().has('manage_grants')` global. Dentro del form (`GrantCreateForm`), cuando el dev selecciona scope distinto a global, validamos `has('manage_grants', scope)` y bloqueamos submit si no lo tiene (mensaje claro).
  - `DevsPage` acciones (toggle `is_enabled`, edición de `host_account`, creación de nuevo dev) → `has('manage_devs')` global. Si no, esconder botones (ver `DevsPage.tsx:302`, `:343`, `:444`, `:454`).
  - `LlmUsageCard` (`DevDetail.tsx:29`) → `isSelf || has('manage_devs')` (manage_devs cubre staff con acceso a costos ajenos).
  - `GeneralMetricsView` LLM block (`GeneralMetricsView.tsx:38`) → `has('manage_devs') || has('manage_teams')`.
  - `TeamsPage` botones create/edit team_role → `has('manage_teams')`. Hoy la página entera está gateada por `is_admin` en el NAV; aflojamos a `manage_teams` y dejamos que admin sea quien siga viendo TODO.
- DoD:
  - Un dev sin `manage_grants` no ve `/grants` en el sidebar y, si entra por URL, ve "sin permisos".
  - Lo mismo para `manage_devs`/`manage_teams`.
  - Admin sigue viendo todo (sentinel funciona).
  - Sin regresiones visuales: capturas comparadas antes/después con cuenta de admin.

### Fase 3 — Filtrar capabilities internas del agente
- Modificar `useCapabilities()` en `src/api/capabilities.ts`: tras el fetch, filtrar `provision_view` y `provision_ack`.
- Set constante `INTERNAL_CAPABILITIES = new Set(["provision_view", "provision_ack"])`.
- Comentario justificando con cita corta a la doc del endpoint.
- DoD:
  - `SelectCapability` (Autocomplete) no muestra las dos slugs internas.
  - El multi-select de `TeamsPage.tsx:375` tampoco las muestra.
  - `GrantsFilters` tampoco.

## Definition of Done
- [ ] `WorkspaceContext` provee `useWorkspace()` con `has(cap, scope?)`, `isAdmin`, `canManage`.
- [ ] Bootstrap del panel: **1 sola request** a `/api/management/me/workspace` (verificado en DevTools).
- [ ] Ninguna llamada residual a `/api/management/me` (`grep` clean).
- [ ] NAV gateada por capability específica, no por flag `adminOnly` boolean.
- [ ] `GrantsPage` chequea `manage_grants` con scope en creación de grants no-globales.
- [ ] `DevsPage` esconde acciones write a usuarios sin `manage_devs`.
- [ ] `LlmUsageCard` + `GeneralMetricsView`: gating actualizado.
- [ ] `useCapabilities` filtra `provision_view`/`provision_ack`.
- [ ] Mutations relevantes invalidan `["getWorkspace"]`.
- [ ] `tsc --noEmit` pasa clean.
- [ ] Tested en browser con cuenta admin (golden path).
- [ ] Tested con cuenta sin `manage_*` (escenario "sin permisos") si Giuliano provee mint-test-token o equivalente. Si no es posible, dejar nota en Observaciones del cierre.

## Observaciones
- **Blocker administrativo separado**: registrar `mcp_panel_frontend` como `FrontendProject` en el MCP (requiere admin). Una vez registrado, este plan puede migrarse a un Plan formal en MCP bajo un sprint nuevo del FE. Mientras tanto, el plan vive acá en el repo.
- **Gap descartado**: tooltips de descripción en multi-select de capabilities — ya implementado en `SelectCapability.tsx:86-89` y `TeamsPage.tsx:392`. Verificar visualmente que sigue funcionando tras la refactor.
- **Futuro (SSE)**: cuando el MCP exponga canal de eventos, suscribir al evento de cambio de membership/grant del caller para invalidar `["getWorkspace"]` automáticamente. Hoy se invalida on-mount + tras mutations propias.
- **TanStack Query queryKey compartida**: ya que pasamos por Context, la query del workspace se hace una sola vez en el provider — `useQuery` interno con clave `["getWorkspace"]`. Si en el futuro alguien quiere consumir el workspace fuera del provider, puede hacer el mismo `useQuery` y obtendrá la entrada cacheada (regla 5 de CLAUDE.md preservada).
