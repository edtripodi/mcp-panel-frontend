import { MyNotesCard } from "./activity/MyNotesCard";
import { MyPlansRecentCard } from "./activity/MyPlansRecentCard";
import { MySprintsProgressCard } from "./activity/MySprintsProgressCard";

export function ActivitySection() {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <MyNotesCard />
      <MyPlansRecentCard />
      <div className="xl:col-span-2">
        <MySprintsProgressCard />
      </div>
    </div>
  );
}
