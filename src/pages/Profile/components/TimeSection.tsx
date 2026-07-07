import { TimeConfigSection } from "../../Time/components/TimeConfigSection";
import { TimesheetSection } from "../../Time/components/TimesheetSection";
import { TimeTodaySection } from "../../Time/components/TimeTodaySection";

export function TimeSection() {
  return (
    <div className="flex flex-col gap-4">
      <TimeTodaySection />
      <TimesheetSection />
      <TimeConfigSection />
    </div>
  );
}
