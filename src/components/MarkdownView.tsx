import ReactMarkdown from "react-markdown";
import type { ComponentProps } from "react";
import remarkGfm from "remark-gfm";

export interface MarkdownViewProps {
  source: string;
}

/** Renderer de markdown con GFM (tablas, checkboxes, autolinks). Aplica
 *  estilos mínimos vía componentes inline — no requiere `tailwindcss-typography`.
 *  Colores en tokens HeroUI (regla 12), así dark/light funciona solo. */
export function MarkdownView({ source }: MarkdownViewProps) {
  return (
    <div className="text-sm text-foreground">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {source}
      </ReactMarkdown>
    </div>
  );
}

// react-markdown v9 no usa `inline` como prop; detectamos code-block vs code
// inline mirando si hay newlines en children.
function CodeRenderer(props: ComponentProps<"code">) {
  const text = typeof props.children === "string" ? props.children : "";
  const isBlock = text.includes("\n");
  if (isBlock) {
    return (
      <code
        className="block bg-default-100 p-3 rounded text-xs overflow-x-auto whitespace-pre"
        {...props}
      />
    );
  }
  return (
    <code className="bg-default-100 px-1.5 py-0.5 rounded text-xs" {...props} />
  );
}

const COMPONENTS = {
  h1: (props: ComponentProps<"h1">) => (
    <h1 className="text-xl md:text-2xl font-bold mt-4 mb-2 first:mt-0" {...props} />
  ),
  h2: (props: ComponentProps<"h2">) => (
    <h2 className="text-lg md:text-xl font-semibold mt-3 mb-2 first:mt-0" {...props} />
  ),
  h3: (props: ComponentProps<"h3">) => (
    <h3 className="text-base md:text-lg font-semibold mt-3 mb-1 first:mt-0" {...props} />
  ),
  h4: (props: ComponentProps<"h4">) => (
    <h4 className="text-sm md:text-base font-semibold mt-2 mb-1 first:mt-0" {...props} />
  ),
  p: (props: ComponentProps<"p">) => (
    <p className="my-2 leading-relaxed" {...props} />
  ),
  ul: (props: ComponentProps<"ul">) => (
    <ul className="list-disc pl-6 my-2 space-y-1" {...props} />
  ),
  ol: (props: ComponentProps<"ol">) => (
    <ol className="list-decimal pl-6 my-2 space-y-1" {...props} />
  ),
  li: (props: ComponentProps<"li">) => <li className="leading-relaxed" {...props} />,
  code: CodeRenderer,
  pre: (props: ComponentProps<"pre">) => <pre className="my-2" {...props} />,
  a: (props: ComponentProps<"a">) => (
    <a
      className="text-primary underline hover:no-underline"
      target="_blank"
      rel="noreferrer"
      {...props}
    />
  ),
  blockquote: (props: ComponentProps<"blockquote">) => (
    <blockquote
      className="border-l-4 border-default-200 pl-4 my-2 italic text-default-600"
      {...props}
    />
  ),
  table: (props: ComponentProps<"table">) => (
    <div className="overflow-x-auto my-2">
      <table
        className="min-w-full text-sm border-collapse border border-default-200"
        {...props}
      />
    </div>
  ),
  th: (props: ComponentProps<"th">) => (
    <th
      className="border border-default-200 px-2 py-1 bg-default-100 text-left font-semibold"
      {...props}
    />
  ),
  td: (props: ComponentProps<"td">) => (
    <td className="border border-default-200 px-2 py-1 align-top" {...props} />
  ),
  hr: (props: ComponentProps<"hr">) => (
    <hr className="my-3 border-divider" {...props} />
  ),
  strong: (props: ComponentProps<"strong">) => (
    <strong className="font-semibold" {...props} />
  ),
  em: (props: ComponentProps<"em">) => <em className="italic" {...props} />,
};
