import { useEffect, useId, useState } from "react";
import { useFieldArray } from "react-hook-form";
import { resizeProfileImage } from "../../../utils/profileImage.js";
import { DashboardIcon } from "./DashboardIcon.jsx";
import { ModalFrame, PanelHeader } from "./DashboardPrimitives.jsx";
import { ServiceColorPicker } from "./ServiceColorPicker.jsx";

function getEmployeeWorkingDays(employee) {
  const days = Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    intervals: [],
  }));
  for (const interval of employee?.workingHours ?? []) {
    const day = days[interval.dayOfWeek];
    if (!day) continue;
    const start = new Date(interval.startTime);
    const end = new Date(interval.endTime);
    day.intervals.push({
      startTime: `${String(start.getUTCHours()).padStart(2, "0")}:${String(start.getUTCMinutes()).padStart(2, "0")}`,
      endTime: `${String(end.getUTCHours()).padStart(2, "0")}:${String(end.getUTCMinutes()).padStart(2, "0")}`,
    });
  }
  days.forEach((day) =>
    day.intervals.sort((left, right) =>
      left.startTime.localeCompare(right.startTime),
    ),
  );
  return days;
}

function orderWorkingDays(days, language) {
  const firstDay = language === "et" ? 1 : 0;
  return [...days].sort(
    (left, right) =>
      ((left.dayOfWeek - firstDay + 7) % 7) -
      ((right.dayOfWeek - firstDay + 7) % 7),
  );
}

function getEmployeeInitials(name) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toLocaleUpperCase())
      .join("") || "?"
  );
}

function getScheduleSummary(employee, format, locale, t, language) {
  const groupedDays = new Map();
  for (const day of orderWorkingDays(
    getEmployeeWorkingDays(employee),
    language,
  )) {
    if (!day.intervals.length) continue;
    const weekday = new Date(Date.UTC(2026, 0, 4 + day.dayOfWeek));
    const label = format(weekday, "EEE", { locale });
    const hours = day.intervals
      .map(({ startTime, endTime }) => `${startTime}–${endTime}`)
      .join(", ");
    const labels = groupedDays.get(hours) ?? [];
    labels.push(label);
    groupedDays.set(hours, labels);
  }
  if (!groupedDays.size) return t.noHoursSet;
  return [...groupedDays.entries()]
    .map(([hours, labels]) => `${labels.join(", ")} ${hours}`)
    .join(" · ");
}

function showProfileImageError(employeeForm, message) {
  employeeForm.setError("profileImageUrl", {
    type: "validate",
    message,
  });
}

function EmployeeAvatar({ employee, className = "" }) {
  return (
    <span className={`employee-avatar ${className}`.trim()}>
      {employee.profileImageUrl ? (
        <img src={employee.profileImageUrl} alt="" />
      ) : (
        getEmployeeInitials(employee.name)
      )}
    </span>
  );
}

function InlineScheduleDay({
  day,
  format,
  locale,
  language,
  t,
  isEditing,
  saving,
  workingForm,
}) {
  const fieldName = `days.${day.dayOfWeek}.intervals`;
  const { fields, append, remove, replace } = useFieldArray({
    control: workingForm.control,
    name: fieldName,
  });
  const isWorkingDay = fields.length > 0;
  const [copyTargets, setCopyTargets] = useState(null);
  const copyTitleId = useId();
  const weekday = new Date(Date.UTC(2026, 0, 4 + day.dayOfWeek));
  const dayLabel = format(weekday, "EEEE", { locale });
  const copyTitle = t.copyWeekdayHours(dayLabel);
  const destinationDays = copyTargets === null
    ? []
    : orderWorkingDays(workingForm.getValues("days"), language)
        .map(({ dayOfWeek }) => dayOfWeek)
        .filter((dayOfWeek) => dayOfWeek !== day.dayOfWeek);

  function applyWeekdayCopy() {
    if (!copyTargets?.length) return;

    const sourceIntervals = workingForm.getValues(fieldName);
    const draftDays = workingForm.getValues("days");

    const nextDays = draftDays.map((draftDay) => {
      if (!copyTargets.includes(draftDay.dayOfWeek)) return draftDay;

      return {
        ...draftDay,
        intervals: sourceIntervals.map((interval) => ({ ...interval })),
      };
    });

    workingForm.reset({ days: nextDays }, { keepDefaultValues: true });
    setCopyTargets(null);
  }

  if (!isEditing) {
    return (
      <div className="availability-schedule-day">
        <strong>{dayLabel}</strong>
        <span className="availability-closed-text">
          {day.intervals.map(({ startTime, endTime }) => `${startTime}–${endTime}`).join(", ") || t.closed}
        </span>
      </div>
    );
  }

  return (
    <div className={`availability-schedule-day is-editing${isWorkingDay ? "" : " is-closed"}`}>
      <label className="availability-weekday-label">
        <span className="availability-day-switch">
          <input
            type="checkbox"
            role="switch"
            aria-label={`${dayLabel} – ${t.workingHoursTitle}`}
            checked={isWorkingDay}
            disabled={saving}
            onChange={(event) => {
              if (event.target.checked) {
                replace([{ startTime: "09:00", endTime: "17:00" }]);
              } else {
                replace([]);
                setCopyTargets(null);
              }
            }}
          />
          <span className="availability-day-switch-track" aria-hidden="true" />
        </span>
        <strong>{dayLabel}</strong>
      </label>

      <div className="availability-weekday-controls">
        <div className="availability-inline-intervals">
          {isWorkingDay ? (
            fields.map((field, intervalIndex) => {
              const intervalErrors =
                workingForm.formState.errors.days?.[day.dayOfWeek]?.intervals?.[
                  intervalIndex
                ];
              return (
                <span className="availability-inline-interval" key={field.id}>
                  <input
                    type="time"
                    lang={language === "et" ? "et-EE" : "en-GB"}
                    aria-label={`${dayLabel} ${t.startTime} ${intervalIndex + 1}`}
                    {...workingForm.register(
                      `${fieldName}.${intervalIndex}.startTime`,
                    )}
                    disabled={saving}
                  />
                  <span>–</span>
                  <input
                    type="time"
                    lang={language === "et" ? "et-EE" : "en-GB"}
                    aria-label={`${dayLabel} ${t.endTime} ${intervalIndex + 1}`}
                    {...workingForm.register(
                      `${fieldName}.${intervalIndex}.endTime`,
                    )}
                    disabled={saving}
                  />
                  {fields.length > 1 && (
                    <button
                      type="button"
                      className="availability-inline-remove"
                      aria-label={`${t.removeInterval}: ${dayLabel} ${intervalIndex + 1}`}
                      title={t.removeInterval}
                      onClick={() => remove(intervalIndex)}
                      disabled={saving}
                    >
                      <DashboardIcon name="trash" />
                    </button>
                  )}
                  {intervalErrors?.startTime && (
                    <small className="field-error" role="alert">
                      {intervalErrors.startTime.message}
                    </small>
                  )}
                  {intervalErrors?.endTime && (
                    <small className="field-error" role="alert">
                      {intervalErrors.endTime.message}
                    </small>
                  )}
                </span>
              );
            })
          ) : (
            <span className="availability-closed-text">{t.closed}</span>
          )}
        </div>

        {isWorkingDay && (
          <div className="availability-weekday-actions">
            <button
              type="button"
              className="availability-inline-add"
              onClick={() => append({ startTime: "", endTime: "" })}
              disabled={saving}
              aria-label={t.addInterval}
              title={t.addInterval}
            >
              <DashboardIcon name="add" />
            </button>
            <button
              type="button"
              className="availability-weekday-copy"
              disabled={saving}
              aria-haspopup="dialog"
              aria-label={copyTitle}
              title={copyTitle}
              onClick={() => setCopyTargets([])}
            >
              <DashboardIcon name="copy" />
            </button>
          </div>
        )}
      </div>

      {isWorkingDay && copyTargets !== null && (
        <ModalFrame
          className="availability-weekday-copy-modal"
          titleId={copyTitleId}
          title={copyTitle}
          closeLabel={t.close}
          onClose={() => setCopyTargets(null)}
          saving={saving}
        >
          <fieldset className="availability-weekday-copy-options" disabled={saving}>
            <legend className="sr-only">{t.weekday}</legend>
            <label className="availability-weekday-copy-all">
              <input
                type="checkbox"
                checked={copyTargets.length === destinationDays.length}
                onChange={(event) => setCopyTargets(event.target.checked ? destinationDays : [])}
              />
              {t.selectAllWeekdays}
              <span className="availability-weekday-copy-count">
                {t.selectedWeekdays(copyTargets.length, destinationDays.length)}
              </span>
            </label>
            <div className="availability-weekday-copy-days">
              {destinationDays.map((dayOfWeek) => (
                <label key={dayOfWeek}>
                  <input
                    type="checkbox"
                    checked={copyTargets.includes(dayOfWeek)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setCopyTargets((current) =>
                        checked
                          ? [...current, dayOfWeek]
                          : current.filter((value) => value !== dayOfWeek),
                      );
                    }}
                  />
                  {format(
                    new Date(Date.UTC(2026, 0, 4 + dayOfWeek)),
                    "EEEE",
                    { locale },
                  )}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="availability-inline-actions">
            <button type="button" className="availability-inline-cancel" onClick={() => setCopyTargets(null)}>
              {t.cancel}
            </button>
            <button type="button" className="availability-inline-save" disabled={!copyTargets.length || saving} onClick={applyWeekdayCopy}>
              {t.applyHoursCopy}
            </button>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}

function ActionMenu({ label, children }) {
  return (
    <details className="availability-more-menu">
      <summary aria-label={label} title={label}>
        <DashboardIcon name="more" />
      </summary>
      <div className="availability-more-menu-items">{children}</div>
    </details>
  );
}

export function AvailabilityPage(props) {
  const {
    activeEmployees,
    addEmployee,
    addService,
    business,
    canManage,
    deleteEmployee,
    deleteService,
    employees,
    employeeForm,
    format,
    language,
    leaveWorkingHours,
    locale,
    saving,
    saveEmployee,
    saveService,
    resetWorkingHours,
    saveWorkingHours,
    services,
    serviceForm,
    setSelectedEmployeeId,
    t,
    updateActiveState,
    workingForm,
  } = props;
  const [expandedEmployeeId, setExpandedEmployeeId] = useState("");
  const [modal, setModal] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const [copyFromEmployeeId, setCopyFromEmployeeId] = useState("");
  const [copiedScheduleEmployeeId, setCopiedScheduleEmployeeId] = useState("");

  useEffect(() => {
    if (!modal) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !saving) setModal(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modal, saving]);

  const openEmployeeModal = (employee = null) => {
    setPhotoError("");
    employeeForm.clearErrors();
    employeeForm.reset(
      employee
        ? {
            name: employee.name,
            description: employee.description ?? "",
            profileImageUrl: employee.profileImageUrl ?? "",
          }
        : { name: "", description: "", profileImageUrl: "" },
    );
    setModal({ type: "employee", employee });
  };

  const openServiceModal = (service = null) => {
    serviceForm.clearErrors();
    serviceForm.reset(
      service
        ? {
            name: service.name,
            description: service.description ?? "",
            color: service.color,
            durationMinutes: service.durationMinutes,
            price: Number(service.price),
            bookingAssignmentMode: service.bookingAssignmentMode ?? "BOTH",
            employeeIds: (service.employeeServices ?? [])
              .filter(({ employee }) => employee?.isActive !== false)
              .map(({ employeeId }) => employeeId),
          }
        : {
            name: "",
            description: "",
            color: "#2663eb",
            durationMinutes: 30,
            price: 0,
            employeeIds: [],
            bookingAssignmentMode: "BOTH",
          },
    );
    setModal({ type: "service", service });
  };

  const closeModal = () => {
    if (saving) return;
    if (modal?.type === "employee") {
      employeeForm.reset();
      employeeForm.clearErrors();
    } else if (modal?.type === "service") {
      serviceForm.reset();
      serviceForm.clearErrors();
    }
    setModal(null);
  };

  const cancelInlineEdit = () => {
    resetWorkingHours();
    setCopiedScheduleEmployeeId("");
  };

  const submitInlineEdit = async (event) => {
    const saved = await saveWorkingHours(event);
    if (saved) {
      setCopiedScheduleEmployeeId("");
    }
  };

  const updatePhoto = async (event) => {
    const [file] = event.target.files ?? [];
    if (!file) return;
    setPhotoError("");
    employeeForm.clearErrors("profileImageUrl");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      const message =
        file.size > 10 * 1024 * 1024 ? t.imageTooLarge : t.validationImage;
      showProfileImageError(employeeForm, message);
      setPhotoError(message);
      event.target.value = "";
      return;
    }
    try {
      const image = await resizeProfileImage(file);
      employeeForm.setValue("profileImageUrl", image, {
        shouldDirty: true,
        shouldValidate: true,
      });
    } catch (error) {
      const message =
        error.message === "too-large" ? t.imageTooLarge : t.validationImage;
      showProfileImageError(
        employeeForm,
        message,
      );
      setPhotoError(message);
    } finally {
      event.target.value = "";
    }
  };

  const currencyFormatter = new Intl.NumberFormat(
    language === "et" ? "et-EE" : "en-GB",
    { style: "currency", currency: business.currency },
  );

  return (
    <div className="dashboard-settings-grid availability-page">
      {!canManage && (
        <div className="dashboard-setup-callout role-warning">
          <p>{t.roleRequired}</p>
        </div>
      )}

      <section className="dashboard-panel settings-panel availability-panel">
        <div className="availability-panel-toolbar">
          <PanelHeader title={t.employeesTitle} />
          {canManage && (
            <button
              type="button"
              className="primary-button availability-add-button"
              title={t.addEmployee}
              aria-label={t.addEmployee}
              onClick={() => openEmployeeModal()}
            >
              <DashboardIcon name="add" />
              <span className="availability-add-label">{t.addEmployee}</span>
            </button>
          )}
        </div>
        <ul className="settings-list availability-list">
          {employees.length ? (
            employees.map((employee) => (
              <li className="availability-list-row" key={employee.id}>
                <EmployeeAvatar employee={employee} />
                <span className="settings-list-main">
                  <strong>{employee.name}</strong>
                </span>
                <span className="availability-row-actions">
                  <span
                    className={`availability-status ${employee.isActive ? "is-active" : "is-paused"}`}
                  >
                    {employee.isActive ? t.active : t.inactive}
                  </span>
                  {canManage && (
                    <ActionMenu label={`${t.moreActions}: ${employee.name}`}>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={(event) => {
                          event.currentTarget.closest("details").open = false;
                          openEmployeeModal(employee);
                        }}
                      >
                        <DashboardIcon name="edit" />
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={(event) => {
                          event.currentTarget.closest("details").open = false;
                          updateActiveState("employees", employee);
                        }}
                      >
                        <DashboardIcon
                          name={employee.isActive ? "pause" : "play"}
                        />
                        {employee.isActive ? t.pause : t.activate}
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        disabled={saving}
                        onClick={(event) => {
                          event.currentTarget.closest("details").open = false;
                          setModal({ type: "remove-employee", employee });
                        }}
                      >
                        <DashboardIcon name="trash" />
                        {t.removeEmployee}
                      </button>
                    </ActionMenu>
                  )}
                </span>
              </li>
            ))
          ) : (
            <li className="settings-empty">{t.noEmployeesInWorkspace}</li>
          )}
        </ul>
      </section>

      <section className="dashboard-panel settings-panel availability-panel">
        <div className="availability-panel-toolbar">
          <PanelHeader title={t.servicesTitle} />
          {canManage && (
            <button
              type="button"
              className="primary-button availability-add-button"
              title={t.addService}
              aria-label={t.addService}
              onClick={() => openServiceModal()}
            >
              <DashboardIcon name="add" />
              <span className="availability-add-label">{t.addService}</span>
            </button>
          )}
        </div>
        <ul className="settings-list availability-list">
          {services.length ? (
            services.map((service) => {
              const assignedEmployees = (service.employeeServices ?? [])
                .map(({ employee }) => employee?.name)
                .filter(Boolean);
              return (
                <li className="availability-list-row" key={service.id}>
                  <span
                    className="service-color-dot availability-service-dot"
                    style={{ backgroundColor: service.color }}
                    aria-hidden="true"
                  />
                  <span className="settings-list-main">
                    <strong>{service.name}</strong>
                    <small className="availability-row-meta">
                      {service.durationMinutes} {t.minutes}
                      {" · "}
                      {currencyFormatter.format(Number(service.price))}
                      {assignedEmployees.length > 0 &&
                        ` · ${assignedEmployees.join(", ")}`}
                    </small>
                  </span>
                  <span className="availability-row-actions">
                    <span
                      className={`availability-status ${service.isActive ? "is-active" : "is-paused"}`}
                    >
                      {service.isActive ? t.active : t.inactive}
                    </span>
                    {canManage && (
                      <ActionMenu label={`${t.moreActions}: ${service.name}`}>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={(event) => {
                            event.currentTarget.closest("details").open = false;
                            openServiceModal(service);
                          }}
                        >
                          <DashboardIcon name="edit" />
                          {t.edit}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={(event) => {
                            event.currentTarget.closest("details").open = false;
                            updateActiveState("services", service);
                          }}
                        >
                          <DashboardIcon
                            name={service.isActive ? "pause" : "play"}
                          />
                          {service.isActive ? t.pause : t.activate}
                        </button>
                        <button
                          type="button"
                          className="is-danger"
                          disabled={saving}
                          onClick={(event) => {
                            event.currentTarget.closest("details").open = false;
                            setModal({ type: "remove-service", service });
                          }}
                        >
                          <DashboardIcon name="trash" />
                          {t.removeService}
                        </button>
                      </ActionMenu>
                    )}
                  </span>
                </li>
              );
            })
          ) : (
            <li className="settings-empty">{t.noServicesInWorkspace}</li>
          )}
        </ul>
      </section>

      <section className="dashboard-panel settings-panel working-hours-panel availability-panel">
        <div className="availability-panel-toolbar">
          <PanelHeader
            title={t.workingHoursTitle}
            description={t.workingHoursHelp}
          />
        </div>
        {employees.length ? (
          <div className="employee-schedule-list">
            {employees.map((employee) => {
              const days = orderWorkingDays(
                getEmployeeWorkingDays(employee),
                language,
              );
              const isExpanded = expandedEmployeeId === employee.id;
              return (
                <details
                  className="employee-schedule-card"
                  key={employee.id}
                  open={isExpanded}
                >
                  <summary className="employee-schedule-summary" onClick={(event) => {
                    event.preventDefault();
                    leaveWorkingHours(() => {
                      setExpandedEmployeeId(isExpanded ? "" : employee.id);
                      if (isExpanded) return;
                      setSelectedEmployeeId(employee.id);
                      resetWorkingHours({ days: getEmployeeWorkingDays(employee) });
                      setCopyFromEmployeeId("");
                      setCopiedScheduleEmployeeId("");
                    });
                  }}>
                    <EmployeeAvatar employee={employee} />
                    <span className="settings-list-main">
                      <strong>{employee.name}</strong>
                      <small className="availability-schedule-summary">
                        {getScheduleSummary(
                          employee,
                          format,
                          locale,
                          t,
                          language,
                        )}
                      </small>
                    </span>
                    <DashboardIcon
                      name="chevronDown"
                      className="employee-schedule-chevron"
                    />
                  </summary>
                  {isExpanded && (
                    <form
                      className="employee-schedule-content"
                      onSubmit={submitInlineEdit}
                    >
                      {canManage && employees.length > 1 && (
                        <div className="availability-schedule-copy">
                          <label>
                            <span>{t.copyHoursFrom}</span>
                            <span className="dashboard-filter-control">
                              <select
                                value={copyFromEmployeeId}
                                onChange={(event) =>
                                  setCopyFromEmployeeId(event.target.value)
                                }
                              >
                                <option value="">{t.selectEmployee}</option>
                                {employees
                                  .filter((other) => other.id !== employee.id)
                                  .map((other) => (
                                    <option key={other.id} value={other.id}>
                                      {other.name}
                                    </option>
                                  ))}
                              </select>
                              <DashboardIcon name="chevronDown" />
                            </span>
                          </label>
                          <button
                            type="button"
                            className="primary-button compact-action-button"
                            disabled={!copyFromEmployeeId || saving}
                            onClick={() => {
                              const source = employees.find(
                                (other) => other.id === copyFromEmployeeId,
                              );
                              if (source) {
                                resetWorkingHours({
                                  days: getEmployeeWorkingDays(source),
                                }, { keepDefaultValues: true });
                                setCopiedScheduleEmployeeId(employee.id);
                              }
                            }}
                          >
                            <DashboardIcon name="copy" />
                            {t.copyHours}
                          </button>
                        </div>
                      )}
                      {copiedScheduleEmployeeId === employee.id && (
                        <p className="availability-copy-notice" role="status">{t.scheduleCopied}</p>
                      )}

                      <div className="availability-schedule-details">
                        {days.map((day) => (
                          <InlineScheduleDay
                            key={day.dayOfWeek}
                            day={day}
                            format={format}
                            locale={locale}
                            language={language}
                            t={t}
                            isEditing={canManage}
                            saving={saving}
                            workingForm={workingForm}
                          />
                        ))}
                      </div>
                      {canManage && (
                        <div className="availability-inline-actions availability-weekly-actions">
                          <button
                            type="button"
                            className="availability-inline-cancel"
                            onClick={cancelInlineEdit}
                            disabled={saving}
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="submit"
                            className="availability-inline-save"
                            disabled={saving}
                          >
                            {saving ? t.saving : t.saveChanges}
                          </button>
                        </div>
                      )}
                    </form>
                  )}
                </details>
              );
            })}
          </div>
        ) : (
          <p className="dashboard-empty-copy">{t.noEmployeesInWorkspace}</p>
        )}
      </section>

      {modal?.type === "employee" && (
        <ModalFrame
          className="availability-modal"
          titleId="availability-employee-title"
          title={
            modal.employee
              ? `${t.edit} · ${modal.employee.name}`
              : t.addEmployee
          }
          closeLabel={t.cancel}
          onClose={closeModal}
          saving={saving}
        >
          <form
            className="availability-modal-form"
            onSubmit={async (event) => {
              const save = modal.employee
                ? employeeForm.handleSubmit((values) =>
                    saveEmployee(modal.employee, values),
                  )
                : addEmployee;
              if (await save(event)) closeModal();
            }}
          >
            <label>
              <span>{t.employeeName}</span>
              <input
                {...employeeForm.register("name")}
                maxLength={160}
                autoFocus
                disabled={saving}
              />
              {employeeForm.formState.errors.name && (
                <small className="field-error" role="alert">
                  {employeeForm.formState.errors.name.message}
                </small>
              )}
            </label>
            <label>
              <span>{t.employeeDescription}</span>
              <textarea
                {...employeeForm.register("description")}
                rows={3}
                maxLength={1000}
                disabled={saving}
              />
              {employeeForm.formState.errors.description && (
                <small className="field-error" role="alert">
                  {employeeForm.formState.errors.description.message}
                </small>
              )}
            </label>
            <label className="availability-photo-field">
              <span>{t.employeePhoto}</span>
              <span className="management-photo-control">
                <span className="employee-avatar employee-photo-preview">
                  {employeeForm.watch("profileImageUrl") ? (
                    <img
                      src={employeeForm.watch("profileImageUrl")}
                      alt=""
                    />
                  ) : (
                    getEmployeeInitials(employeeForm.watch("name") ?? "")
                  )}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label={t.employeePhoto}
                  onChange={updatePhoto}
                  disabled={saving}
                />
                {employeeForm.watch("profileImageUrl") && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      employeeForm.clearErrors("profileImageUrl");
                      employeeForm.setValue("profileImageUrl", "", {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }}
                    disabled={saving}
                  >
                    {t.removePhoto}
                  </button>
                )}
              </span>
              {employeeForm.formState.errors.profileImageUrl && (
                <small className="field-error" role="alert">
                  {employeeForm.formState.errors.profileImageUrl.message}
                </small>
              )}
              {photoError && (
                <small className="field-error" role="alert">
                  {photoError}
                </small>
              )}
            </label>
            <div className="dashboard-modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={closeModal}
                disabled={saving}
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={saving || Boolean(photoError)}
              >
                <DashboardIcon name="save" />
                {saving ? t.saving : t.saveChanges}
              </button>
            </div>
          </form>
        </ModalFrame>
      )}

      {modal?.type === "service" && (
        <ModalFrame
          className="availability-modal"
          titleId="availability-service-title"
          title={modal.service ? `${t.edit} · ${modal.service.name}` : t.addService}
          closeLabel={t.cancel}
          onClose={closeModal}
          saving={saving}
        >
          <form
            className="availability-modal-form"
            onSubmit={async (event) => {
              const save = modal.service
                ? serviceForm.handleSubmit((values) =>
                    saveService(modal.service, values),
                  )
                : addService;
              if (await save(event)) closeModal();
            }}
          >
            <div className="availability-form-section">
              <h3>{t.serviceName}</h3>
              <label>
                <span>{t.serviceName}</span>
                <input
                  {...serviceForm.register("name")}
                  maxLength={160}
                  autoFocus
                  disabled={saving}
                />
                {serviceForm.formState.errors.name && (
                  <small className="field-error" role="alert">
                    {serviceForm.formState.errors.name.message}
                  </small>
                )}
              </label>
              <label>
                <span>{t.serviceDescription}</span>
                <textarea
                  {...serviceForm.register("description")}
                  rows={3}
                  maxLength={1000}
                  disabled={saving}
                />
                {serviceForm.formState.errors.description && (
                  <small className="field-error" role="alert">
                    {serviceForm.formState.errors.description.message}
                  </small>
                )}
              </label>
              <div className="form-two-columns">
                <label>
                  <span>{t.duration}</span>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    {...serviceForm.register("durationMinutes")}
                    disabled={saving}
                  />
                  {serviceForm.formState.errors.durationMinutes && (
                    <small className="field-error" role="alert">
                      {serviceForm.formState.errors.durationMinutes.message}
                    </small>
                  )}
                </label>
                <label>
                  <span>{t.price}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    {...serviceForm.register("price")}
                    disabled={saving}
                  />
                  {serviceForm.formState.errors.price && (
                    <small className="field-error" role="alert">
                      {serviceForm.formState.errors.price.message}
                    </small>
                  )}
                </label>
              </div>
            </div>
            <div className="availability-form-section">
              <h3>{t.assignEmployee}</h3>
              <fieldset className="service-edit-employee-fieldset">
                <legend>{t.assignEmployee}</legend>
                {activeEmployees.length ? (
                  <span className="service-edit-employees">
                    {activeEmployees.map((employee) => (
                      <label key={employee.id} className="checkbox-label">
                        <input
                          type="checkbox"
                          value={employee.id}
                          {...serviceForm.register("employeeIds")}
                          disabled={saving}
                        />
                        {employee.name}
                      </label>
                    ))}
                  </span>
                ) : (
                  <small>{t.noEmployees}</small>
                )}
                {serviceForm.formState.errors.employeeIds && (
                  <small className="field-error" role="alert">
                    {serviceForm.formState.errors.employeeIds.message}
                  </small>
                )}
              </fieldset>
              <fieldset className="service-edit-employee-fieldset">
                <legend>{t.specialistSelection}</legend>

                {[
                  { value: "BOTH", label: t.allowBothAssignmentModes },
                  { value: "NAMED_ONLY", label: t.customerChoosesSpecialist },
                  { value: "AUTO_ONLY", label: t.automaticallyAssignSpecialist },
                ].map(({ value, label }) => (
                  <label key={value} className="service-assignment-option">
                    <input
                      type="radio"
                      value={value}
                      {...serviceForm.register("bookingAssignmentMode")}
                      disabled={saving}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <ServiceColorPicker
                value={serviceForm.watch("color")}
                onChange={(color) =>
                  serviceForm.setValue("color", color, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                disabled={saving}
                label={t.serviceColor}
                t={t}
              />
            </div>
            <div className="dashboard-modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={closeModal}
                disabled={saving}
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={saving || !activeEmployees.length}
              >
                <DashboardIcon name="save" />
                {saving ? t.saving : t.saveChanges}
              </button>
            </div>
          </form>
        </ModalFrame>
      )}

      {(modal?.type === "remove-employee" ||
        modal?.type === "remove-service") && (
        <ModalFrame
          className="availability-modal availability-confirm-modal"
          titleId="availability-remove-title"
          title={
            modal.type === "remove-service"
              ? t.removeService
              : t.removeEmployee
          }
          closeLabel={t.cancel}
          onClose={closeModal}
          saving={saving}
        >
          <p>
            {modal.type === "remove-service"
              ? t.confirmDeleteService
              : t.confirmDeleteEmployee}
          </p>
          <div className="dashboard-modal-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={closeModal}
              disabled={saving}
            >
              {t.cancel}
            </button>
            <button
              type="button"
              className="primary-button availability-danger-button"
              disabled={saving}
              onClick={async () => {
                const removed =
                  modal.type === "remove-service"
                    ? await deleteService(modal.service)
                    : await deleteEmployee(modal.employee);
                if (removed) setModal(null);
              }}
            >
              <DashboardIcon name="trash" />
              {saving
                ? t.saving
                : modal.type === "remove-service"
                  ? t.removeService
                  : t.removeEmployee}
            </button>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
