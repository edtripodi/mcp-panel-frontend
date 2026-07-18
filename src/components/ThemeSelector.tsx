import { Button } from "@heroui/button";
import { Modal, ModalBody, ModalContent, ModalHeader } from "@heroui/modal";
import { Check, ChevronDown, Palette } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CUSTOM_BASE_COLORS,
  generateCustomPalette,
  type CustomBaseKey,
} from "../lib/customPalette";
import { useThemeMode, type ThemeMode, type ThemePalette } from "../lib/theme";

// Personalizable siempre al final — es la única que dispara el modal.
const PALETTES: { key: ThemePalette; label: string }[] = [
  { key: "default", label: "Predeterminado" },
  { key: "dracula", label: "Dracula" },
  { key: "polaroid", label: "Polaroid" },
  { key: "solarized", label: "Solarized" },
  { key: "monokai", label: "Monokai" },
  { key: "onedark", label: "One Dark" },
  { key: "naruto", label: "Naruto" },
  { key: "custom", label: "Personalizable" },
];

/** Menú desplegable inline que va en el popover del avatar. El modo
 *  claro/oscuro sale del toggle general del sidebar; acá sólo se
 *  elige la paleta. Personalizable abre el modal de configuración. */
export function ThemeSelector() {
  const { palette, mode, customBase, setPalette, setCustomBase } =
    useThemeMode();
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        listRef.current?.contains(t) ||
        triggerRef.current?.contains(t)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const current = PALETTES.find((p) => p.key === palette) ?? PALETTES[0];

  const handlePick = (p: ThemePalette) => {
    setOpen(false);
    if (p === "custom") {
      setModalOpen(true);
      return;
    }
    setPalette(p);
  };

  return (
    <>
      <div className="px-3 pt-1.5 pb-1 flex items-center gap-1.5 text-[11px] text-default-500 uppercase tracking-wider">
        <Palette size={12} />
        <span>Tema</span>
      </div>
      <div className="px-1 pb-1 relative">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm text-foreground hover:bg-default-100 transition text-left"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className="truncate">{current.label}</span>
          <ChevronDown
            size={14}
            className={`shrink-0 text-default-400 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
        {open && (
          <div
            ref={listRef}
            role="listbox"
            className="mt-1 rounded-md border border-divider bg-content1 shadow-md p-1 flex flex-col"
          >
            {PALETTES.map((p) => {
              const active = p.key === palette;
              return (
                <button
                  key={p.key}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => handlePick(p.key)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition text-left ${
                    active
                      ? "bg-primary-100 text-primary font-medium"
                      : "text-foreground hover:bg-default-100"
                  }`}
                >
                  <span
                    className={`inline-flex w-3 shrink-0 items-center justify-center ${
                      active ? "" : "opacity-0"
                    }`}
                  >
                    <Check size={12} />
                  </span>
                  <span className="truncate">{p.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <CustomColorModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        currentBase={customBase}
        mode={mode}
        onAccept={(k) => {
          setCustomBase(k);
          setPalette("custom");
          setModalOpen(false);
        }}
      />
    </>
  );
}

interface CustomModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBase: CustomBaseKey;
  mode: ThemeMode;
  onAccept: (k: CustomBaseKey) => void;
}

function CustomColorModal({
  isOpen,
  onClose,
  currentBase,
  mode,
  onAccept,
}: CustomModalProps) {
  const [selected, setSelected] = useState<CustomBaseKey>(currentBase);

  useEffect(() => {
    if (isOpen) setSelected(currentBase);
  }, [isOpen, currentBase]);

  const base = useMemo(
    () =>
      CUSTOM_BASE_COLORS.find((c) => c.key === selected) ??
      CUSTOM_BASE_COLORS[0],
    [selected],
  );
  const preview = useMemo(
    () => generateCustomPalette(base.hex, mode),
    [base.hex, mode],
  );
  const primaryDefaultIdx = mode === "light" ? 5 : 4;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="2xl" placement="center">
      <ModalContent>
        <ModalHeader className="flex-col items-start gap-0.5 px-5 pt-5 pb-2">
          <span className="text-lg font-semibold">Tema personalizable</span>
          <span className="text-xs text-default-500 font-normal">
            Elegí el color base — la paleta se genera con distintas gamas del
            color al estilo sepia. Modo actual:{" "}
            {mode === "light" ? "claro" : "oscuro"}.
          </span>
        </ModalHeader>
        <ModalBody className="pb-5 space-y-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-default-500 mb-2">
              Color base
            </p>
            <div className="grid grid-cols-7 gap-2">
              {CUSTOM_BASE_COLORS.map((c) => {
                const active = c.key === selected;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setSelected(c.key)}
                    aria-label={c.label}
                    className={`aspect-square rounded-lg border-2 flex items-center justify-center transition ${
                      active
                        ? "border-foreground scale-105 shadow-md"
                        : "border-transparent hover:scale-105"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {active && (
                      <Check size={18} className="text-white drop-shadow" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-default-500 mt-2">
              Seleccionado: <span className="font-medium">{base.label}</span>
            </p>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider text-default-500 mb-2">
              Preview de paleta
            </p>
            <PalettePreview
              swatches={preview.swatches}
              primaryHex={preview.swatches.primary[primaryDefaultIdx]}
              baseLabel={base.label.toLowerCase()}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-divider">
            <Button variant="light" onPress={onClose}>
              Cancelar
            </Button>
            <Button color="primary" onPress={() => onAccept(selected)}>
              Aceptar
            </Button>
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

interface PreviewProps {
  swatches: ReturnType<typeof generateCustomPalette>["swatches"];
  primaryHex: string;
  baseLabel: string;
}

function PalettePreview({ swatches, primaryHex, baseLabel }: PreviewProps) {
  return (
    <div className="space-y-3">
      <ScaleRow label="Primario" hexes={swatches.primary} />
      <ScaleRow label="Secundario" hexes={swatches.secondary} />
      <ScaleRow label="Neutro" hexes={swatches.default} />
      <div className="grid grid-cols-5 gap-2">
        <SwatchTile label="Fondo" hex={swatches.background} />
        <SwatchTile label="Texto" hex={swatches.foreground} />
        <SwatchTile label="Éxito" hex={swatches.success} />
        <SwatchTile label="Aviso" hex={swatches.warning} />
        <SwatchTile label="Error" hex={swatches.danger} />
      </div>
      <div
        className="rounded-md p-3 border border-divider"
        style={{
          backgroundColor: swatches.background,
          color: swatches.foreground,
        }}
      >
        <p className="text-sm mb-2">
          Vista previa sobre fondo del tema {baseLabel}.
        </p>
        <div className="flex items-center gap-2">
          <span
            className="px-2 py-0.5 text-xs rounded-md text-white"
            style={{ backgroundColor: primaryHex }}
          >
            Acción primaria
          </span>
          <span
            className="px-2 py-0.5 text-xs rounded-md border"
            style={{
              borderColor: swatches.foreground,
              color: swatches.foreground,
            }}
          >
            Neutra
          </span>
        </div>
      </div>
    </div>
  );
}

function ScaleRow({ label, hexes }: { label: string; hexes: string[] }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-default-500 mb-1">
        {label}
      </p>
      <div className="flex rounded-md overflow-hidden h-6 border border-divider">
        {hexes.map((hex, i) => (
          <div
            key={i}
            className="flex-1"
            style={{ backgroundColor: hex }}
            title={hex}
          />
        ))}
      </div>
    </div>
  );
}

function SwatchTile({ label, hex }: { label: string; hex: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="w-full h-8 rounded-md border border-divider"
        style={{ backgroundColor: hex }}
        title={hex}
      />
      <span className="text-[10px] text-default-500">{label}</span>
    </div>
  );
}
