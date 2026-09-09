import { Chip } from "@heroui/chip";
import { AUTO_FIXER_DEV_ID } from "../api/constants";
import type { LocalDev } from "../api/types";

/** Actor embebido, en su forma más laxa. `PlanActor` (que trae `is_self`
 *  siempre) y los actores de infraestructura (`BuildRequestedBy`,
 *  `BeDeployRequestedBy`, que no lo traen) encajan acá sin conversión. */
export interface DevNameActor {
  id: number;
  name?: string | null;
  email?: string | null;
  is_self?: boolean;
}

export interface DevNameProps {
  /** Objeto expandido del BE cuando viene disponible (preferido). */
  actor?: DevNameActor | null;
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
 *  auto-fixer (id AUTO_FIXER_DEV_ID) → "auto-fixer" con `isBot:true`.
 *  Después: actor.name → devsById.get(devId).name → actor.email →
 *  devsById.get(devId).email → teamRoleSlug → placeholder.
 *
 *  `isBot` es una señal para que el render agregue el prefijo 🤖 sin
 *  que el label crudo lo lleve embebido (así los consumers que quieran
 *  usar el label como texto plano — tests, tooltips, exports — no
 *  tienen que strippear el emoji). */
export function resolveDevLabel(
  args: Pick<DevNameProps, "actor" | "devId" | "devsById" | "teamRoleSlug" | "placeholder">,
): { label: string; isSelf: boolean; isTeam: boolean; isBot: boolean } {
  const placeholder = args.placeholder ?? "Dev desconocido";
  const { actor, devId, devsById, teamRoleSlug } = args;

  const effectiveId = actor?.id ?? devId ?? null;
  if (effectiveId === AUTO_FIXER_DEV_ID) {
    return { label: "auto-fixer", isSelf: false, isTeam: false, isBot: true };
  }

  if (actor?.name) {
    return { label: actor.name, isSelf: Boolean(actor.is_self), isTeam: false, isBot: false };
  }
  if (devId != null) {
    const dev = devsById?.get(devId);
    if (dev?.name) return { label: dev.name, isSelf: false, isTeam: false, isBot: false };
  }
  if (actor?.email) {
    return { label: actor.email, isSelf: Boolean(actor.is_self), isTeam: false, isBot: false };
  }
  if (devId != null) {
    const dev = devsById?.get(devId);
    if (dev?.email) return { label: dev.email, isSelf: false, isTeam: false, isBot: false };
  }
  if (teamRoleSlug) {
    return { label: `Equipo: ${teamRoleSlug}`, isSelf: false, isTeam: true, isBot: false };
  }
  return { label: placeholder, isSelf: false, isTeam: false, isBot: false };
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
  const { label, isSelf, isBot } = resolveDevLabel({
    actor, devId, devsById, teamRoleSlug, placeholder,
  });
  return (
    <span className={className ? `inline-flex items-center gap-1 ${className}` : "inline-flex items-center gap-1"}>
      <span>{isBot ? `🤖 ${label}` : label}</span>
      {showSelfBadge && isSelf && (
        <Chip size="sm" variant="flat" color="primary">vos</Chip>
      )}
    </span>
  );
}
