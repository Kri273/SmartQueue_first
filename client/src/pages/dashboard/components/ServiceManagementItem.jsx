import { useState } from "react";
import { DashboardIcon } from "./DashboardIcon.jsx";
import { ServiceColorPicker } from "./ServiceColorPicker.jsx";

export function ServiceManagementItem({
  employees,
  onSave,
  onToggleActive,
  saving,
  service,
  summary,
  t,
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(service.name);
  const [description, setDescription] = useState(service.description ?? "");
  const [color, setColor] = useState(service.color ?? "#2663eb");
  const [employeeIds, setEmployeeIds] = useState(() =>
    (service.employeeServices ?? [])
      .filter(({ employee }) => employee?.isActive !== false)
      .map(({ employeeId }) => employeeId),
  );

  const save = async (event) => {
    event.preventDefault();
    if (await onSave(service, { name, description, color, employeeIds })) {
      setEditing(false);
    }
  };

  return (
    <li className="management-item">
      <div className="management-item-summary">
        <span className="service-color-dot" style={{ backgroundColor: color }} aria-hidden="true" />
        <span className="settings-list-main">
          <strong>{service.name}</strong>
          <small>{service.description ? `${service.description} · ${summary}` : summary}</small>
        </span>
        <button
          type="button"
          className="availability-action-button"
          disabled={saving}
          onClick={() => onToggleActive("services", service)}
        >
          <DashboardIcon name={service.isActive ? "pause" : "play"} />
          <span>{service.isActive ? t.pause : t.activate}</span>
        </button>
        <button
          type="button"
          className="availability-action-button"
          disabled={saving}
          onClick={() => {
            setName(service.name);
            setDescription(service.description ?? "");
            setColor(service.color ?? "#2663eb");
            setEmployeeIds(
              (service.employeeServices ?? [])
                .filter(({ employee }) => employee?.isActive !== false)
                .map(({ employeeId }) => employeeId),
            );
            setEditing((current) => !current);
          }}
        >
          <DashboardIcon name="edit" />
          <span>{editing ? t.cancel : t.edit}</span>
        </button>
      </div>
      {editing && (
        <form className="management-item-editor" onSubmit={save}>
          <label>
            <span>{t.serviceName}</span>
            <input
              maxLength={160}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
            />
          </label>
          <label>
            <span>{t.serviceDescription}</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={saving}
            />
          </label>
          <fieldset className="service-edit-employee-fieldset">
            <legend>{t.assignEmployee}</legend>
            <span className="service-edit-employees">
              {employees.map((employee) => (
                <label key={employee.id} className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={employeeIds.includes(employee.id)}
                    disabled={saving}
                    onChange={(event) =>
                      setEmployeeIds((current) =>
                        event.target.checked
                          ? [...current, employee.id]
                          : current.filter((id) => id !== employee.id),
                      )
                    }
                  />
                  {employee.name}
                </label>
              ))}
            </span>
          </fieldset>
          <ServiceColorPicker
            value={color}
            onChange={setColor}
            disabled={saving}
            label={t.serviceColor}
            t={t}
          />
          <div className="management-item-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={saving || !name.trim() || !employeeIds.length}
            >
              <DashboardIcon name="save" />
              {saving ? t.saving : t.saveChanges}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
