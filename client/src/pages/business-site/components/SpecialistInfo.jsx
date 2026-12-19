import { useEffect, useId, useRef, useState } from "react";

export function SpecialistInfo({ description, label }) {
  const [isOpen, setIsOpen] = useState(false);
  const popoverId = useId();
  const infoRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    function dismissOutside(event) {
      if (!infoRef.current?.contains(event.target)) setIsOpen(false);
    }

    function dismissOnEscape(event) {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [isOpen]);

  return (
    <div
      className="business-specialist-info"
      ref={infoRef}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        aria-controls={popoverId}
        aria-expanded={isOpen}
        aria-label={label}
        className="business-specialist-info-button"
        onClick={() => setIsOpen((open) => !open)}
        ref={buttonRef}
        type="button"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5m0-8h.01" />
        </svg>
      </button>
      <div
        aria-label={label}
        className="business-specialist-popover"
        hidden={!isOpen}
        id={popoverId}
        role="region"
        tabIndex={0}
      >
        {description}
      </div>
    </div>
  );
}
