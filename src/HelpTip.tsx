import { useId, useState } from "react";

export function HelpTip({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="help">
      <button
        type="button"
        className="help-btn"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
      >
        ?
      </button>
      {open ? (
        <span id={id} className="help-panel" role="note">
          {text}
        </span>
      ) : null}
    </span>
  );
}
