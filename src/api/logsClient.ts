import { mcp } from "./managementClient";
import type {
  ParamsGetBuscarLogs,
  ParamsGetListarFuentesLogs,
  ResponseBuscarLogs,
  ResponseFuentesLogs,
} from "./types";

/** Catálogo de lo que se puede tailar: las combinaciones (env, slug,
 *  component) de las que efectivamente llegaron logs, con el `log_key` del
 *  topic WS ya armado. No es un inventario de infraestructura — un FE recién
 *  deployado no aparece hasta que alguien le pegue, y uno apagado sigue
 *  apareciendo marcado `stale`. */
export async function getListarFuentesLogs(
  params: ParamsGetListarFuentesLogs = {},
): Promise<ResponseFuentesLogs> {
  const res = await mcp.get<ResponseFuentesLogs>(
    "/api/management/logs/sources",
    { params },
  );
  return res.data;
}

/** Búsqueda histórica sobre `service_log`. `env` default `sandbox`
 *  server-side: una consulta sin env NO devuelve prod. Devuelve `ts DESC`,
 *  sin DEBUG (se filtra en Vector antes de persistir). Un `regex` inválido
 *  responde 400 `invalid_regex` — mostrarlo, no tragarlo. */
export async function getBuscarLogs(
  params: ParamsGetBuscarLogs = {},
): Promise<ResponseBuscarLogs> {
  const res = await mcp.get<ResponseBuscarLogs>("/api/management/logs", {
    params,
  });
  return res.data;
}
