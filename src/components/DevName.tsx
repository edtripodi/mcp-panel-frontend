import { Chip } from "@heroui/chip";
import type { LocalDev, PlanActor } from "../api/types";

export interface DevNameProps {
  /** Objeto expandido del BE cuando viene disponible (preferido). */
  actor?: PlanActor | null;
  /** Id del dev cuando el BE solo expone el id (fallback). */
  devId?: number | null;
  /** Mapa id → LocalDev cacheado (el caller carga
   *  `getListarDevsResolver` y arma el mapa). */
  devsById?: Map<number, LocalDev>;
  /** Slug del team role si el item está asignado a un team y no a un
   *  dev individual. Cuando no hay dev, se muestra como rótulo. */
  teamRoleSlug?: string | null;
  /** Pinta el chip "vos" cuando `actor.is_self === true`. */
  showSelfBadge?: boolean;
  /** Texto a usar si nada resuelve. */
  placeholder?: string;
  /** Clase del span externo. Usar solo para alinear/typografía,
   *  no para color (los tokens viven en el wrapper consumidor). */
  className?: string;
}

/** Resuelve la mejor etiqueta posible para un dev:
 *  actor.name → devsById.get(devId).name → actor.email →
 *  devsById.get(devId).email → teamRoleSlug → placeholder. */
export function resolveDevLabel(
  args: Pick<DevNameProps, "actor" | "devId" | "devsById" | "teamRoleSlug" | "placeholder">,
): { label: string; isSelf: boolean; isTeam: boolean } {
  const placeholder = args.placeholder ?? "Dev desconocido";
  const { actor, devId, devsById, teamRoleSlug } = args;

  if (actor?.name) {
    return { label: actor.name, isSelf: Boolean(actor.is_self), isTeam: false };
  }
  if (devId != null) {
    const dev = devsById?.get(devId);
    if (dev?.name) return { label: dev.name, isSelf: false, isTeam: false };
  }
  if (actor?.email) {
    return { label: actor.email, isSelf: Boolean(actor.is_self), isTeam: false };
  }
  if (devId != null) {
    const dev = devsById?.get(devId);
    if (dev?.email) return { label: dev.email, isSelf: false, isTeam: false };
  }
  if (teamRoleSlug) {
    return { label: `Equipo: ${teamRoleSlug}`, isSelf: false, isTeam: true };
  }
  return { label: placeholder, isSelf: false, isTeam: false };
}

export function DevName({
  actor,
  devId,
  devsById,
  teamRoleSlug,
  showSelfBadge,
  placeholder,
  className,
}: DevNameProps) {
  const { label, isSelf } = resolveDevLabel({
    actor, devId, devsById, teamRoleSlug, placeholder,
  });
  return (
    <span className={className ? `inline-flex items-center gap-1 ${className}` : "inline-flex items-center gap-1"}>
      <span>{label}</span>
      {showSelfBadge && isSelf && (
        <Chip size="sm" variant="flat" color="primary">vos</Chip>
      )}
    </span>
  );
}
