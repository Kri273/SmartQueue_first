import { startOfDay } from "date-fns";
import { Controller, useWatch } from "react-hook-form";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { BookingStatus, ModalFrame } from "./DashboardPrimitives.jsx";

export function BookingDialog(props) {
  const {
    activeEmployees,
    activeServices,
    availableBookingEmployees,
    availableSlots,
    availabilityError,
    availabilityLoading,
    bookingForm,
    business,
    createBooking,
    getTimeLabel,
    language,
    locale,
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

  return (
    <ModalFrame
      className="booking-modal"
      titleId="booking-modal-title"
      title={t.bookingTitle}
      subtitle={t.bookingFormSubtitle}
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
              <select {...bookingForm.register("serviceId")}>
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
                {...bookingForm.register("employeeId")}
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
              <Controller
                control={bookingForm.control}
                name="date"
                render={({ field }) => (
                  <DayPicker
                    mode="single"
                    locale={locale}
                    selected={field.value}
                    onSelect={(date) => {
                      field.onChange(date);
                      bookingForm.clearErrors("root.server");
                    }}
                    disabled={{ before: startOfDay(new Date()) }}
                    showOutsideDays
                  />
                )}
              />
              {bookingForm.formState.errors.date && (
                <small className="field-error">
                  {bookingForm.formState.errors.date.message}
                </small>
              )}
            </div>
            <fieldset className="available-times-fieldset">
              <legend>{t.availableTimes}</legend>
              {availabilityLoading ? (
                <p className="availability-message" role="status">
                  {t.loadingAvailability}
                </p>
              ) : availabilityError ? (
                <p className="availability-message is-error" role="alert">
                  {availabilityError}
                </p>
              ) : availableSlots.length ? (
                <div className="available-time-options">
                  {availableSlots.map((slot) => {
                    const time = getTimeLabel(
                      slot.startAt,
                      business.timezone,
                      language,
                    );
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
              ) : selectedServiceId && bookingForm.getValues("employeeId") ? (
                <p className="availability-message">{t.noAvailableTimes}</p>
              ) : (
                <p className="availability-message">
                  {t.selectBookingDetails}
                </p>
              )}
              {bookingForm.formState.errors.time && (
                <small className="field-error">
                  {bookingForm.formState.errors.time.message}
                </small>
              )}
            </fieldset>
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
              disabled={saving || availabilityLoading || !selectedTime}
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
      <dl className="booking-details-list">
        <div>
          <dt>{t.customerDetails}</dt>
          <dd>
            {selectedBooking.customer.name}
            <small>{selectedBooking.customer.email}</small>
          </dd>
        </div>
        <div>
          <dt>{t.chooseService}</dt>
          <dd>{selectedBooking.serviceName}</dd>
        </div>
        <div>
          <dt>{t.chooseEmployee}</dt>
          <dd>{selectedBooking.employee.name}</dd>
        </div>
        <div>
          {" "}
          <dt>{t.bookingStatus}</dt>
          <dd>
            <BookingStatus
              status={selectedBooking.status}
              label={getStatusLabel(selectedBooking.status, t)}
            />
          </dd>
        </div>
      </dl>
      <div className="dashboard-modal-actions">
        {selectedBooking.status === "PENDING" && (
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              updateBookingStatus(selectedBooking, "CONFIRMED")
            }
            disabled={saving}
          >
            {t.confirm}
          </button>
        )}
        {["PENDING", "CONFIRMED"].includes(selectedBooking.status) && (
          <>
            <button
              type="button"
              className="danger-text-button"
              onClick={() => {
                if (window.confirm(t.cancelConfirm))
                  updateBookingStatus(selectedBooking, "CANCELLED");
              }}
              disabled={saving}
                  >
              {t.cancelBooking}
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() =>
                updateBookingStatus(selectedBooking, "COMPLETED")
              }
              disabled={saving}
                  >
              {t.complete}
            </button>
          </>
        )}
      </div>
    </ModalFrame>
  );
}
