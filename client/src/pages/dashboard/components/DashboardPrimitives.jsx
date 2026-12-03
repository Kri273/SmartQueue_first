import { useEffect, useRef } from "react";

export function DashboardStatCard({ label, value, detail, valueClassName = "" }) {
  return (
    <article className="dashboard-stat-card">
      <span>{label}</span>
      <strong className={valueClassName}>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

export function PanelHeader({ title, description }) {
  return (
    <div className="dashboard-panel-heading">
      <div>
        <h2 className="dashboard-section-title">{title}</h2>
        {description && <span>{description}</span>}
      </div>
    </div>
  );
}

export function BookingStatus({ status, label }) {
  return (
    <span className={`booking-status status-${status.toLowerCase()}`}>
      {label}
    </span>
  );
}

export function ModalFrame({
  className,
  titleId,
  title,
  subtitle,
  closeLabel,
  onClose,
  saving,
  children,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current.focus({ preventScroll: true });

    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  function handleKeyDown(event) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape" && !saving) {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const dialog = dialogRef.current;
    const controls = Array.from(dialog.querySelectorAll(
      "a[href], button, input, select, textarea, [tabindex]",
    )).filter((control) =>
      control.tabIndex >= 0 && !control.matches(":disabled") && control.getClientRects().length > 0,
    );
    const first = controls[0];
    const last = controls.at(-1);
    if (!first) {
      event.preventDefault();
      return;
    }
    const focused = document.activeElement;
    if (event.shiftKey && (focused === first || focused === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && focused === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="dashboard-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className={`dashboard-modal ${className}`}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="dashboard-modal-heading">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="modal-close-button"
            aria-label={closeLabel}
            onClick={onClose}
            disabled={saving}
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
