import { useEffect, useRef, useState } from "react";
import { getBookingCustomerName } from "../../../utils/bookingEvents.js";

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
  recentBookings,
  upcomingBookings,
  getDateLabel,
  getTimeLabel,
  language,
  timezone,
  onBookingClick,
  t,
}) {
  const storageKey = `smartQueueReadBookings:${businessId}`;
  const [panel, setPanel] = useState(null);
  const [readIds, setReadIds] = useState(() => getStoredReadIds(storageKey));
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const isOpen = panel !== null;

  useEffect(() => {
    if (!isOpen) return undefined;

    function closeOnOutsideClick(event) {
      if (!containerRef.current?.contains(event.target)) setPanel(null);
    }

    function closeOnEscape(event) {
      if (event.key !== "Escape" || !containerRef.current?.contains(event.target)) return;
      setPanel(null);
      triggerRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const unreadIds = recentBookings.map(({ id }) => id).filter((id) => !readIds.includes(id));
  const showingNew = Boolean(panel?.unreadIds.length);
  const title = showingNew ? t.newBookings : t.notificationUpcomingBookings;
  const bookings = !panel
    ? []
    : showingNew
      ? recentBookings.filter(({ id }) => panel.unreadIds.includes(id))
      : upcomingBookings.filter(({ startAt }) => Date.parse(startAt) >= panel.openedAt);

  function toggleMenu() {
    if (isOpen) {
      setPanel(null);
      return;
    }

    setPanel({ unreadIds, openedAt: Date.now() });
    if (!unreadIds.length) return;

    const nextReadIds = recentBookings.map(({ id }) => id);
    setReadIds(nextReadIds);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextReadIds));
    } catch (error) {
      console.error("Could not save dashboard notification state:", error);
    }
  }

  const unreadLabel =
    unreadIds.length > 0
      ? `${t.notifications}, ${unreadIds.length}`
      : t.notifications;

  return (
    <div className="dashboard-notifications" ref={containerRef}>
      <button
        type="button"
        ref={triggerRef}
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
        {unreadIds.length > 0 && <span className="notification-dot" aria-hidden="true" />}
      </button>

      {isOpen && (
        <section
          className="notification-popover"
          role="dialog"
          aria-label={title}
        >
          <div className="notification-popover-heading">
            <strong>{title}</strong>
            {bookings.length > 0 && <span>{bookings.length}</span>}
          </div>
          {bookings.length ? (
            <ul>
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPanel(null);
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
                    <strong>{getBookingCustomerName(booking, t.customerDetailsRemoved)}</strong>
                    <span>
                      {booking.serviceName} · {booking.employee.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notification-empty">
              {showingNew ? t.noNewBookings : t.noNotificationUpcomingBookings}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
