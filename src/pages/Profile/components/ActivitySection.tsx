import { MyNotesCard } from "./activity/MyNotesCard";
import { MyPlansRecentCard } from "./activity/MyPlansRecentCard";
import { MySprintsProgressCard } from "./activity/MySprintsProgressCard";
import { RecentActivityFeedCard } from "./activity/RecentActivityFeedCard";

export function ActivitySection() {
  // Cuadrilla 2x2 que entra entera en el viewport en xl: cada fila mide la
  // mitad del alto útil del ProfilePage, así el grid no dispara scroll
  // externo y el único scroll posible es el interno de la card de
  // Actividad (infinite scroll). En pantallas chicas caen en una sola
  // columna apilada y ahí sí scrollea la página, que es lo natural.
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:h-full xl:auto-rows-[calc((100%-1rem)/2)]">
      <MyPlansRecentCard />
      <RecentActivityFeedCard />
      <MyNotesCard />
      <MySprintsProgressCard />
    </div>
  );
}
