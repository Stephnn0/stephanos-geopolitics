import type { ReactNode } from "react";
import { CloseIcon } from "../icons";

type Props = { title: string; status?: string; tools?: ReactNode; onClose: () => void; children: ReactNode };

/** Beside the globe: what colors it, and its legend. */
export function LayerPanel({ title, status, tools, onClose, children }: Props) {
  return (
    <section
      className="filters" aria-label={title}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        <h3>{title}</h3>
        <span className="muted" role="status">{status}</span>
        {tools}
        <button className="filters-close" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><CloseIcon /></button>
      </header>
      <div className="filters-body">{children}</div>
    </section>
  );
}
