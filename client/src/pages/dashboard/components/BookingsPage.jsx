import { subDays } from "date-fns";
import { bookingStatuses, getBookingCustomerName } from "../../../utils/bookingEvents.js";
import { DashboardIcon } from "./DashboardIcon.jsx";
import { BookingStatus } from "./DashboardPrimitives.jsx";

export function BookingsPage(props) {
  const {
    bookings,
    rangeStart,
    rangeEnd,
    isChangingWeek,
    loadError,
    onRetry,
    onWeekChange,
    employeeFilter,
    employees,
    filteredBookings,
    getDateLabel,
    getStatusLabel,
    getTimeLabel,
    language,
    localTimezone,
    setEmployeeFilter,
    setSelectedBooking,
    setStatusFilter,
    statusFilter,
    t,
  } = props;

  const weekLabel = new Intl.DateTimeFormat(language === "et" ? "et-EE" : "en-GB", {
    timeZone: localTimezone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatRange(rangeStart, subDays(rangeEnd, 1));

  return <section className="dashboard-panel dashboard-bookings-panel" aria-labelledby="bookings-heading">
    <header className="dashboard-bookings-heading">
      <h1 className="dashboard-section-title" id="bookings-heading">{t.bookings}</h1>
      <div className="dashboard-bookings-period">
        <button type="button" className="dashboard-bookings-week-arrow" aria-label={t.previousWeek} onClick={() => onWeekChange(-1)}>
          <DashboardIcon name="chevronLeft" />
        </button>
        <button
          type="button"
          className="dashboard-bookings-week-label"
          title={t.returnToCurrentWeek}
          onClick={() => onWeekChange(0)}
        >
          <span aria-live="polite">{weekLabel}</span>
          <span className="sr-only"> · {t.returnToCurrentWeek}</span>
        </button>
        <button type="button" className="dashboard-bookings-week-arrow" aria-label={t.nextWeek} onClick={() => onWeekChange(1)}>
          <DashboardIcon name="chevronRight" />
        </button>
      </div>
    </header>
    <div className="dashboard-list-filters">
      <label>
        <span>{t.filterEmployee}</span>
        <span className="dashboard-filter-control">
          <select
            value={employeeFilter}
            onChange={(event) => setEmployeeFilter(event.target.value)}
          >
            <option value="all">{t.allEmployees}</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
          <DashboardIcon name="chevronDown" />
        </span>
      </label>
      <label>
        <span>{t.filterStatus}</span>
        <span className="dashboard-filter-control">
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">{t.allStatuses}</option>
            {bookingStatuses.map((status) => (
              <option key={status} value={status}>
                {getStatusLabel(status, t)}
              </option>
            ))}
          </select>
          <DashboardIcon name="chevronDown" />
        </span>
      </label>
    </div>
    {isChangingWeek ? (
      loadError ? (
        <div className="dashboard-error-state" role="alert">
          <p>{loadError}</p>
          <button type="button" className="secondary-button" onClick={onRetry}>{t.retry}</button>
        </div>
      ) : (
        <p className="dashboard-empty-copy" role="status">{t.loading}</p>
      )
    ) : filteredBookings.length ? (
      <div className="dashboard-table-wrap" role="region" aria-label={t.bookingsTable} tabIndex={0}>
        <table className="dashboard-bookings-table">
          <thead>
            <tr>
              <th scope="col">{t.bookingTableTime}</th>
              <th scope="col">{t.customerName}</th>
              <th scope="col">{t.bookingTableService}</th>
              <th scope="col">{t.bookingTableEmployee}</th>
              <th scope="col">{t.bookingStatus}</th>
              <th scope="col" aria-label={t.bookingDetails} />
            </tr>
          </thead>
          <tbody>
            {filteredBookings.map((booking) => (
              <tr key={booking.id}>
                <td>
                  <strong>
                    {getDateLabel(
                      booking.startAt,
                      localTimezone,
                      language,
                      { day: "numeric", month: "short" },
                    )}
                  </strong>
                  <span>
                    {getTimeLabel(
                      booking.startAt,
                      localTimezone,
                      language,
                    )}{" "}
                    –{" "}
                    {getTimeLabel(
                      booking.endAt,
                      localTimezone,
                      language,
                    )}
                  </span>
                </td>
                <td>
                  <strong>{getBookingCustomerName(booking, t.customerDetailsRemoved)}</strong>
                  {booking.customer?.email && <span>{booking.customer.email}</span>}
                </td>
                <td>{booking.serviceName}</td>
                <td>{booking.employee.name}</td>
                <td>
                  <BookingStatus
                    status={booking.status}
                    label={getStatusLabel(booking.status, t)}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="table-action-button"
                    onClick={() => setSelectedBooking(booking)}
                  >
                    {t.bookingDetails}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="dashboard-empty-copy dashboard-bookings-empty">
        <p>
          {bookings.length ? t.noBookingsFiltered : t.noBookingsRange}
        </p>
      </div>
    )}
  </section>;
}
