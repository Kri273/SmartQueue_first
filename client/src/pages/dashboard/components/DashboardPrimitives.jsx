export function DashboardStatCard({ label, value, detail, valueClassName = "" }) {
  return (
    <article className="dashboard-stat-card">
      <span>{label}</span>
      <strong className={valueClassName}>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

export function PanelHeader({
  title,
  description,
  meta,
  count,
  countClassName = "settings-count",
}) {
  return (
    <div className="dashboard-panel-heading">
      <div>
        <h2>{title}</h2>
        {description && <span>{description}</span>}
      </div>
      {meta && <span>{meta}</span>}
      {count !== undefined && (
        <span className={countClassName}>{count}</span>
      )}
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
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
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
