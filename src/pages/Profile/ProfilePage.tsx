import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { AccessesSection } from "./components/AccessesSection";
import { ActivitySection } from "./components/ActivitySection";
import { DownloadsSection } from "./components/downloads/DownloadsSection";
import { HostTokensSection } from "./components/hostTokens/HostTokensSection";
import { ProfileSection } from "./components/ProfileSection";
import {
  PROFILE_VIEW_VALUES,
  ProfileTabs,
  type ProfileView,
} from "./components/ProfileTabs";
import { RegistryTokensSection } from "./components/RegistryTokensSection";
import { SecuritySection } from "./components/SecuritySection";
import { TimeSection } from "./components/TimeSection";

function parseView(raw: string | null): ProfileView {
  return PROFILE_VIEW_VALUES.includes(raw as ProfileView)
    ? (raw as ProfileView)
    : "perfil";
}

function renderView(view: ProfileView) {
  switch (view) {
    case "perfil":
      return <ProfileSection />;
    case "seguridad":
      return <SecuritySection />;
    case "accesos":
      return <AccessesSection />;
    case "actividad":
      return <ActivitySection />;
    case "tokens":
      return <RegistryTokensSection />;
    case "hosts":
      return <HostTokensSection />;
    case "descargas":
      return <DownloadsSection />;
    case "tiempo":
      return <TimeSection />;
  }
}

export function ProfilePage() {
  const [sp, setSp] = useSearchParams();
  const view = useMemo<ProfileView>(() => parseView(sp.get("view")), [sp]);

  const setView = useCallback((next: ProfileView) => {
    const nextSp = new URLSearchParams(sp);
    if (next === "perfil") nextSp.delete("view");
    else nextSp.set("view", next);
    setSp(nextSp, { replace: true });
  }, [sp, setSp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4 overflow-hidden">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Mi perfil</h1>
        <p className="text-sm text-default-500 mt-1">
          Tus datos y las credenciales que necesitás para publicar imágenes
          del registry.
        </p>
      </header>

      <div className="flex-shrink-0">
        <ProfileTabs value={view} onChange={setView} />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {renderView(view)}
      </div>
    </div>
  );
}
