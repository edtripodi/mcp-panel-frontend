// Override de <root>/config/env.js — mcp-panel-frontend (fe_mcp_admin).
// Reemplaza ENTERO al default de core (no se mergea): tiene que listar TODOS
// los servicios que el FE consume. Consumidores: buildDefine (dev + build),
// buildProxy (dev server), buildRuntimeEnvs (config.js runtime en la imagen web).
//
// El panel solo consume auth server (para /api/authentication/*) y el front del
// login (navegación al SSO). El MCP Context Server (/api/management/* + /brief)
// no vive en SERVICES por ahora — se accede same-origin vía MCP_API_BASE=""
// (src/lib/config.ts), delegando el proxy al nginx público. Cuando se mueva a
// runtime-switch, hay que agregar PATH_API_MCP al AppEnv del submódulo core.
export const SERVICES = {
  PATH_API_AUTH: {
    devProxy: "/authAPI",
    sbx: "https://sbx-auth.boxito.com.ar",
    prod: "https://authapi.indetec.com.ar",
  },
  PATH_FRONT_LOGIN: {
    devProxy: null,
    sbx: "https://sbx-authapp.boxito.com.ar",
    prod: "https://auth.indetec.com.ar",
  },
};
