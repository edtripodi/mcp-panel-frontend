import { Button } from "@heroui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationProps {
  /** Página actual (1-indexed). */
  page: number;
  /** Cantidad total de páginas. Si <= 1 el componente no renderiza nada. */
  totalPages: number;
  /** Callback cuando el user selecciona otra página. */
  onPageChange: (page: number) => void;
  /** Loading state (deshabilita los botones inactivos). */
  isFetching?: boolean;
}

/** Paginación numerada con ellipsis. Reusable cross-sección.
 *  Layout: « 1 … 4 5 [6] 7 8 … 121 »
 *
 *  Decisiones:
 *  - HeroUI size="sm" en todos los botones (CLAUDE.md regla 8).
 *  - Si totalPages <= 7, muestra todas las páginas sin ellipsis.
 *  - Si totalPages > 7, mantiene siempre la primera/última + 1 sibling a
 *    cada lado de la actual; ellipsis donde haya gap > 1. */
export function Pagination({
  page, totalPages, onPageChange, isFetching,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const items = buildPageList(page, totalPages);

  const goPrev = () => {
    if (page > 1) onPageChange(page - 1);
  };
  const goNext = () => {
    if (page < totalPages) onPageChange(page + 1);
  };

  return (
    <nav
      aria-label="Paginación"
      className="flex flex-wrap items-center justify-center gap-1 pt-2"
    >
      <Button
        size="sm"
        variant="light"
        isIconOnly
        aria-label="Página anterior"
        isDisabled={page <= 1 || isFetching}
        onPress={goPrev}
      >
        <ChevronLeft size={14} />
      </Button>

      {items.map((it, idx) => (
        it === "ellipsis" ? (
          <span
            key={`ellipsis-${idx}`}
            aria-hidden="true"
            className="px-1 text-xs text-default-400 select-none"
          >
            …
          </span>
        ) : (
          <Button
            key={it}
            size="sm"
            variant={it === page ? "solid" : "light"}
            color={it === page ? "primary" : "default"}
            isDisabled={isFetching && it !== page}
            aria-label={`Ir a página ${it}`}
            aria-current={it === page ? "page" : undefined}
            onPress={() => {
              if (it !== page) onPageChange(it);
            }}
          >
            {it}
          </Button>
        )
      ))}

      <Button
        size="sm"
        variant="light"
        isIconOnly
        aria-label="Página siguiente"
        isDisabled={page >= totalPages || isFetching}
        onPress={goNext}
      >
        <ChevronRight size={14} />
      </Button>
    </nav>
  );
}

type PageItem = number | "ellipsis";

/** Arma el listado de páginas a renderizar. Siempre incluye 1 y
 *  totalPages; entre medio, 1 sibling a cada lado de la actual.
 *  Mete "ellipsis" donde haya un gap mayor a una página. */
function buildPageList(current: number, total: number): PageItem[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const items: PageItem[] = [1];

  const leftSibling = Math.max(current - 1, 2);
  const rightSibling = Math.min(current + 1, total - 1);

  // Gap entre el 1 y el sibling izquierdo. Si el gap es exactamente
  // 1 (sólo se oculta la página 2), mostramos esa página en vez del
  // ellipsis — más prolijo visualmente.
  if (leftSibling > 3) {
    items.push("ellipsis");
  } else if (leftSibling === 3) {
    items.push(2);
  }

  for (let i = leftSibling; i <= rightSibling; i++) items.push(i);

  // Gap entre el sibling derecho y el total. Misma regla.
  if (rightSibling < total - 2) {
    items.push("ellipsis");
  } else if (rightSibling === total - 2) {
    items.push(total - 1);
  }

  items.push(total);
  return items;
}
