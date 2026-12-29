import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, format, isSameDay, isSameWeek } from "date-fns";
import { enUS, et } from "date-fns/locale";
import { useForm, useWatch } from "react-hook-form";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import calendarIcon from "../../assets/calendar-icon.svg";
import bookingsIcon from "../../assets/bookings-icon.svg";
import logoSvgcal from "../../assets/SQcal.svg?no-inline";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { translations, translateError } from "../../i18n/translations.js";
import { usePreferredLanguage, workspaceLanguageKey } from "../../i18n/usePreferredLanguage.js";
import { dashboardRequest } from "../../services/authApi.js";
import { getDateKey } from "../../utils/bookingDates.js";
import { serviceColors, toCalendarEvent } from "../../utils/bookingEvents.js";
import { setHoverOrigin } from "../../utils/radialReveal.js";
import { AvailabilityPage } from "./components/AvailabilityPage.jsx";
import { BookingsPage } from "./components/BookingsPage.jsx";
import {
  BookingDetailsDialog,
  BookingDialog,
} from "./components/BookingDialogs.jsx";
import { CalendarOverview } from "./components/CalendarOverview.jsx";
import { DashboardAccountMenu } from "./components/DashboardAccountMenu.jsx";
import { DashboardIcon } from "./components/DashboardIcon.jsx";
import { DashboardNotifications } from "./components/DashboardNotifications.jsx";
import { ModalFrame } from "./components/DashboardPrimitives.jsx";
import { PublicPageSettings } from "./components/PublicPageSettings.jsx";
import { useDashboardSidebar } from "./hooks/useDashboardSidebar.js";
import { useDashboardWorkspace } from "./hooks/useDashboardWorkspace.js";
import "../../styles/dashboard.css";

const dashboardNavigation = [
  {
    page: "calendar",
    label: "calendar",
    icon: <img className="dashboard-nav-icon" src={calendarIcon} alt="" />,
  },
  {
    page: "bookings",
    label: "bookings",
    icon: <img className="dashboard-nav-icon" src={bookingsIcon} alt="" />,
  },
  {
    page: "availability",
    label: "availability",
    icon: <DashboardIcon name="clock" className="dashboard-nav-icon" />,
  },
  {
    page: "public-page",
    label: "publicPage",
    icon: <DashboardIcon name="externalLink" className="dashboard-nav-icon" />,
  },
];

const weekdays = [
  { dayOfWeek: 0, date: new Date(2026, 0, 4) },
  { dayOfWeek: 1, date: new Date(2026, 0, 5) },
  { dayOfWeek: 2, date: new Date(2026, 0, 6) },
  { dayOfWeek: 3, date: new Date(2026, 0, 7) },
  { dayOfWeek: 4, date: new Date(2026, 0, 8) },
  { dayOfWeek: 5, date: new Date(2026, 0, 9) },
  { dayOfWeek: 6, date: new Date(2026, 0, 10) },
];

const calendarTranslationsEt = {
  today: "Täna",
  month: "Kuu",
  week: "Nädal",
  day: "Päev",
  agenda: "Päevakava",
  resource: "Töötajad",
  createEvent: "Loo sündmus",
  editEvent: "Muuda sündmust",
  delete: "Kustuta",
  save: "Salvesta",
  cancel: "Tühista",
  title: "Pealkiri",
  start: "Algus",
  end: "Lõpp",
  allDay: "Kogu päev",
  description: "Kirjeldus",
  repeat: "Korda",
  noRepeat: "Ei kordu",
  selectCalendar: "Vali kalender",
  selectType: "Vali tüüp",
  daily: "Iga päev",
  weekly: "Iga nädal",
  monthly: "Iga kuu",
  yearly: "Iga aasta",
  search: "Otsi",
  allTypes: "Kõik tüübid",
  create: "Loo",
  calendars: "Kalendrid",
  event: "Sündmus",
  task: "Ülesanne",
  appointmentSchedule: "Broneering",
  new: "Uus",
  dateAndTime: "Kuupäev ja kellaaeg",
  noEventsScheduled: "Sellel perioodil pole broneeringuid.",
  noUpcoming: "Tulevasi broneeringuid pole.",
  newEvent: "Uus broneering",
  saveChanges: "Salvesta muudatused",
  close: "Sulge",
  navigationLabel: "Kalendri navigeerimine",
  previous: "Eelmine",
  next: "Järgmine",
  viewLabel: "Kalendrivaade",
  freeSlot: "Vaba aeg",
  book: "Broneeri",
};

function getTimeLabel(value, timeZone, language) {
  return new Intl.DateTimeFormat(language === "et" ? "et-EE" : "en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getDateLabel(value, timeZone, language, options = {}) {
  return new Intl.DateTimeFormat(language === "et" ? "et-EE" : "en-GB", {
    timeZone,
    ...options,
  }).format(new Date(value));
}

function getUtcMinutes(value) {
  const date = new Date(value);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

function getWorkingDays(employee) {
  const days = weekdays.map(({ dayOfWeek }) => ({
    dayOfWeek,
    intervals: [],
  }));

  for (const interval of employee?.workingHours ?? []) {
    const day = days[interval.dayOfWeek];
    if (day) {
      const start = new Date(interval.startTime);
      const end = new Date(interval.endTime);
      day.intervals.push({
        startTime: `${String(start.getUTCHours()).padStart(2, "0")}:${String(start.getUTCMinutes()).padStart(2, "0")}`,
        endTime: `${String(end.getUTCHours()).padStart(2, "0")}:${String(end.getUTCMinutes()).padStart(2, "0")}`,
      });
    }
  }

  days.forEach((day) =>
    day.intervals.sort((left, right) =>
      left.startTime.localeCompare(right.startTime),
    ),
  );
  return days;
}

function dateTimeInZone(dateValue, timeValue, timeZone) {
  const [year, month, day] = dateValue.split("-").map(Number);
  const [hour, minute] = timeValue.split(":").map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let timestamp = desired;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const values = Object.fromEntries(
      parts.map(({ type, value }) => [type, value]),
    );
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
    );
    const adjustment = desired - represented;
    timestamp += adjustment;
    if (adjustment === 0) break;
  }

  const result = new Date(timestamp);
  if (
    getDateKey(result, timeZone) !== dateValue ||
    getTimeLabel(result, timeZone, "en") !== timeValue
  ) {
    throw new Error("INVALID_LOCAL_TIME");
  }

  return result.toISOString();
}

function getRoleLabel(role, t) {
  if (role === "OWNER") return t.roleOwner;
  if (role === "ADMIN") return t.roleAdmin;
  return t.roleStaff;
}

function getStatusLabel(status, t) {
  const keys = {
    PENDING: "statusPending",
    CONFIRMED: "statusConfirmed",
    CANCELLED: "statusCancelled",
    COMPLETED: "statusCompleted",
    NO_SHOW: "statusNoShow",
  };
  return t[keys[status]] ?? t.genericError;
}

function CalendarToolbar({
  date,
  locale,
  onPrev,
  onNext,
  onToday,
  onViewChange,
  calendarView,
  t,
  toolbarRef,
}) {
  const today = new Date();
  const isCurrentPeriod = calendarView === "day"
    ? isSameDay(date, today)
    : isSameWeek(date, today, { locale });

  return (
    <div className="dashboard-calendar-toolbar" ref={toolbarRef}>
      <h2 className="dashboard-section-title" aria-live="polite">
        {format(date, "LLLL yyyy", { locale })}
      </h2>
      <div className="dashboard-calendar-controls">
        <button
          type="button"
          className="icon-button"
          aria-label={t.previousWeek}
          onClick={onPrev}
        >
          ‹
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t.nextWeek}
          onClick={onNext}
        >
          ›
        </button>
        <button
          type="button"
          className="today-button"
          data-current={isCurrentPeriod || undefined}
          onClick={onToday}
        >
          {t.todayDate}
        </button>
        <button
          type="button"
          className="view-button"
          onClick={() => onViewChange(calendarView === "week" ? "day" : "week")}
        >
          {calendarView === "week" ? t.dayView : t.weekView}
        </button>
      </div>
    </div>
  );
}

function CalendarDashboard() {
  const [language, setLanguage] = usePreferredLanguage(workspaceLanguageKey);
  const t = translations[language];
  const [theme, setTheme] = useState(() => {
    const savedTheme = window.localStorage.getItem("smartQueueTheme");
    return ["light", "dark", "ocean", "forest", "glass"].includes(savedTheme)
      ? savedTheme
      : "light";
  });
  const locale = language === "et" ? et : enUS;
  const localTimezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [calendarViewOverride, setCalendarView] = useState(null);
  const [page, setPage] = useState("calendar");
  const { sidebarOpen, sidebarSliding, sidebarRef, mainRef, toggleSidebar } = useDashboardSidebar();
  const mobileNavigation = useMediaQuery("(max-width: 850px)");
  const topbarRef = useRef(null);
  const calendarToolbarRef = useRef(null);
  const calendarView = calendarViewOverride ?? (mobileNavigation ? "day" : "week");
  const pageTitle = t[page === "public-page" ? "publicPage" : page];
  const sidebarToggleLabel = sidebarOpen ? t.hideSidebar : t.showSidebar;
  const {
    workspace,
    loading,
    loadError,
    isChangingWeek,
    rangeStart,
    rangeEnd,
    reloadVersion,
    refreshWorkspace,
    updateWorkspaceUser,
    updateWorkspaceWorkingHours,
  } = useDashboardWorkspace(selectedDate, language);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [availabilityResult, setAvailabilityResult] = useState(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [pendingHoursLeave, setPendingHoursLeave] = useState(null);
  const allowHoursUnload = useRef(false);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    window.localStorage.setItem("smartQueueTheme", theme);
  }, [theme]);

  useEffect(() => {
    document.title = `${pageTitle} · SmartQueue`;
  }, [pageTitle]);

  const bookingSchema = useMemo(
    () =>
      z.object({
        customerName: z
          .string()
          .trim()
          .min(1, t.validationName)
          .max(160, t.validationName),
        customerEmail: z
          .string()
          .trim()
          .email(t.validationEmail)
          .max(320, t.validationEmail),
        customerPhone: z.string().max(40, t.validationName),
        date: z.date({ error: t.validationDate }),
        time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, t.validationTime),
        serviceId: z.string().min(1, t.validationService),
        employeeId: z.string().min(1, t.validationEmployee),
      }),
    [t],
  );
  const employeeSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t.validationName)
          .max(160, t.validationName),
        profileImageUrl: z
          .string()
          .max(160_000, t.imageTooLarge)
          .refine(
            (image) =>
              !image ||
              /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image),
            t.validationImage,
          )
          .optional(),
        description: z.string().max(1000, t.validationDescription).optional(),
      }),
    [t],
  );
  const serviceSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t.validationName)
          .max(160, t.validationName),
        description: z.string().max(1000, t.validationDescription),
        color: z.string().refine((value) => serviceColors.includes(value), t.validationColor),
        durationMinutes: z.coerce
          .number()
          .int()
          .min(1, t.validationDuration)
          .max(1440, t.validationDuration),
        price: z.coerce
          .number()
          .min(0, t.validationPrice)
          .max(99999999.99, t.validationPrice),
        employeeIds: z.array(z.string()).min(1, t.validationEmployeeService),
        bookingAssignmentMode: z.enum(["BOTH", "NAMED_ONLY", "AUTO_ONLY"]),
      }),
    [t],
  );
  const workingHoursSchema = useMemo(
    () =>
      z.object({
        days: z
          .array(
            z.object({
              dayOfWeek: z.number(),
              intervals: z.array(
                z.object({
                  startTime: z.string(),
                  endTime: z.string(),
                }),
              ),
            }),
          )
          .superRefine((days, context) => {
            days.forEach((day, index) => {
              const intervals = day.intervals
                .map((interval, intervalIndex) => ({
                  ...interval,
                  originalIndex: intervalIndex,
                }))
                .sort((left, right) =>
                  left.startTime.localeCompare(right.startTime),
                );
              intervals.forEach((interval, intervalIndex) => {
                if (
                  !/^([01]\d|2[0-3]):[0-5]\d$/.test(interval.startTime) ||
                  !/^([01]\d|2[0-3]):[0-5]\d$/.test(interval.endTime) ||
                  interval.startTime >= interval.endTime
                ) {
                  context.addIssue({
                    code: "custom",
                    path: [
                      index,
                      "intervals",
                      interval.originalIndex,
                      "endTime",
                    ],
                    message: t.validationHours,
                  });
                }

                const previous = intervals[intervalIndex - 1];
                if (previous && interval.startTime < previous.endTime) {
                  context.addIssue({
                    code: "custom",
                    path: [
                      index,
                      "intervals",
                      interval.originalIndex,
                      "startTime",
                    ],
                    message: t.validationIntervals,
                  });
                }
              });
            });
          }),
      }),
    [t],
  );
  const bookingForm = useForm({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      date: null,
      time: "",
      serviceId: "",
      employeeId: "",
    },
  });
  const employeeForm = useForm({
    resolver: zodResolver(employeeSchema),
    defaultValues: { name: "", description: "", profileImageUrl: "" },
  });
  const serviceForm = useForm({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      name: "",
      description: "",
      color: serviceColors[0],
      durationMinutes: 30,
      price: 0,
      employeeIds: [],
      bookingAssignmentMode: "BOTH",
    },
  });
  const workingForm = useForm({
    resolver: zodResolver(workingHoursSchema),
    defaultValues: { days: getWorkingDays(null) },
  });
  const { isDirty: workingHoursDirty, isSubmitting: workingHoursSubmitting } = workingForm.formState;

  useEffect(() => {
    if (page !== "availability" || !workingHoursDirty) return undefined;
    const warnBeforeUnload = (event) => {
      if (allowHoursUnload.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [page, workingHoursDirty]);

  const employees = useMemo(
    () => workspace?.employees ?? [],
    [workspace?.employees],
  );
  const services = useMemo(
    () => workspace?.services ?? [],
    [workspace?.services],
  );
  const bookings = useMemo(
    () => workspace?.bookings ?? [],
    [workspace?.bookings],
  );
  const recentBookings = useMemo(
    () => workspace?.recentBookings ?? [],
    [workspace?.recentBookings],
  );
  const business = workspace?.business;
  const role = workspace?.membership?.role;
  const canManage = role === "OWNER" || role === "ADMIN";
  const activeEmployees = useMemo(
    () => employees.filter((employee) => employee.isActive),
    [employees],
  );
  const activeServices = useMemo(
    () => services.filter((service) => service.isActive),
    [services],
  );
  const selectedServiceId = useWatch({
    control: bookingForm.control,
    name: "serviceId",
  });
  const bookingEmployeeId = useWatch({
    control: bookingForm.control,
    name: "employeeId",
  });
  const bookingDate = useWatch({
    control: bookingForm.control,
    name: "date",
  });
  const availableBookingEmployees = useMemo(
    () =>
      activeEmployees.filter((employee) => {
        const selectedService = activeServices.find(
          (service) => service.id === selectedServiceId,
        );
        return (
          !selectedService ||
          selectedService.employeeServices.some(
            (item) => item.employeeId === employee.id && item.employee.isActive,
          )
        );
      }),
    [activeEmployees, activeServices, selectedServiceId],
  );
  const hasAvailabilityQuery = Boolean(
    showBookingForm &&
      business?.id &&
      bookingEmployeeId &&
      selectedServiceId &&
      bookingDate instanceof Date,
  );
  const bookingDateValue =
    bookingDate instanceof Date ? format(bookingDate, "yyyy-MM-dd") : "";
  const availabilityQueryKey = hasAvailabilityQuery
    ? [
        business.id,
        bookingEmployeeId,
        selectedServiceId,
        bookingDateValue,
        reloadVersion,
      ].join(":")
    : "";
  const currentAvailability =
    availabilityResult?.key === availabilityQueryKey
      ? availabilityResult
      : null;
  const visibleAvailableSlots = currentAvailability?.slots ?? [];
  const visibleAvailabilityError = currentAvailability?.error ?? "";
  const visibleAvailabilityLoading =
    hasAvailabilityQuery && currentAvailability === null;

  useEffect(() => {
    if (!hasAvailabilityQuery) return undefined;

    const controller = new AbortController();
    const query = new URLSearchParams({
      businessId: business.id,
      employeeId: bookingEmployeeId,
      serviceId: selectedServiceId,
      date: bookingDateValue,
    });

    dashboardRequest(`/dashboard/availability?${query}`, {
      signal: controller.signal,
    })
      .then(({ slots }) => {
        if (controller.signal.aborted) return;
        const validSlots = Array.isArray(slots) ? slots : [];
        setAvailabilityResult({
          key: availabilityQueryKey,
          slots: validSlots,
          error: "",
        });
        const currentTime = bookingForm.getValues("time");
        const currentTimeIsAvailable = validSlots.some(
          (slot) =>
            getTimeLabel(slot.startAt, business.timezone, language) ===
            currentTime,
        );
        if (!currentTimeIsAvailable) {
          bookingForm.setValue(
            "time",
            validSlots.length
              ? getTimeLabel(
                  validSlots[0].startAt,
                  business.timezone,
                  language,
                )
              : "",
            { shouldValidate: false },
          );
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setAvailabilityResult({
            key: availabilityQueryKey,
            slots: [],
            error: translateError(error, language),
          });
        }
      });

    return () => controller.abort();
  }, [
    availabilityQueryKey,
    bookingDateValue,
    bookingEmployeeId,
    business?.id,
    business?.timezone,
    bookingForm,
    hasAvailabilityQuery,
    language,
    reloadVersion,
    selectedServiceId,
    showBookingForm,
  ]);


  const filteredBookings = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          (employeeFilter === "all" || booking.employeeId === employeeFilter) &&
          (statusFilter === "all" || booking.status === statusFilter),
      ),
    [bookings, employeeFilter, statusFilter],
  );
  const upcomingBooking = useMemo(
    () =>
      bookings
        .filter(
          (booking) =>
            ["PENDING", "CONFIRMED"].includes(booking.status) &&
            new Date(booking.startAt) > new Date(),
        )
        .sort(
          (left, right) => new Date(left.startAt) - new Date(right.startAt),
        )[0],
    [bookings],
  );

  const weeklyOccupancy = useMemo(() => {
    if (!employees.length) return 0;
    const availableMinutes = employees.reduce(
      (total, employee) =>
        total +
        employee.workingHours.reduce(
          (sum, hours) =>
            sum + getUtcMinutes(hours.endTime) - getUtcMinutes(hours.startTime),
          0,
        ),
      0,
    );
    if (!availableMinutes) return 0;
    const bookedMinutes = bookings
      .filter((booking) => ["PENDING", "CONFIRMED"].includes(booking.status))
      .reduce((total, booking) => {
        const start = Math.max(
          new Date(booking.startAt).getTime(),
          rangeStart.getTime(),
        );
        const end = Math.min(
          new Date(booking.endAt).getTime(),
          rangeEnd.getTime(),
        );
        return total + Math.max(0, (end - start) / 60000);
      }, 0);
    return Math.min(100, Math.round((bookedMinutes / availableMinutes) * 100));
  }, [bookings, employees, rangeEnd, rangeStart]);

  const leaveWorkingHours = (proceed) => {
    if (page === "availability" && workingHoursSubmitting) return;
    if (page === "availability" && workingHoursDirty) {
      setPendingHoursLeave({ proceed });
    } else {
      proceed();
    }
  };

  const setView = (nextPage, afterNavigate) => {
    const navigate = () => {
      setActionError("");
      setNotice("");
      setPage(nextPage);
      afterNavigate?.();
    };
    if (nextPage === page) navigate();
    else leaveWorkingHours(navigate);
  };

  const openNewBooking = () => {
    setActionError("");
    setNotice("");
    setAvailabilityResult(null);
    bookingForm.reset({
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      date: null,
      time: "",
      serviceId: "",
      employeeId: "",
    });
    setShowBookingForm(true);
  };

  const executeAction = async (action, successMessage, onError) => {
    setSaving(true);
    setActionError("");
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
      refreshWorkspace();
      return true;
    } catch (error) {
      const message = translateError(error, language);
      if (onError) {
        onError(message);
      } else {
        setActionError(message);
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createBooking = bookingForm.handleSubmit(async (values) => {
    bookingForm.clearErrors("root.server");
    let startAt;
    try {
      startAt = dateTimeInZone(
        format(values.date, "yyyy-MM-dd"),
        values.time,
        business.timezone,
      );
    } catch (error) {
      bookingForm.setError("root.server", {
        type: "validate",
        message:
          error.message === "INVALID_LOCAL_TIME"
            ? t.validationTime
            : t.invalidTimeZone,
      });
      return;
    }

    const saved = await executeAction(
      () =>
        dashboardRequest("/dashboard/bookings", {
          method: "POST",
          body: {
            businessId: business.id,
            customerName: values.customerName,
            customerEmail: values.customerEmail,
            customerPhone: values.customerPhone,
            startAt,
            employeeId: values.employeeId,
            serviceId: values.serviceId,
          },
        }),
      t.bookingCreated,
        (message) => {
          bookingForm.setError("root.server", {
            type: "server",
            message,
          });
          refreshWorkspace();
        },
    );

    if (saved) {
      setShowBookingForm(false);
      setSelectedDate(values.date);
      bookingForm.reset();
    }
  });

  const addEmployee = employeeForm.handleSubmit(async (values) => {
    const saved = await executeAction(
      () =>
        dashboardRequest("/dashboard/employees", {
          method: "POST",
          body: {
            businessId: business.id,
            name: values.name,
            description: values.description,
            profileImageUrl: values.profileImageUrl,
          },
        }),
      t.employeeCreated,
    );
    if (saved) employeeForm.reset();
    return saved;
  });

  const addService = serviceForm.handleSubmit(async (values) => {
    const saved = await executeAction(
      () =>
        dashboardRequest("/dashboard/services", {
          method: "POST",
          body: {
            businessId: business.id,
            name: values.name,
            description: values.description,
            color: values.color,
            durationMinutes: Number(values.durationMinutes),
            price: Number(values.price),
            employeeIds: values.employeeIds,
            bookingAssignmentMode: values.bookingAssignmentMode,
          },
        }),
      t.serviceCreated,
    );
    if (saved) serviceForm.reset();
    return saved;
  });

  const saveEmployee = (employee, values) =>
    executeAction(
      () =>
        dashboardRequest(`/dashboard/employees/${employee.id}`, {
          method: "PATCH",
          body: {
            businessId: business.id,
            name: values.name,
            description: values.description,
            profileImageUrl: values.profileImageUrl,
          },
        }),
      t.changesSaved,
    );

  const deleteEmployee = (employee) =>
    executeAction(
      () =>
        dashboardRequest(`/dashboard/employees/${employee.id}`, {
          method: "DELETE",
          body: { businessId: business.id },
        }),
      t.employeeRemoved,
      (message) => setActionError(message),
    );

  const deleteService = (service) =>
    executeAction(
      () =>
        dashboardRequest(`/dashboard/services/${service.id}`, {
          method: "DELETE",
          body: { businessId: business.id },
        }),
      t.serviceRemoved,
      (message) => setActionError(message),
    );

  const saveService = (service, values) =>
    executeAction(
      () =>
        dashboardRequest(`/dashboard/services/${service.id}`, {
          method: "PATCH",
          body: {
            businessId: business.id,
            name: values.name,
            description: values.description,
            color: values.color,
            durationMinutes: Number(values.durationMinutes),
            price: Number(values.price),
            employeeIds: values.employeeIds,
            bookingAssignmentMode: values.bookingAssignmentMode,
          },
        }),
      t.changesSaved,
    );

  const saveWorkingHours = workingForm.handleSubmit(async ({ days }) => {
    const intervals = days
      .flatMap(({ dayOfWeek, intervals: dayIntervals }) =>
        dayIntervals.map(({ startTime, endTime }) => ({
          dayOfWeek,
          startTime,
          endTime,
        })),
      );
    const saved = await executeAction(
      async () => {
        const { workingHours } = await dashboardRequest(
          `/dashboard/employees/${selectedEmployeeId}/working-hours`,
          { method: "PUT", body: { businessId: business.id, intervals } },
        );
        updateWorkspaceWorkingHours(selectedEmployeeId, workingHours);
      },
      t.hoursSaved,
    );
    if (saved) workingForm.reset({ days });
    return saved;
  });

  const confirmHoursLeave = async (save) => {
    const { proceed } = pendingHoursLeave;
    const canLeave = !save || await saveWorkingHours();
    setPendingHoursLeave(null);
    if (!canLeave) return;
    if (!save) workingForm.reset();
    proceed();
  };

  const updateBookingStatus = async (booking, status, onError) => {
    const saved = await executeAction(
      () =>
        dashboardRequest(`/dashboard/bookings/${booking.id}`, {
          method: "PATCH",
          body: { businessId: business.id, status },
        }),
      getStatusLabel(status, t),
      onError,
    );
    if (saved) setSelectedBooking(null);
  };

  const updateActiveState = (kind, item) =>
    executeAction(
      () =>
        dashboardRequest(`/dashboard/${kind}/${item.id}`, {
          method: "PATCH",
          body: { businessId: business.id, isActive: !item.isActive },
        }),
      t.changesSaved,
    );

  const signOut = () => leaveWorkingHours(() => {
    allowHoursUnload.current = true;
    window.localStorage.removeItem("smartQueueToken");
    window.location.assign("/login");
  });
  const updateProfile = (user) => {
    updateWorkspaceUser(user);
  };

  const calendarEvents = useMemo(
    () =>
      bookings
        .filter(
          (booking) =>
            booking.status !== "CANCELLED" &&
            (employeeFilter === "all" || booking.employeeId === employeeFilter),
        )
        .map((booking, index) => toCalendarEvent(booking, index, t.customerDetailsRemoved)),
    [bookings, employeeFilter, t.customerDetailsRemoved],
  );
  const onCalendarEventClick = (event) => {
    setSelectedBooking(
      bookings.find((booking) => booking.id === event.id) ?? null,
    );
  };
  const onCalendarDateChange = (date) => setSelectedDate(date);
  const onCalendarEmployeeFilterChange = (employeeId) => {
    setEmployeeFilter(employeeId);
    window.requestAnimationFrame(() => {
      const toolbar = calendarToolbarRef.current;
      if (!toolbar) return;

      const stickyHeader = mobileNavigation ? sidebarRef.current : topbarRef.current;
      const stickyHeaderHeight = stickyHeader?.offsetHeight ?? 0;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({
        top: toolbar.getBoundingClientRect().top - stickyHeaderHeight - 12,
        behavior: reduceMotion ? "instant" : "smooth",
      });
    });
  };
  const calendarToolbar = useMemo(() => {
    const Toolbar = (props) => (
      <CalendarToolbar
        {...props}
        calendarView={calendarView}
        locale={locale}
        onViewChange={setCalendarView}
        t={t}
        toolbarRef={calendarToolbarRef}
      />
    );
    return Toolbar;
  }, [calendarView, locale, setCalendarView, t]);
  const roleLabel = getRoleLabel(role, t);

  return (
    <div className="dashboard-shell flex min-h-screen" data-theme={theme} data-sidebar-sliding={sidebarSliding || undefined}>
      <aside
        id="dashboard-sidebar"
        className="dashboard-sidebar"
        inert={!mobileNavigation && !sidebarOpen}
        ref={sidebarRef}
      >
        <div className="dashboard-sidebar-content">
          <button type="button" className="dashboard-identity" onClick={() => setView("calendar")}>
            <img className="dashboard-brand-logo" src={logoSvgcal} alt="" draggable={false} />
            <span className="dashboard-identity-text">
              <span className="dashboard-brand smartqueue-wordmark">SmartQueue</span>
              <span className="dashboard-workspace-name">
                {business?.name ?? t.workspaceCalendar}
              </span>
            </span>
            <span className="sr-only"> · {t.calendar}</span>
          </button>
          <nav className="dashboard-navigation" aria-label={t.management}>
            {dashboardNavigation.map(({ page: destination, label, icon }) => (
              <button
                key={destination}
                type="button"
                className="dashboard-nav-item"
                onClick={() => setView(destination)}
                aria-current={page === destination ? "page" : undefined}
              >
                {icon}
                <span>{t[label]}</span>
              </button>
            ))}
          </nav>
        </div>
      </aside>

      <main className="dashboard-main" ref={mainRef}>
        <header className="dashboard-topbar" ref={topbarRef}>
          <div className="dashboard-topbar-leading">
            {!mobileNavigation && (
              <button
                type="button"
                className="dashboard-sidebar-toggle"
                aria-controls="dashboard-sidebar"
                aria-expanded={sidebarOpen}
                aria-label={sidebarToggleLabel}
                title={sidebarToggleLabel}
                onClick={toggleSidebar}
              >
                <DashboardIcon name="sidebar" />
              </button>
            )}
            <div className="dashboard-breadcrumb">
              <span>{t.workspaceCalendar}</span>
              <span className="dashboard-breadcrumb-separator" aria-hidden="true">/</span>
              <strong aria-current="page">{pageTitle}</strong>
            </div>
          </div>
          <div className="dashboard-account">
            {workspace && business && (
              <DashboardNotifications
                key={business.id}
                businessId={business.id}
                recentBookings={recentBookings}
                upcomingBookings={workspace.upcomingBookings ?? []}
                getDateLabel={getDateLabel}
                getTimeLabel={getTimeLabel}
                language={language}
                timezone={localTimezone}
                onBookingClick={(booking) => setView("bookings", () => setSelectedBooking(booking))}
                t={t}
              />
            )}
            <button
              type="button"
              className="navbar-language-toggle"
              onClick={() => {
                setLanguage((current) => (current === "et" ? "en" : "et"));
                setActionError("");
                setNotice("");
              }}
              aria-label={`${t.language}: ${language === "et" ? t.english : t.estonian}`}
              title={`${t.language}: ${language === "et" ? t.english : t.estonian}`}
            >
              {language === "et" ? "EN" : "ET"}
            </button>
            <DashboardAccountMenu
              business={business}
              canManage={canManage}
              onBusinessUpdated={refreshWorkspace}
              language={language}
              onProfileUpdated={updateProfile}
              onSignOut={signOut}
              roleLabel={roleLabel || t.account}
              setTheme={setTheme}
              theme={theme}
              t={t}
              user={workspace?.user}
            />
          </div>
        </header>

        <div className={page === "calendar" ? "dashboard-content dashboard-content--calendar" : "dashboard-content"}>
          {workspace && page === "public-page" && (
            <PublicPageSettings
              business={business}
              canManage={canManage}
              language={language}
            />
          )}

          {((actionError && !showBookingForm) || notice) && (
            <div
              className={
                actionError && !showBookingForm
                  ? "dashboard-alert is-error"
                  : "dashboard-alert is-success"
              }
              role="status"
              aria-live="polite"
            >
              {(actionError && !showBookingForm ? actionError : "") || notice}
            </div>
          )}

          {loading && !workspace && (
            <div className="dashboard-loading" role="status">
              {t.loading}
            </div>
          )}

          {loadError && !workspace && (
            <div className="dashboard-error-state" role="alert">
              <p>{loadError}</p>
              <button
                type="button"
                className="secondary-button"
                onClick={refreshWorkspace}
              >
                {t.retry}
              </button>
            </div>
          )}

          {workspace && page === "calendar" && (
            <CalendarOverview
              bookings={bookings}
              calendarEvents={calendarEvents}
              calendarView={calendarView}
              calendarTranslationsEt={calendarTranslationsEt}
              calendarToolbar={calendarToolbar}
              localTimezone={localTimezone}
              employeeFilter={employeeFilter}
              employees={employees}
              getTimeLabel={getTimeLabel}
              isChangingWeek={isChangingWeek}
              language={language}
              locale={locale}
              onCalendarDateChange={onCalendarDateChange}
              onEmployeeFilterChange={onCalendarEmployeeFilterChange}
              onCalendarEventClick={onCalendarEventClick}
              selectedDate={selectedDate}
              services={services}
              setSelectedBooking={setSelectedBooking}
              setView={setView}
              t={t}
              todaysBookings={workspace.todaysBookings ?? []}
              upcomingBooking={upcomingBooking}
              weeklyOccupancy={weeklyOccupancy}
              theme={theme}
            />
          )}

          {workspace && page === "bookings" && (
            <BookingsPage
              bookings={bookings}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              isChangingWeek={isChangingWeek}
              loadError={loadError}
              onRetry={refreshWorkspace}
              onWeekChange={(offset) => {
                setSelectedDate((current) => offset === 0 ? new Date() : addDays(current, offset * 7));
              }}
              employeeFilter={employeeFilter}
              employees={employees}
              filteredBookings={filteredBookings}
              getDateLabel={getDateLabel}
              getStatusLabel={getStatusLabel}
              getTimeLabel={getTimeLabel}
              localTimezone={localTimezone}
              language={language}
              setEmployeeFilter={setEmployeeFilter}
              setSelectedBooking={setSelectedBooking}
              setStatusFilter={setStatusFilter}
              statusFilter={statusFilter}
              t={t}
            />
          )}

          {workspace && page === "availability" && (
            <AvailabilityPage
              activeEmployees={activeEmployees}
              addEmployee={addEmployee}
              addService={addService}
              business={business}
              canManage={canManage}
              deleteEmployee={deleteEmployee}
              deleteService={deleteService}
              employees={employees}
              employeeForm={employeeForm}
              format={format}
              language={language}
              locale={locale}
              saving={saving}
              saveEmployee={saveEmployee}
              saveService={saveService}
              leaveWorkingHours={leaveWorkingHours}
              resetWorkingHours={workingForm.reset}
              saveWorkingHours={saveWorkingHours}
              services={services}
              serviceForm={serviceForm}
              setSelectedEmployeeId={setSelectedEmployeeId}
              t={t}
              updateActiveState={updateActiveState}
              workingForm={workingForm}
            />
          )}
        </div>
      </main>
      {workspace && ["calendar", "bookings"].includes(page) && (
        <button
          type="button"
          className="dashboard-action-button dashboard-floating-booking-button radial-reveal"
          aria-label={t.newBooking}
          title={t.newBooking}
          onClick={openNewBooking}
          onPointerEnter={setHoverOrigin}
        >
          <span aria-hidden="true">+</span>
          <span>{t.newBooking}</span>
        </button>
      )}

      {showBookingForm && workspace && (
        <BookingDialog
          activeEmployees={activeEmployees}
          activeServices={activeServices}
          availableBookingEmployees={availableBookingEmployees}
          availableSlots={visibleAvailableSlots}
          availabilityError={visibleAvailabilityError}
          availabilityLoading={visibleAvailabilityLoading}
          bookingForm={bookingForm}
          bookingDate={bookingDate}
          bookingEmployeeId={bookingEmployeeId}
          business={business}
          createBooking={createBooking}
          language={language}
          getTimeLabel={getTimeLabel}
          locale={locale}
          reloadVersion={reloadVersion}
          selectedServiceId={selectedServiceId}
          saving={saving}
          setShowBookingForm={setShowBookingForm}
          setView={setView}
          t={t}
        />
      )}

      {selectedBooking && workspace && (
        <BookingDetailsDialog
          key={selectedBooking.id}
          getDateLabel={getDateLabel}
          getStatusLabel={getStatusLabel}
          getTimeLabel={getTimeLabel}
          localTimezone={localTimezone}
          language={language}
          saving={saving}
          selectedBooking={selectedBooking}
          setSelectedBooking={setSelectedBooking}
          t={t}
          updateBookingStatus={updateBookingStatus}
        />
      )}

      {pendingHoursLeave && (
        <ModalFrame
          className="availability-hours-leave-modal"
          titleId="availability-hours-leave-title"
          title={t.unsavedWorkingHours}
          subtitle={t.unsavedWorkingHoursHelp}
          closeLabel={t.close}
          onClose={() => setPendingHoursLeave(null)}
          saving={workingHoursSubmitting}
        >
          <div className="availability-inline-actions availability-hours-leave-actions">
            <button type="button" className="availability-inline-cancel" disabled={workingHoursSubmitting} onClick={() => setPendingHoursLeave(null)}>
              {t.keepEditingHours}
            </button>
            <button type="button" className="availability-inline-cancel" disabled={workingHoursSubmitting} onClick={() => confirmHoursLeave(false)}>
              {t.discardWorkingHours}
            </button>
            <button type="button" className="availability-inline-save" disabled={workingHoursSubmitting} onClick={() => confirmHoursLeave(true)}>
              {workingHoursSubmitting ? t.saving : t.saveWorkingHoursAndLeave}
            </button>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}

export default CalendarDashboard;
