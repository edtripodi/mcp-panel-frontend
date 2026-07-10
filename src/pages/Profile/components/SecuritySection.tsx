import { ContactVerificationCard } from "./security/ContactVerificationCard";
import { CurrentSessionCard } from "./security/CurrentSessionCard";
import { SessionsCard } from "./security/SessionsCard";

export function SecuritySection() {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <ContactVerificationCard />
      <CurrentSessionCard />
      <div className="xl:col-span-2">
        <SessionsCard />
      </div>
    </div>
  );
}
