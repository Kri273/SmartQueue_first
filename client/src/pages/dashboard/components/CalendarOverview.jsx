import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { Scheduler } from "calendarkit-pro";
import "calendarkit-pro/styles.css";
import { serviceColors } from "../../../utils/bookingEvents.js";
import { DashboardStatCard, PanelHeader } from "./DashboardPrimitives.jsx";

export function CalendarOverview(props) {
  const {
    bookings,
    calendarEvents,
    calendarView,
    localTimezone,
    calendarTranslationsEt,
    calendarToolbar,
    employeeFilter,
    employees,
    getDateLabel,
    getTimeLabel,
    language,
    locale,
    onCalendarDateChange,
    onCalendarEventClick,
    selectedDate,
    services,
    setEmployeeFilter,
    setSelectedBooking,
    setView,
    t,
    theme,
    todaysBookings,
    upcomingBooking,
    waitingList,
    weeklyOccupancy,
  } = props;
  return <>
    {(!employees.length || !services.length) && (
      <div className="dashboard-setup-callout">
        <div>
          <strong>{t.setupWorkspace}</strong>
          <p>{t.businessSetup}</p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => setView("availability")}
        >
          {t.getStarted}
        </button>
      </div>
    )}

    <div className="dashboard-overview-grid">
      <section className="dashboard-panel dashboard-calendar-panel">
        <div className="dashboard-panel-filters">
          <label
            className="sr-only"
            htmlFor="calendar-employee-filter"
          >
            {t.filterEmployee}
          </label>
          <select
            id="calendar-employee-filter"
            value={employeeFilter}
            onChange={(event) =>
              setEmployeeFilter(event.target.value)
            }
          >
            <option value="all">{t.allEmployees}</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </div>
        <div className="dashboard-calendar">
          <div className="dashboard-compact-datepicker">
            <DayPicker
              mode="single"
              selected={selectedDate}
              onSelect={(date) => date && onCalendarDateChange(date)}
              weekStartsOn={language === "et" ? 1 : 0}
              locale={locale}
            />
          </div>
          {bookings.length === 0 && employees.length === 0 ? (
            <div className="calendar-empty-state">
              <p>{t.calendarNoBookings}</p>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setView("availability")}
              >
                {t.getStarted}
              </button>
            </div>
          ) : (
            <Scheduler
              events={calendarEvents}
              view={calendarView}
              date={selectedDate}
              onDateChange={onCalendarDateChange}
              onEventClick={onCalendarEventClick}
              timezone={localTimezone}
              locale={locale}
              language="en"
              translations={
                language === "et" ? calendarTranslationsEt : undefined
              }
              theme="calm"
              mode={theme === "dark" ? "dark" : "light"}
              layout="focus"
              components={{ Toolbar: calendarToolbar }}
              readOnly
              hideViewSwitcher
              dayStartHour={8}
              dayEndHour={19}
              slotDuration={30}
              className="smartqueue-scheduler"
            />
          )}
        </div>
        <div className="dashboard-calendar-footer">
          <div className="dashboard-legend">
            {services
              .filter((service) => service.isActive)
              .slice(0, serviceColors.length)
              .map((service, index) => (
                <span key={service.id}>
                  <i
                    style={{
                      backgroundColor:
                        service.color || serviceColors[index % serviceColors.length],
                    }}
                  />
                  {service.name}
                </span>
              ))}
          </div>
        </div>
      </section>

    </div>

    <section
      className="dashboard-stats-grid"
      aria-label={t.weekTitle}
    >
      <DashboardStatCard
        label={t.scheduledBookings}
        value={todaysBookings.length}
        detail={`${bookings.filter((booking) => ["PENDING", "CONFIRMED"].includes(booking.status)).length} ${t.thisWeek}`}
      />
      <DashboardStatCard
        label={t.waitingClients}
        value={waitingList.length}
        detail={t.waitingAverage}
      />
      <DashboardStatCard
        label={t.occupancy}
        value={`${weeklyOccupancy}%`}
        detail={t.thisWeek}
      />
      <DashboardStatCard
        label={t.nextBooking}
        value={
          upcomingBooking
            ? getTimeLabel(
                upcomingBooking.startAt,
                localTimezone,
                language,
              )
            : "—"
        }
        detail={upcomingBooking?.customer?.name ?? t.noNextBooking}
        valueClassName="dashboard-stat-time"
      />
    </section>

    <div className="dashboard-side-panels">
      <section className="dashboard-panel dashboard-agenda-panel">
        <PanelHeader
          title={t.todaysAgenda}
          meta={getDateLabel(new Date(), localTimezone, language, {
            day: "numeric",
            month: "long",
          })}
        />
        {todaysBookings.length ? (
          <ul className="dashboard-agenda-list">
            {todaysBookings.slice(0, 6).map((booking, index) => (
              <li key={booking.id}>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(booking)}
                >
                  <span className="agenda-time">
                    {getTimeLabel(
                      booking.startAt,
                      localTimezone,
                      language,
                    )}
                  </span>
                  <i
                    style={{
                      backgroundColor:
                        booking.service?.color ||
                        serviceColors[index % serviceColors.length],
                    }}
                  />
                  <span className="agenda-details">
                    <strong>{booking.customer.name}</strong>
                    <small>
                      {booking.serviceName} ·{" "}
                      {booking.durationMinutes} {t.minutes}
                    </small>
                  </span>
                  <span className="agenda-chevron">›</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dashboard-empty-copy">
            {t.noBookingsToday}
          </p>
        )}
      </section>

      <section className="dashboard-panel dashboard-queue-panel">
        <PanelHeader
          title={t.liveQueue}
          description={t.walkInQueue}
          count={waitingList.length}
          countClassName="queue-count"
        />
        {waitingList.length ? (
          <ol className="dashboard-queue-list">
            {waitingList.slice(0, 5).map((entry, index) => (
              <li key={entry.id}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{entry.customer?.name}</strong>
                <small>{entry.service?.name ?? ""}</small>
              </li>
            ))}
          </ol>
        ) : (
          <p className="dashboard-empty-copy">{t.noQueue}</p>
        )}
      </section>
    </div>

  </>;
}
