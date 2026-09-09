export type ProfileView =
  | "perfil"
  | "seguridad"
  | "accesos"
  | "actividad"
  | "tokens"
  | "hosts"
  | "descargas"
  | "tiempo";

export const PROFILE_VIEW_VALUES: readonly ProfileView[] = [
  "perfil",
  "seguridad",
  "accesos",
  "actividad",
  "tokens",
  "hosts",
  "descargas",
  "tiempo",
];

export const PROFILE_VIEW_LABELS: Record<ProfileView, string> = {
  perfil: "Perfil",
  seguridad: "Seguridad",
  accesos: "Accesos",
  actividad: "Actividad",
  tokens: "Tokens",
  hosts: "Hosts",
  descargas: "Descargas",
  tiempo: "Mi tiempo",
};

export interface ProfileTabsProps {
  value: ProfileView;
  onChange: (next: ProfileView) => void;
}

export function ProfileTabs({ value, onChange }: ProfileTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de Mi perfil"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {PROFILE_VIEW_VALUES.map((v) => (
        <ViewTab
          key={v}
          active={value === v}
          onClick={() => onChange(v)}
        >
          {PROFILE_VIEW_LABELS[v]}
        </ViewTab>
      ))}
    </nav>
  );
}

function ViewTab({
  active, onClick, children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "min-h-11 px-4 text-sm transition border-b-2 " + (
          active
            ? "border-primary text-primary font-medium"
            : "border-transparent text-default-500 hover:text-foreground"
        )
      }
    >
      {children}
    </button>
  );
}
