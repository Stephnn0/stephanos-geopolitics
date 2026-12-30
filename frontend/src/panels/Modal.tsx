import { type ReactNode, useEffect, useRef } from "react";
import { CloseIcon } from "../icons";
import { useReturnFocus } from "./useReturnFocus";

type Props = {
  title: string;
  /** A flag, before the title. */
  mark?: ReactNode;
  /** Controls that stay in reach while the content scrolls. */
  tools?: ReactNode;
  /** True while something else lies on top of it. */
  covered?: boolean;
  wide?: boolean;
  /** Which part of the content is showing; another one starts at its top. */
  part?: string;
  onClose: () => void;
  children: ReactNode;
};

/** A window over the page. The page behind it must be inert while it is open. */
export function Modal({ title, mark, tools, covered, wide, part, onClose, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useReturnFocus();
  // Also when it moves on to another subject: what was clicked in the old one is gone.
  useEffect(() => box.current?.focus({ preventScroll: true }), [title]);
  return (
    <div className="modal-backdrop" inert={covered} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="modal" data-wide={wide} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header>
          <h2>{mark} {title}</h2>
          <button className="modal-close" aria-label="Close" onClick={onClose}><CloseIcon /></button>
          {tools}
        </header>
        <div key={`${title} ${part}`} className="modal-body">{children}</div>
      </div>
    </div>
  );
}
