import { zodResolver } from "@hookform/resolvers/zod";
import {
  addDays,
  addWeeks,
  format,
  parseISO,
  startOfWeek,
} from "date-fns";
import { enUS, et } from "date-fns/locale";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { EmployeePortrait } from "../components/EmployeePortrait.jsx";
import { NextAvailableDateButton } from "../components/NextAvailableDateButton.jsx";
import { SpecialistInfo } from "../components/SpecialistInfo.jsx";
import { useBookingStep } from "../hooks/useBookingStep.js";
import { useMediaQuery } from "../../../hooks/useMediaQuery.js";
import { publicRequest } from "../../../services/publicApi.js";
import { getBusinessToday, getDateKey } from "../../../utils/bookingDates.js";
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

export function BookingPage({
  business,
  employees,
  language,
  services,
  slug,
  t,
}) {
  const queryServiceId = new URLSearchParams(window.location.search).get("service");
  const initialService = services.find((item) => item.id === queryServiceId);
  const initialStep = !initialService ? 0 : initialService.bookingAssignmentMode === "AUTO_ONLY" ? 2 : 1;
  const businessToday = useMemo(
    () => getBusinessToday(business.timezone),
    [business.timezone],
  );
  const [selectedServiceId, setSelectedServiceId] = useState(initialService?.id ?? "");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [selectedDate, setSelectedDate] = useState(() =>
    getBusinessToday(business.timezone),
  );
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [calendarView, setCalendarView] = useState("week");
  const { step: historyStep, advanceTo, goBackTo } = useBookingStep(initialStep);
  const [slots, setSlots] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [saving, setSaving] = useState(false);
  const compactLayout = useMediaQuery("(max-width: 800px)");
  const [reviewOpen, setReviewOpen] = useState(false);
  const stepHeading = useRef(null);
  const dateHeading = useRef(null);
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
  const skipEmployeeStep = service?.bookingAssignmentMode === "AUTO_ONLY";
  const allowsAutomatic = service?.bookingAssignmentMode !== "NAMED_ONLY";
  const isAutomatic = allowsAutomatic && (skipEmployeeStep || selectedEmployeeId === "auto");
  const employeeCanBook = isAutomatic
    ? availableEmployees.length > 0
    : availableEmployees.some((item) => item.id === selectedEmployeeId);
  const employeeSelection = useMemo(
    () => (isAutomatic ? { assignment: "auto" } : { employeeId: selectedEmployeeId }),
    [isAutomatic, selectedEmployeeId],
  );
  const lastReadyStep = !service ? 0 : !skipEmployeeStep && !employeeCanBook ? 1 : !selectedSlot ? 2 : 3;
  const booking = confirmation?.booking;
  const requestedStep = skipEmployeeStep && historyStep === 1 ? 2 : historyStep;
  const step = booking ? 4 : Math.min(requestedStep, lastReadyStep);
  const previousStep = useRef(step);
  const steps = [
    { id: 0, title: t.chooseService, shortTitle: t.service },
    { id: 1, title: t.chooseEmployee, shortTitle: t.employee },
    { id: 2, title: t.chooseDateTime, shortTitle: t.dateAndTime },
    { id: 3, title: t.yourDetails, shortTitle: t.yourDetails },
  ].filter(({ id }) => !skipEmployeeStep || id !== 1);
  const currentStepIndex = steps.findIndex(({ id }) => id === step);
  const price = service && formatPrice(service.price, business.currency, language);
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
    if (step === previousStep.current) return;
    previousStep.current = step;
    const heading = stepHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [step]);

  useEffect(() => {
    if (step !== 2 || !service || !employeeCanBook) return undefined;
    const controller = new AbortController();
    const query = new URLSearchParams({
      ...employeeSelection,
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
        if (!controller.signal.aborted) {
          const availableSlots = Array.isArray(result.slots) ? result.slots : [];
          setSlots(availableSlots);
          setSelectedSlot((current) => availableSlots.find((slot) => slot.startAt === current?.startAt) ?? null);
        }
      } catch (error) {
        if (!controller.signal.aborted && error.name !== "AbortError") {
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
    employeeCanBook,
    employeeSelection,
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
    if (!selectedSlot || !service || !employeeCanBook) return;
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
            ...employeeSelection,
            startAt: selectedSlot.startAt,
          },
        },
      );
      setConfirmation({
        booking: result.booking,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
      });
    } catch (error) {
      if (error.status === 409) {
        setBookingError(t.bookingConflict);
        setSelectedSlot(null);
        setSlots([]);
        goBackTo(2);
      } else {
        setBookingError(t.bookingFailed);
      }
    } finally {
      setSaving(false);
    }
  });

  function chooseService(nextService) {
    if (nextService.id !== selectedServiceId) {
      setSelectedServiceId(nextService.id);
      setSelectedEmployeeId("");
      setSelectedSlot(null);
      setSlots([]);
      setAvailabilityError("");
      setAvailabilityLoading(false);
    }
    advanceTo(nextService.bookingAssignmentMode === "AUTO_ONLY" ? 2 : 1);
  }

  function chooseEmployee(choice) {
    if (selectedEmployeeId === choice) return;

    setSelectedEmployeeId(choice);
    setSelectedSlot(null);
    setSlots([]);
    setAvailabilityError("");
  }

  function chooseDate(date) {
    if (date.getTime() === selectedDate.getTime()) return;
    setSelectedDate(date);
    setSelectedSlot(null);
    setSlots([]);
    setAvailabilityLoading(employeeCanBook);
    setAvailabilityError("");
  }

  function continueToNextStep() {
    setBookingError("");
    advanceTo(step + 1);
  }

  function goBack() {
    setBookingError("");
    goBackTo(steps[currentStepIndex - 1].id);
  }

  if (step === 4 && booking) {
    const { customerName, customerEmail } = confirmation;
    const bookedDate = parseISO(getDateKey(booking.startAt, business.timezone));
    return (
      <section className="business-booking-wrap">
        <div className="business-booking-success">
          <span className="business-success-check" aria-hidden="true">✓</span>
          <h1 ref={stepHeading} tabIndex={-1}>{t.bookingConfirmed(customerName)}</h1>
          <p>{t.bookingConfirmation}</p>
          <div className="business-confirmation-summary">
            <p><span>{t.service}</span><strong>{booking.serviceName}</strong></p>
            <p><span>{t.employee}</span><strong>{booking.employee?.name || employee?.name}</strong></p>
            <p><span>{t.date}</span><strong>{getDateLabel(bookedDate, language)}</strong></p>
            <p><span>{t.time}</span><strong>{getTimeLabel(booking.startAt, business.timezone, language)}</strong></p>
            <p><span>{t.email}</span><strong>{customerEmail}</strong></p>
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
        <h1>{t.book}</h1>
      </div>
      <ol className="business-booking-steps" aria-label={t.bookingProgress} style={{ "--booking-step-count": steps.length }}>
        {steps.map(({ id, title }, index) => (
          <li
            className={id <= step ? "is-active" : ""}
            aria-current={id === step ? "step" : undefined}
            key={id}
          >
            <button
              className="business-booking-step"
              type="button"
              disabled={
                saving ||
                id === step ||
                id > lastReadyStep ||
                (id === 3 && (availabilityLoading || Boolean(availabilityError)))
              }
              onClick={() => {
                setBookingError("");
                advanceTo(id);
              }}
            >
              <span aria-hidden="true">{index + 1}</span>
              <strong>{title}</strong>
            </button>
          </li>
        ))}
      </ol>
      <p className="business-booking-current-step" aria-current="step">
        {t.stepProgress(currentStepIndex + 1, steps.length)} · {steps[currentStepIndex].shortTitle}
      </p>

      <div className="business-booking-layout">
        <div className="business-booking-panel">
          {step === 0 && (
            <section>
              <h2 ref={stepHeading} tabIndex={-1}>{t.chooseService}</h2>
              <div className="business-booking-options">
                {services.map((item) => (
                  <button
                    className="business-booking-option"
                    key={item.id}
                    onClick={() => chooseService(item)}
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
              <h2 ref={stepHeading} tabIndex={-1}>{t.chooseEmployee}</h2>
              <div className="business-employee-options">
                {allowsAutomatic && availableEmployees.length > 0 && (
                  <button
                    aria-pressed={isAutomatic}
                    className={isAutomatic ? "business-employee-option is-selected" : "business-employee-option"}
                    onClick={() => chooseEmployee("auto")}
                    type="button"
                  >
                    {t.anyAvailableEmployee}
                  </button>
                )}
                {availableEmployees.map((item) => {
                  const selected = selectedEmployeeId === item.id;
                  return (
                    <div className={`business-employee-option business-specialist-card${selected ? " is-selected" : ""}`} key={item.id}>
                      <button
                        aria-pressed={selected}
                        className="business-specialist-select"
                        onClick={() => chooseEmployee(item.id)}
                        type="button"
                      >
                        <EmployeePortrait employee={item} decorative />
                        <span className="business-specialist-name">{item.name}</span>
                      </button>
                      {item.description?.trim() && (
                        <SpecialistInfo description={item.description} label={t.aboutSpecialist(item.name)} />
                      )}
                    </div>
                  );
                })}
              </div>
              {!availableEmployees.length && <p className="business-empty-state">{t.noEmployees}</p>}
            </section>
          )}

          {step === 2 && (
            <section>
              <div className="business-booking-date-heading">
                <h2 ref={stepHeading} tabIndex={-1}>{t.chooseDateTime}</h2>
                <div className="business-calendar-toggle" role="group" aria-label={t.chooseDate}>
                  <button
                    type="button"
                    className={calendarView === "week" ? "is-selected" : ""}
                    aria-pressed={calendarView === "week"}
                    onClick={() => setCalendarView("week")}
                  >
                    {t.weekly}
                  </button>
                  <button
                    type="button"
                    className={calendarView === "month" ? "is-selected" : ""}
                    aria-pressed={calendarView === "month"}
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
                        aria-pressed={date.getTime() === selectedDate.getTime()}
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
              <h3 ref={dateHeading} tabIndex={-1} className="business-selected-date" aria-live="polite">
                {getDateLabel(selectedDate, language)}
              </h3>
              <div className="business-availability">
                {!employeeCanBook && <p className="business-empty-state" role="status">{t.noEmployees}</p>}
                {employeeCanBook && availabilityLoading && <p className="business-loading" role="status">{t.loading}</p>}
                {employeeCanBook && availabilityError && <p className="business-form-error" role="alert">{availabilityError}</p>}
                {employeeCanBook && !availabilityLoading && !availabilityError && (
                  slots.length ? (
                    <div className="business-time-slots" role="group" aria-label={t.chooseTime}>
                      {slots.map((slot) => (
                        <button
                          className={selectedSlot?.startAt === slot.startAt ? "is-selected" : ""}
                          key={slot.startAt}
                          aria-pressed={selectedSlot?.startAt === slot.startAt}
                          onClick={() => setSelectedSlot(slot)}
                          type="button"
                        >
                          {getTimeLabel(slot.startAt, business.timezone, language)}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <>
                      <p className="business-empty-state" role="status">{t.noAvailableTimes}</p>
                      <NextAvailableDateButton
                        key={format(selectedDate, "yyyy-MM-dd")}
                        slug={slug}
                        employeeSelection={employeeSelection}
                        serviceId={selectedServiceId}
                        date={format(selectedDate, "yyyy-MM-dd")}
                        onSelectDate={(date) => {
                          chooseDate(date);
                          dateHeading.current?.focus({ preventScroll: true });
                        }}
                        t={t}
                      />
                    </>
                  )
                )}
              </div>
            </section>
          )}

          {step === 3 && (
            <section>
              <h2 ref={stepHeading} tabIndex={-1}>{t.yourDetails}</h2>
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
                <aside className="business-booking-privacy" aria-labelledby="booking-privacy-title">
                  <h3 id="booking-privacy-title">{t.privacyTitle}</h3>
                  <p>{t.privacyPurpose(business.name)}</p>
                  <p>{t.privacyRetention}</p>
                  <details>
                    <summary>{t.privacyMore}</summary>
                    <p>{t.privacyBasis}</p>
                    <p>{t.privacyRights}</p>
                    <a href={`/business/${encodeURIComponent(slug)}/about#business-contact`}>
                      {t.privacyContact}
                    </a>
                  </details>
                </aside>
                {bookingError && <p className="business-form-error" role="alert">{bookingError}</p>}
                <div className="business-booking-navigation">
                  <button className="business-back-button" disabled={saving} onClick={goBack} type="button">
                    {t.changeTime}
                  </button>
                  <button className="business-button" disabled={saving || !selectedSlot} type="submit">
                    {saving ? t.loading : t.confirmBooking}
                  </button>
                </div>
              </form>
            </section>
          )}

          {step < 3 && step > 0 && (
            <div className="business-booking-navigation">
              <button className="business-back-button" onClick={goBack} type="button">{t.back}</button>
              <button
                className="business-button"
                disabled={
                  (step === 1 && !employeeCanBook) ||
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

        {service && (
          <details
            className="business-booking-summary"
            open={!compactLayout || reviewOpen}
            onToggle={(event) => {
              if (compactLayout) setReviewOpen(event.currentTarget.open);
            }}
          >
            <summary>{t.reviewBooking} · {price}</summary>
            <div className="business-booking-summary-content">
              <h2>{t.appointmentSummary}</h2>
              <p><span>{t.service}</span><strong>{service.name}</strong></p>
              {employeeCanBook && (
                <p>
                  <span>{t.employee}</span>
                  <strong>{isAutomatic ? t.anyAvailableEmployee : employee?.name}</strong>
                </p>
              )}
              {step >= 2 && <p><span>{t.date}</span><strong>{getDateLabel(selectedDate, language)}</strong></p>}
              {selectedSlot && <p><span>{t.time}</span><strong>{getTimeLabel(selectedSlot.startAt, business.timezone, language)}</strong></p>}
              <div className="business-summary-price">
                <span>{t.total}</span>
                <strong>{price}</strong>
              </div>
            </div>
          </details>
        )}
      </div>
    </section>
  );
}
