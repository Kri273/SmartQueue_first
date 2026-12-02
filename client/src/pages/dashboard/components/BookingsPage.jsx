import { BookingStatus } from "./DashboardPrimitives.jsx";

export function BookingsPage(props) {
  const {
    bookings,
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

  return <section className="dashboard-panel dashboard-bookings-panel">
    <div className="dashboard-list-filters">
      <label>
        <span>{t.filterEmployee}</span>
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
      </label>
      <label>
        <span>{t.filterStatus}</span>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="all">{t.allStatuses}</option>
          {[
            "PENDING",
            "CONFIRMED",
            "CANCELLED",
            "COMPLETED",
            "NO_SHOW",
          ].map((status) => (
            <option key={status} value={status}>
              {getStatusLabel(status, t)}
            </option>
          ))}
        </select>
      </label>
    </div>
    {filteredBookings.length ? (
      <div className="dashboard-table-wrap">
        <table className="dashboard-bookings-table">
          <thead>
            <tr>
              <th>{t.chooseDate}</th>
              <th>{t.customerName}</th>
              <th>{t.chooseService}</th>
              <th>{t.chooseEmployee}</th>
              <th>{t.bookingStatus}</th>
              <th>{t.account}</th>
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
                  <strong>{booking.customer.name}</strong>
                  <span>{booking.customer.email}</span>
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
