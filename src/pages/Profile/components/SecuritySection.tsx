import { ContactVerificationCard } from "./security/ContactVerificationCard";
import { CurrentSessionCard } from "./security/CurrentSessionCard";
import { PasswordCard } from "./security/PasswordCard";
import { SessionsCard } from "./security/SessionsCard";

export function SecuritySection() {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <PasswordCard />
      <ContactVerificationCard />
      <div className="xl:col-span-2">
        <CurrentSessionCard />
      </div>
      <div className="xl:col-span-2">
        <SessionsCard />
      </div>
    </div>
  );
}
