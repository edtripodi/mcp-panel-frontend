import { IdentityCard } from "./IdentityCard";
import { McpContextCard } from "./McpContextCard";

export function ProfileSection() {
  return (
    <div className="flex flex-col gap-4">
      <IdentityCard />
      <McpContextCard />
    </div>
  );
}
