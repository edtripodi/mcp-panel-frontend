import type { NotesView } from "../types/filters";

export interface NotesViewTabsProps {
  value: NotesView;
  onChange: (next: NotesView) => void;
}

export function NotesViewTabs({ value, onChange }: NotesViewTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de notas"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <ViewTab
        active={value === "active"}
        onClick={() => onChange("active")}
      >
        Activas
      </ViewTab>
      <ViewTab
        active={value === "archived"}
        onClick={() => onChange("archived")}
      >
        Archivadas
      </ViewTab>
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
