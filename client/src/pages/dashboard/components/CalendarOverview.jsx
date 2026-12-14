import { Scheduler } from "calendarkit-pro";
import "calendarkit-pro/styles.css";
import { isSameWeek } from "date-fns";
import { useMemo } from "react";
import { getBookingCustomerName, serviceColors } from "../../../utils/bookingEvents.js";
import { DashboardStatCard, PanelHeader } from "./DashboardPrimitives.jsx";
import { DashboardDateNavigator } from "./DashboardDateNavigator.jsx";
import { DashboardIcon } from "./DashboardIcon.jsx";

const dayStartHour = 8;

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
    getTimeLabel,
    isChangingWeek,
    language,
    locale,
    onCalendarDateChange,
    onEmployeeFilterChange,
    onCalendarEventClick,
    selectedDate,
    services,
    setSelectedBooking,
    setView,
    t,
    theme,
    todaysBookings,
    upcomingBooking,
    weeklyOccupancy,
  } = props;
  const schedulerLocale = useMemo(() => ({
    ...locale,
    localize: {
      ...locale.localize,
      day: (day, options) => locale.localize.day(
        day,
        options?.width === "abbreviated" ? { ...options, width: "short" } : options,
      ),
    },
  }), [locale]);
  const isCurrentWeek = isSameWeek(selectedDate, new Date(), { weekStartsOn: 1 });
  const weeklyBookingCount = bookings.filter(({ status }) =>
    status === "PENDING" || status === "CONFIRMED",
  ).length;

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

    <section className="dashboard-stats-grid" aria-label={t.weekTitle}>
      <DashboardStatCard
        label={t.scheduledBookings}
        value={todaysBookings.length}
        info={t.todaysBookingsInfo}
        infoLabel={t.bookingCountInfo}
      />
      <DashboardStatCard
        label={isCurrentWeek ? t.thisWeeksBookings : t.selectedWeeksBookings}
        value={isChangingWeek ? "—" : weeklyBookingCount}
        info={t.weeklyBookingsInfo}
        infoLabel={t.bookingCountInfo}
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
        detail={upcomingBooking ? getBookingCustomerName(upcomingBooking, t.customerDetailsRemoved) : t.noNextBooking}
        valueClassName="dashboard-stat-time"
      />
    </section>

    <section className="dashboard-panel dashboard-calendar-panel" aria-label={t.calendar}>
      <div className="dashboard-calendar">
        <div className="dashboard-calendar-sidebar">
          <DashboardDateNavigator
            selectedDate={selectedDate}
            onSelectDate={onCalendarDateChange}
            language={language}
            locale={locale}
            label={t.chooseDate}
          />
          <section className="dashboard-panel dashboard-agenda-panel">
            <PanelHeader title={t.todaysAgenda} />
            {todaysBookings.length ? (
              <ul className="dashboard-agenda-list">
                {todaysBookings.slice(0, 6).map((booking, index) => (
                  <li key={booking.id}>
                    <button type="button" onClick={() => setSelectedBooking(booking)}>
                      <span className="agenda-time">
                        {getTimeLabel(booking.startAt, localTimezone, language)}
                      </span>
                      <i
                        style={{
                          backgroundColor:
                            booking.service?.color ||
                            serviceColors[index % serviceColors.length],
                        }}
                      />
                      <span className="agenda-details">
                        <strong>{getBookingCustomerName(booking, t.customerDetailsRemoved)}</strong>
                        <small>
                          {booking.serviceName} · {booking.durationMinutes} {t.minutes}
                        </small>
                      </span>
                      <span className="agenda-chevron" aria-hidden="true">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dashboard-empty-copy">{t.noBookingsToday}</p>
            )}
          </section>
          {employees.length > 0 && (
            <label className="dashboard-employee-filter">
              <span>{t.filterEmployee}</span>
              <span className="dashboard-filter-control">
                <select
                  value={employeeFilter}
                  onChange={(event) => onEmployeeFilterChange(event.target.value)}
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
          )}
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
            locale={schedulerLocale}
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
            dayStartHour={dayStartHour}
            dayEndHour={19}
            scrollToHour={dayStartHour}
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

  </>;
}
