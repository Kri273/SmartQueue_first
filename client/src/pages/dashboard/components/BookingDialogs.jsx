import { format } from "date-fns";
import { useEffect, useState } from "react";
import { useWatch } from "react-hook-form";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { translateError } from "../../../i18n/translations.js";
import { dashboardRequest } from "../../../services/authApi.js";
import { getBusinessToday } from "../../../utils/bookingDates.js";
import { bookingStatuses } from "../../../utils/bookingEvents.js";
import { ModalFrame } from "./DashboardPrimitives.jsx";

export function BookingDialog(props) {
  const {
    activeEmployees,
    activeServices,
    availableBookingEmployees,
    availableSlots,
    availabilityError,
    availabilityLoading,
    bookingDate,
    bookingEmployeeId,
    bookingForm,
    business,
    createBooking,
    getTimeLabel,
    language,
    locale,
    reloadVersion,
    selectedServiceId,
    saving,
    setShowBookingForm,
    setView,
    t,
  } = props;
  const selectedTime = useWatch({
    control: bookingForm.control,
    name: "time",
  });
  const { id: businessId, timezone } = business;
  const [businessToday] = useState(() => getBusinessToday(timezone));
  const [month, setMonth] = useState(businessToday);
  const [monthAvailability, setMonthAvailability] = useState(null);
  const canLoadDates = Boolean(
    selectedServiceId && availableBookingEmployees.some(({ id }) => id === bookingEmployeeId),
  );
  const monthValue = format(month, "yyyy-MM");
  const monthKey = canLoadDates
    ? [businessId, bookingEmployeeId, selectedServiceId, monthValue, reloadVersion, language].join(":")
    : "";
  const currentMonthAvailability = monthAvailability?.key === monthKey ? monthAvailability : null;
  const availableDates = new Set(currentMonthAvailability?.dates ?? []);
  const dateAvailable = bookingDate instanceof Date && availableDates.has(format(bookingDate, "yyyy-MM-dd"));
  const times = dateAvailable ? availableSlots : [];
  const dateLoading = canLoadDates && !currentMonthAvailability;

  useEffect(() => {
    if (!monthKey) return undefined;
    const controller = new AbortController();
    const query = new URLSearchParams({
      businessId,
      employeeId: bookingEmployeeId,
      serviceId: selectedServiceId,
      month: monthValue,
    });
    dashboardRequest(`/dashboard/availability/dates?${query}`, { signal: controller.signal })
      .then(({ dates }) => {
        if (!controller.signal.aborted) {
          setMonthAvailability({ key: monthKey, dates: Array.isArray(dates) ? dates : [] });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setMonthAvailability({ key: monthKey, error: translateError(error, language) });
        }
      });
    return () => controller.abort();
  }, [businessId, bookingEmployeeId, selectedServiceId, monthValue, monthKey, language]);

  function selectDate(date) {
    if (date && date.getTime() === bookingDate?.getTime()) return;
    bookingForm.setValue("date", date, { shouldDirty: true });
    bookingForm.setValue("time", "");
    bookingForm.clearErrors(["date", "time", "root.server"]);
  }

  function changeService(event) {
    const assigned = activeServices.find(({ id }) => id === event.target.value)?.employeeServices;
    if (!assigned?.some(({ employeeId }) => employeeId === bookingEmployeeId)) {
      bookingForm.setValue("employeeId", "");
    }
    selectDate(null);
  }

  const timeAvailable = times.some(({ startAt }) => getTimeLabel(startAt, timezone, language) === selectedTime);

  return (
    <ModalFrame
      className="booking-modal"
      titleId="booking-modal-title"
      title={t.bookingTitle}
      closeLabel={t.close}
      onClose={() => setShowBookingForm(false)}
      saving={saving}
    >
      {!activeEmployees.length || !activeServices.length ? (
        <div className="dashboard-empty-copy">
          <p>{!activeEmployees.length ? t.noEmployees : t.noServices}</p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setShowBookingForm(false);
              setView("availability");
            }}
          >
            {t.getStarted}
          </button>
        </div>
      ) : (
        <form
          className="booking-form"
          onSubmit={createBooking}
          onChange={() => {
            if (bookingForm.formState.errors.root?.server) {
              bookingForm.clearErrors("root.server");
            }
          }}
        >
          {bookingForm.formState.errors.root?.server && (
            <div className="dashboard-alert is-error" role="alert">
              {bookingForm.formState.errors.root.server.message}
            </div>
          )}
          <div className="form-two-columns">
            <label>
              <span>{t.customerName}</span>
              <input
                {...bookingForm.register("customerName")}
                autoComplete="name"
                maxLength={160}
              />
              {bookingForm.formState.errors.customerName && (
                <small className="field-error">
                  {bookingForm.formState.errors.customerName.message}
                </small>
              )}
            </label>
            <label>
              <span>{t.customerEmail}</span>
              <input
                type="email"
                {...bookingForm.register("customerEmail")}
                autoComplete="email"
                maxLength={320}
              />
              {bookingForm.formState.errors.customerEmail && (
                <small className="field-error">
                  {bookingForm.formState.errors.customerEmail.message}
                </small>
              )}
            </label>
          </div>
          <label>
            <span>{t.customerPhone}</span>
            <input
              type="tel"
              {...bookingForm.register("customerPhone")}
              maxLength={40}
            />
          </label>
          <div className="form-two-columns">
            <label>
              <span>{t.chooseService}</span>
              <select {...bookingForm.register("serviceId", { onChange: changeService })}>
                <option value="">{t.chooseService}</option>
                {activeServices.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} · {service.durationMinutes} {t.minutes}
                  </option>
                ))}
              </select>
              {bookingForm.formState.errors.serviceId && (
                <small className="field-error">
                  {bookingForm.formState.errors.serviceId.message}
                </small>
              )}
            </label>
            <label>
              <span>{t.chooseEmployee}</span>
              <select
                {...bookingForm.register("employeeId", { onChange: () => selectDate(null) })}
                disabled={!availableBookingEmployees.length}
                    >
                <option value="">{t.chooseEmployee}</option>
                {availableBookingEmployees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
              </select>
              {bookingForm.formState.errors.employeeId && (
                <small className="field-error">
                  {bookingForm.formState.errors.employeeId.message}
                </small>
              )}
              {selectedServiceId && !availableBookingEmployees.length && (
                <small className="field-error">
                  {t.noAvailableEmployees}
                </small>
              )}
            </label>
          </div>
          <div className="booking-date-time-row">
            <div className="booking-datepicker">
              <span className="form-label">{t.chooseDate}</span>
              <DayPicker
                mode="single"
                required
                locale={locale}
                month={month}
                startMonth={businessToday}
                today={businessToday}
                fixedWeeks
                disableNavigation={!canLoadDates}
                selected={dateAvailable ? bookingDate : undefined}
                onSelect={selectDate}
                onMonthChange={(nextMonth) => {
                  setMonth(nextMonth);
                  selectDate(null);
                }}
                disabled={(date) => !availableDates.has(format(date, "yyyy-MM-dd"))}
              />
              {currentMonthAvailability?.error ? (
                <p className="availability-message is-error" role="alert">{currentMonthAvailability.error}</p>
              ) : canLoadDates && !dateLoading && !availableDates.size ? (
                <p className="availability-message">{t.noAvailableDates}</p>
              ) : null}
              {bookingForm.formState.errors.date && (
                <small className="field-error">
                  {bookingForm.formState.errors.date.message}
                </small>
              )}
            </div>
            <div className="booking-time-panel" role="group" aria-labelledby="booking-time-heading">
              <span className="form-label" id="booking-time-heading">{t.availableTimes}</span>
              <div className="booking-time-panel-body">
                {dateLoading || (dateAvailable && availabilityLoading) ? (
                  <p className="availability-message" role="status">
                    {t.loadingAvailability}
                  </p>
                ) : dateAvailable && availabilityError ? (
                  <p className="availability-message is-error" role="alert">
                    {availabilityError}
                  </p>
                ) : times.length ? (
                  <div className="available-time-options">
                    {times.map((slot) => {
                      const time = getTimeLabel(slot.startAt, timezone, language);
                      return (
                        <button
                          key={slot.startAt}
                          type="button"
                          className={
                            selectedTime === time
                              ? "available-time-option is-selected"
                              : "available-time-option"
                          }
                          aria-pressed={selectedTime === time}
                          onClick={() => {
                            bookingForm.setValue("time", time, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                            bookingForm.clearErrors("root.server");
                          }}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                ) : bookingDate ? (
                  <p className="availability-message">{t.noAvailableTimes}</p>
                ) : (
                  <p className="availability-message">{t.selectBookingDetails}</p>
                )}
                {bookingForm.formState.errors.time && (
                  <small className="field-error">
                    {bookingForm.formState.errors.time.message}
                  </small>
                )}
              </div>
            </div>
          </div>
          <div className="dashboard-modal-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowBookingForm(false)}
              disabled={saving}
                  >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={saving || availabilityLoading || !timeAvailable}
                  >
              {saving ? t.saving : t.createBooking}
            </button>
          </div>
        </form>
      )}
    </ModalFrame>
  );
}

export function BookingDetailsDialog(props) {
  const {
    getDateLabel,
    getStatusLabel,
    getTimeLabel,
    language,
    localTimezone,
    saving,
    selectedBooking,
    setSelectedBooking,
    t,
    updateBookingStatus,
  } = props;
  const [status, setStatus] = useState(selectedBooking.status);
  const [statusError, setStatusError] = useState("");

  function submitStatus(event) {
    event.preventDefault();
    if (saving || status === selectedBooking.status) return;
    if (status === "CANCELLED" && !window.confirm(t.cancelConfirm)) return;
    setStatusError("");
    updateBookingStatus(selectedBooking, status, setStatusError);
  }

  return (
    <ModalFrame
      className="booking-details-modal"
      titleId="booking-details-title"
      title={t.bookingDetails}
      subtitle={`${getDateLabel(
        selectedBooking.startAt,
        localTimezone,
        language,
        { weekday: "long", day: "numeric", month: "long" },
      )} · ${getTimeLabel(
        selectedBooking.startAt,
        localTimezone,
        language,
      )}`}
      closeLabel={t.close}
      onClose={() => setSelectedBooking(null)}
      saving={saving}
    >
      <form onSubmit={submitStatus}>
        <dl className="booking-details-list">
          <div>
            <dt>{t.customerDetails}</dt>
            <dd>
              {selectedBooking.customer.name}
              <small>{selectedBooking.customer.email}</small>
              {selectedBooking.customer.phone && <small>{selectedBooking.customer.phone}</small>}
            </dd>
          </div>
          <div>
            <dt>{t.bookingService}</dt>
            <dd>{selectedBooking.serviceName}</dd>
          </div>
          <div>
            <dt>{t.bookingEmployee}</dt>
            <dd>{selectedBooking.employee.name}</dd>
          </div>
          <div>
            <dt><label htmlFor="booking-details-status">{t.bookingStatus}</label></dt>
            <dd>
              <select
                id="booking-details-status"
                className={`booking-details-status status-${status.toLowerCase()}`}
                value={status}
                disabled={saving}
                onKeyDown={(event) => {
                  if (
                    event.key === "Escape" &&
                    CSS.supports("selector(:open)") &&
                    event.currentTarget.matches(":open")
                  ) {
                    event.stopPropagation();
                  }
                }}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setStatusError("");
                }}
              >
                {bookingStatuses.map((option) => (
                  <option key={option} value={option} className={`status-${option.toLowerCase()}`}>
                    {getStatusLabel(option, t)}
                  </option>
                ))}
              </select>
            </dd>
          </div>
        </dl>
        {statusError && <p className="field-error" role="alert">{statusError}</p>}
        <div className="dashboard-modal-actions">
          <button
            type="submit"
            className="primary-button"
            disabled={saving || status === selectedBooking.status}
          >
            {saving ? t.saving : t.saveChanges}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
