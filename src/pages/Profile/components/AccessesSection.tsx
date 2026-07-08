import { GrantsCard } from "../../Devs/components/cards/GrantsCard";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { CapabilitiesCard } from "./access/CapabilitiesCard";
import { ServicesAccessCard } from "./access/ServicesAccessCard";

export function AccessesSection() {
  const { me } = useWorkspace();

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <div className="xl:col-span-2">
        <CapabilitiesCard />
      </div>
      <div className="xl:col-span-2">
        <GrantsCard devEmail={me.email ?? ""} selfMode />
      </div>
      <div className="xl:col-span-2">
        <ServicesAccessCard />
      </div>
    </div>
  );
}
