import type { LocalDev } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { EffectiveCapabilitiesCard } from "./cards/EffectiveCapabilitiesCard";
import { GrantsCard } from "./cards/GrantsCard";
import { IdentityCard } from "./cards/IdentityCard";
import { LlmUsageCard } from "./cards/LlmUsageCard";
import { MembershipsCard } from "./cards/MembershipsCard";
import { WorkloadCard } from "./cards/WorkloadCard";

export interface DevDetailProps {
  dev: LocalDev;
}

/** Composición agnóstica del contenedor. Vive arriba como un modal aquí pero
 *  puede embeberse en una página completa sin cambios. */
export function DevDetail({ dev }: DevDetailProps) {
  const { me, isAdmin, canManage } = useWorkspace();
  const isSelf = me.id === dev.id;
  // /devs/{id}/usage gatea por MANAGE_DEVS / admin. Si el caller no es admin
  // ni miembro tech_lead, esconder evita 403 ruidoso. El back hard-gatea igual.
  const canSeeLlm = isAdmin || canManage || isSelf;

  return (
    <div className="space-y-4">
      <IdentityCard dev={dev} />
      <WorkloadCard devId={dev.id} />
      <MembershipsCard devId={dev.id} />
      <EffectiveCapabilitiesCard devId={dev.id} />
      <GrantsCard devEmail={dev.email} selfMode={isSelf} />
      {canSeeLlm && <LlmUsageCard devId={dev.id} />}
    </div>
  );
}
