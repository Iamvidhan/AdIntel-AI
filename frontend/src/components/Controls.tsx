import { useEffect, useId, useRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { X } from "lucide-react";

export function Action({ hint, children, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { hint: string }) {
  const id = useId();

  return (
    <button {...props} type={type} aria-describedby={id} data-hint={hint}>
      {children}
      <span id={id} className="action-hint" aria-hidden="true">{hint}</span>
    </button>
  );
}

export function PreviewDialog({ title, eyebrow, onClose, children }: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="preview-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="preview-content">
        <header className="preview-header">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2 id={titleId}>{title}</h2>
          </div>
          <Action autoFocus className="icon-action" hint="Close preview" aria-label="Close preview" onClick={onClose}>
            <X size={19} />
          </Action>
        </header>
        <div className="preview-body">{children}</div>
      </div>
    </dialog>
  );
}
