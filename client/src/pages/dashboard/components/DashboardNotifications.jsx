import { useEffect, useMemo, useRef, useState } from "react";

function getStoredReadIds(storageKey) {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === "string")
      : [];
  } catch (error) {
    console.error("Could not read dashboard notification state:", error);
    return [];
  }
}

export function DashboardNotifications({
  businessId,
  bookings,
  getDateLabel,
  getTimeLabel,
  language,
  timezone,
  onBookingClick,
  t,
}) {
  const storageKey = `smartQueueReadBookings:${businessId}`;
  const [isOpen, setIsOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => getStoredReadIds(storageKey));
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    function closeOnOutsideClick(event) {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [isOpen]);

  const unreadCount = useMemo(
    () => bookings.filter((booking) => !readIds.includes(booking.id)).length,
    [bookings, readIds],
  );

  function toggleMenu() {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (!nextOpen) return;

    const nextReadIds = [...new Set(bookings.map(({ id }) => id))];
    setReadIds(nextReadIds);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextReadIds));
    } catch (error) {
      console.error("Could not save dashboard notification state:", error);
    }
  }

  const unreadLabel =
    unreadCount > 0
      ? `${t.notifications}, ${unreadCount}`
      : t.notifications;

  return (
    <div className="dashboard-notifications" ref={containerRef}>
      <button
        type="button"
        className="notification-trigger"
        aria-label={unreadLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={toggleMenu}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="notification-dot" aria-hidden="true" />}
      </button>

      {isOpen && (
        <section
          className="notification-popover"
          role="dialog"
          aria-label={t.newBookings}
        >
          <div className="notification-popover-heading">
            <strong>{t.newBookings}</strong>
            {bookings.length > 0 && <span>{bookings.length}</span>}
          </div>
          {bookings.length ? (
            <ul>
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onBookingClick(booking);
                    }}
                  >
                    <span className="notification-item-time">
                      {getDateLabel(booking.startAt, timezone, language, {
                        day: "numeric",
                        month: "short",
                      })}
                      {" · "}
                      {getTimeLabel(booking.startAt, timezone, language)}
                    </span>
                    <strong>{booking.customer.name}</strong>
                    <span>
                      {booking.serviceName} · {booking.employee.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notification-empty">{t.noNewBookings}</p>
          )}
        </section>
      )}
    </div>
  );
}
