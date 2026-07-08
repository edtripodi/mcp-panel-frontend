import { IdentityCard } from "./IdentityCard";
import { McpContextCard } from "./McpContextCard";

export function ProfileSection() {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <IdentityCard />
      <McpContextCard />
    </div>
  );
}
