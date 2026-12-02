import { zodResolver } from "@hookform/resolvers/zod";
import {
  addDays,
  addWeeks,
  format,
  startOfWeek,
} from "date-fns";
import { enUS, et } from "date-fns/locale";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { EmployeePortrait } from "../components/EmployeePortrait.jsx";
import { publicRequest } from "../../../services/publicApi.js";
import { formatPrice } from "../utils/formatPrice.js";

function getTimeLabel(value, timezone, language) {
  return new Intl.DateTimeFormat(language === "et" ? "et-EE" : "en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getDateLabel(value, language) {
  return new Intl.DateTimeFormat(language === "et" ? "et-EE" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(value);
}

function getBusinessToday(timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return new Date(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
  );
}

export function BookingPage({
  business,
  employees,
  language,
  services,
  slug,
  t,
}) {
  const queryServiceId = new URLSearchParams(window.location.search).get("service");
  const businessToday = useMemo(
    () => getBusinessToday(business.timezone),
    [business.timezone],
  );
  const [selectedServiceId, setSelectedServiceId] = useState(() =>
    services.some((item) => item.id === queryServiceId) ? queryServiceId : "",
  );
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [selectedDate, setSelectedDate] = useState(() =>
    getBusinessToday(business.timezone),
  );
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [calendarView, setCalendarView] = useState("week");
  const [step, setStep] = useState(() =>
    services.some((item) => item.id === queryServiceId) ? 1 : 0,
  );
  const [slots, setSlots] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [booking, setBooking] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reloadAvailability, setReloadAvailability] = useState(0);
  const locale = language === "et" ? et : enUS;
  const service = services.find((item) => item.id === selectedServiceId);
  const employee = employees.find((item) => item.id === selectedEmployeeId);
  const availableEmployees = service
    ? employees.filter((item) =>
        item.employeeServices.some(
          (employeeService) => employeeService.serviceId === service.id,
        ),
      )
    : [];
  const stepTitles = [
    t.chooseService,
    t.chooseEmployee,
    t.chooseDateTime,
    t.yourDetails,
  ];
  const bookingSchema = useMemo(
    () =>
      z.object({
        customerName: z.string().trim().min(1, t.nameRequired).max(160, t.nameRequired),
        customerEmail: z.string().trim().email(t.emailInvalid).max(320, t.emailInvalid),
        customerPhone: z.string().max(40, t.phone),
      }),
    [t],
  );
  const bookingForm = useForm({
    resolver: zodResolver(bookingSchema),
    defaultValues: { customerName: "", customerEmail: "", customerPhone: "" },
  });

  useEffect(() => {
    if (step !== 2 || !service || !employee) return undefined;
    const controller = new AbortController();
    const query = new URLSearchParams({
      employeeId: employee.id,
      serviceId: service.id,
      date: format(selectedDate, "yyyy-MM-dd"),
    });

    async function loadAvailability() {
      setAvailabilityLoading(true);
      setAvailabilityError("");
      try {
        const result = await publicRequest(
          `/public/businesses/${encodeURIComponent(slug)}/availability?${query}`,
          { signal: controller.signal },
        );
        setSlots(Array.isArray(result.slots) ? result.slots : []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSlots([]);
          setAvailabilityError(t.loadFailed);
        }
      } finally {
        if (!controller.signal.aborted) setAvailabilityLoading(false);
      }
    }

    void loadAvailability();

    return () => controller.abort();
  }, [
    employee,
    reloadAvailability,
    selectedDate,
    service,
    slug,
    step,
    t.loadFailed,
  ]);

  const weekDays = useMemo(() => {
    const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  }, [selectedDate]);

  const submitBooking = bookingForm.handleSubmit(async (values) => {
    if (!selectedSlot || !service || !employee) return;
    setSaving(true);
    setBookingError("");
    try {
      const result = await publicRequest(
        `/public/businesses/${encodeURIComponent(slug)}/bookings`,
        {
          method: "POST",
          body: {
            customerName: values.customerName,
            customerEmail: values.customerEmail,
            customerPhone: values.customerPhone,
            serviceId: service.id,
            employeeId: employee.id,
            startAt: selectedSlot.startAt,
          },
        },
      );
      setBooking(result.booking);
      setStep(4);
    } catch {
      setBookingError(t.bookingFailed);
      setSelectedSlot(null);
      setReloadAvailability((version) => version + 1);
    } finally {
      setSaving(false);
    }
  });

  function chooseService(serviceId) {
    setSelectedServiceId(serviceId);
    setSelectedEmployeeId("");
    setSelectedSlot(null);
    setStep(1);
  }

  function chooseDate(date) {
    setSelectedDate(date);
    setSelectedSlot(null);
    setAvailabilityError("");
  }

  function continueToNextStep() {
    setBookingError("");
    setStep((current) => Math.min(current + 1, 3));
  }

  function goBack() {
    setBookingError("");
    setStep((current) => Math.max(current - 1, 0));
  }

  if (step === 4 && booking) {
    return (
      <section className="business-booking-wrap">
        <div className="business-booking-success">
          <span className="business-success-check" aria-hidden="true">✓</span>
          <span className="business-eyebrow">{business.name}</span>
          <h1>{t.bookingConfirmed}</h1>
          <p>{t.bookingConfirmation}</p>
          <div className="business-confirmation-summary">
            <p><span>{t.service}</span><strong>{booking.serviceName}</strong></p>
            <p><span>{t.employee}</span><strong>{booking.employee?.name || employee?.name}</strong></p>
            <p><span>{t.date}</span><strong>{getDateLabel(selectedDate, language)}</strong></p>
            <p><span>{t.time}</span><strong>{getTimeLabel(booking.startAt, business.timezone, language)}</strong></p>
          </div>
          <a className="business-button" href={`/business/${encodeURIComponent(slug)}`}>
            {t.home}
          </a>
        </div>
      </section>
    );
  }

  return (
    <section className="business-booking-wrap">
      <div className="business-booking-heading">
        <span className="business-eyebrow">{business.name}</span>
        <h1>{t.book}</h1>
      </div>
      <ol className="business-booking-steps" aria-label={t.bookingProgress}>
        {stepTitles.map((title, index) => (
          <li className={index <= step ? "is-active" : ""} key={title}>
            <span>{index + 1}</span>
            <strong>{title}</strong>
          </li>
        ))}
      </ol>

      <div className="business-booking-layout">
        <div className="business-booking-panel">
          {step === 0 && (
            <section>
              <h2>{t.chooseService}</h2>
              <div className="business-booking-options">
                {services.map((item) => (
                  <button
                    className="business-booking-option"
                    key={item.id}
                    onClick={() => chooseService(item.id)}
                    type="button"
                  >
                    <span>
                      <strong>{item.name}</strong>
                      <small>{item.durationMinutes} {t.minutes}</small>
                    </span>
                    <strong>{formatPrice(item.price, business.currency, language)}</strong>
                  </button>
                ))}
              </div>
              {!services.length && <p className="business-empty-state">{t.noServices}</p>}
            </section>
          )}

          {step === 1 && (
            <section>
              <h2>{t.chooseEmployee}</h2>
              <div className="business-employee-options">
                {availableEmployees.map((item) => (
                  <button
                    className={
                      selectedEmployeeId === item.id
                        ? "business-employee-option is-selected"
                        : "business-employee-option"
                    }
                    key={item.id}
                    onClick={() => {
                      setSelectedEmployeeId(item.id);
                      setSelectedSlot(null);
                      setAvailabilityError("");
                    }}
                    type="button"
                  >
                    <EmployeePortrait employee={item} decorative />
                    <span>{item.name}</span>
                    {item.description && <small>{item.description}</small>}
                    {selectedEmployeeId === item.id && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
              {!availableEmployees.length && <p className="business-empty-state">{t.noEmployees}</p>}
            </section>
          )}

          {step === 2 && (
            <section>
              <div className="business-booking-date-heading">
                <h2>{t.chooseDateTime}</h2>
                <div className="business-calendar-toggle" role="group" aria-label={t.chooseDate}>
                  <button
                    type="button"
                    className={calendarView === "week" ? "is-selected" : ""}
                    onClick={() => setCalendarView("week")}
                  >
                    {t.weekly}
                  </button>
                  <button
                    type="button"
                    className={calendarView === "month" ? "is-selected" : ""}
                    onClick={() => setCalendarView("month")}
                  >
                    {t.monthly}
                  </button>
                </div>
              </div>
              {calendarView === "week" ? (
                <div className="business-week-picker">
                  <button
                    className="business-week-arrow"
                    type="button"
                    aria-label={language === "et" ? "Eelmine nädal" : "Previous week"}
                    onClick={() => chooseDate(addWeeks(selectedDate, -1))}
                    disabled={startOfWeek(selectedDate, { weekStartsOn: 1 }) <= startOfWeek(businessToday, { weekStartsOn: 1 })}
                  >
                    ‹
                  </button>
                  <div className="business-week-days">
                    {weekDays.map((date) => (
                      <button
                        className={format(date, "yyyy-MM-dd") === format(selectedDate, "yyyy-MM-dd") ? "is-selected" : ""}
                        disabled={date < businessToday}
                        key={date.toISOString()}
                        onClick={() => chooseDate(date)}
                        type="button"
                      >
                        <span>{format(date, "EEE", { locale })}</span>
                        <strong>{format(date, "d")}</strong>
                      </button>
                    ))}
                  </div>
                  <button
                    className="business-week-arrow"
                    type="button"
                    aria-label={language === "et" ? "Järgmine nädal" : "Next week"}
                    onClick={() => chooseDate(addWeeks(selectedDate, 1))}
                  >
                    ›
                  </button>
                </div>
              ) : (
                <div className="business-month-picker">
                  <DayPicker
                    mode="single"
                    selected={selectedDate}
                    onSelect={(date) => date && chooseDate(date)}
                    disabled={{ before: businessToday }}
                    weekStartsOn={1}
                    locale={locale}
                  />
                </div>
              )}
              <h3 className="business-selected-date">{getDateLabel(selectedDate, language)}</h3>
              {availabilityLoading && <p className="business-loading">{t.loading}</p>}
              {availabilityError && <p className="business-form-error" role="alert">{availabilityError}</p>}
              {!availabilityLoading && !availabilityError && (
                slots.length ? (
                  <div className="business-time-slots" aria-label={t.chooseTime}>
                    {slots.map((slot) => (
                      <button
                        className={selectedSlot?.startAt === slot.startAt ? "is-selected" : ""}
                        key={slot.startAt}
                        onClick={() => setSelectedSlot(slot)}
                        type="button"
                      >
                        {getTimeLabel(slot.startAt, business.timezone, language)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="business-empty-state">{t.noAvailableTimes}</p>
                )
              )}
            </section>
          )}

          {step === 3 && (
            <section>
              <h2>{t.yourDetails}</h2>
              <form className="business-customer-form" onSubmit={submitBooking} noValidate>
                <label>
                  <span>{t.fullName}</span>
                  <input autoComplete="name" {...bookingForm.register("customerName")} />
                  {bookingForm.formState.errors.customerName && (
                    <small className="business-form-error">{bookingForm.formState.errors.customerName.message}</small>
                  )}
                </label>
                <label>
                  <span>{t.email}</span>
                  <input autoComplete="email" type="email" {...bookingForm.register("customerEmail")} />
                  {bookingForm.formState.errors.customerEmail && (
                    <small className="business-form-error">{bookingForm.formState.errors.customerEmail.message}</small>
                  )}
                </label>
                <label>
                  <span>{t.phone} <small>({t.optional})</small></span>
                  <input autoComplete="tel" type="tel" {...bookingForm.register("customerPhone")} />
                </label>
                {bookingError && <p className="business-form-error" role="alert">{bookingError}</p>}
                <button className="business-button" disabled={saving || !selectedSlot} type="submit">
                  {saving ? t.loading : t.confirmBooking}
                </button>
              </form>
            </section>
          )}

          {step < 3 && step > 0 && (
            <div className="business-booking-navigation">
              <button className="business-back-button" onClick={goBack} type="button">{t.back}</button>
              <button
                className="business-button"
                disabled={
                  (step === 1 && !selectedEmployeeId) ||
                  (step === 2 && (!selectedSlot || availabilityLoading))
                }
                onClick={continueToNextStep}
                type="button"
              >
                {t.continue}
              </button>
            </div>
          )}
          {step === 0 && (
            <div className="business-booking-navigation">
              <a className="business-back-button" href={`/business/${encodeURIComponent(slug)}/services`}>{t.back}</a>
            </div>
          )}
          {bookingError && step !== 3 && <p className="business-form-error" role="alert">{bookingError}</p>}
        </div>

        <aside className="business-booking-summary">
          <span className="business-eyebrow">{t.appointmentSummary}</span>
          <h2>{t.book}</h2>
          {service && <p><span>{t.service}</span><strong>{service.name}</strong></p>}
          {employee && <p><span>{t.employee}</span><strong>{employee.name}</strong></p>}
          {selectedDate && <p><span>{t.date}</span><strong>{getDateLabel(selectedDate, language)}</strong></p>}
          {selectedSlot && <p><span>{t.time}</span><strong>{getTimeLabel(selectedSlot.startAt, business.timezone, language)}</strong></p>}
          {service && (
            <div className="business-summary-price">
              <span>{t.service}</span>
              <strong>{formatPrice(service.price, business.currency, language)}</strong>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
