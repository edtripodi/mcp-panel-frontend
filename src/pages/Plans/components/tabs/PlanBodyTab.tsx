import { MarkdownView } from "../../../../components/MarkdownView";

export interface PlanBodyTabProps {
  body_md: string;
}

export function PlanBodyTab({ body_md }: PlanBodyTabProps) {
  if (!body_md || body_md.trim() === "") {
    return (
      <p className="text-default-500">
        Este plan no tiene body escrito todavía.
      </p>
    );
  }
  return <MarkdownView source={body_md} />;
}
