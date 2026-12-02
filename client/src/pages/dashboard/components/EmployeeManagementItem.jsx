import { useState } from "react";
import { resizeProfileImage } from "../../../utils/profileImage.js";
import { DashboardIcon } from "./DashboardIcon.jsx";

export function EmployeeManagementItem({
  employee,
  onDelete,
  onSave,
  onToggleActive,
  saving,
  t,
}) {
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [draft, setDraft] = useState({});
  const [imageError, setImageError] = useState("");

  const openEditor = () => {
    setDraft({
      name: employee.name,
      description: employee.description ?? "",
      profileImageUrl: employee.profileImageUrl ?? "",
    });
    setImageError("");
    setEditing(true);
  };
  const updateDraft = (event) =>
    setDraft((current) => ({ ...current, [event.target.name]: event.target.value }));
  const updatePhoto = async (event) => {
    const [file] = event.target.files ?? [];
    if (!file) return;
    setImageError("");
    try {
      const profileImageUrl = await resizeProfileImage(file);
      setDraft((current) => ({ ...current, profileImageUrl }));
    } catch (error) {
      setImageError(error.message === "too-large" ? t.imageTooLarge : t.validationImage);
    } finally {
      event.target.value = "";
    }
  };
  const save = async (event) => {
    event.preventDefault();
    if (await onSave(employee, draft)) setEditing(false);
  };

  return (
    <li className="management-item">
      <div className="management-item-summary">
        <span className="employee-avatar">
          {employee.profileImageUrl ? (
            <img src={employee.profileImageUrl} alt="" />
          ) : (
            employee.name.trim().charAt(0).toLocaleUpperCase()
          )}
        </span>
        <span className="settings-list-main">
          <strong>{employee.name}</strong>
          <small>
            {employee.isActive ? t.active : t.inactive}
            {employee.description ? ` · ${employee.description}` : ""}
          </small>
        </span>
        <button
          type="button"
          className="availability-action-button danger"
          disabled={saving}
          onClick={() => setConfirmingDelete(true)}
        >
          <DashboardIcon name="trash" />
          <span>{t.removeEmployee}</span>
        </button>
        <button
          type="button"
          className="availability-action-button"
          disabled={saving}
          onClick={() => onToggleActive("employees", employee)}
        >
          <DashboardIcon name={employee.isActive ? "pause" : "play"} />
          <span>{employee.isActive ? t.pause : t.activate}</span>
        </button>
        <button
          type="button"
          className="availability-action-button"
          disabled={saving}
          onClick={openEditor}
        >
          <DashboardIcon name="edit" />
          <span>{t.edit}</span>
        </button>
      </div>
      {editing && (
        <form className="management-item-editor" onSubmit={save}>
          <label>
            <span>{t.employeeName}</span>
            <input
              name="name"
              maxLength={160}
              required
              value={draft.name}
              onChange={updateDraft}
              disabled={saving}
            />
          </label>
          <label>
            <span>{t.employeeDescription}</span>
            <textarea
              name="description"
              rows={3}
              maxLength={1000}
              value={draft.description}
              onChange={updateDraft}
              disabled={saving}
            />
          </label>
          <label>
            <span>{t.employeePhoto}</span>
            <span className="management-photo-control">
              <span className="employee-avatar">
                {draft.profileImageUrl ? (
                  <img src={draft.profileImageUrl} alt="" />
                ) : (
                  draft.name?.trim()?.[0]?.toLocaleUpperCase() || "?"
                )}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={t.employeePhoto}
                onChange={updatePhoto}
                disabled={saving}
              />
              {draft.profileImageUrl && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    setDraft((current) => ({ ...current, profileImageUrl: "" }))
                  }
                >
                  {t.removePhoto}
                </button>
              )}
            </span>
          </label>
          {imageError && <small className="field-error" role="alert">{imageError}</small>}
          <div className="management-item-actions">
            <button type="button" className="secondary-button" onClick={() => setEditing(false)}>
              {t.cancel}
            </button>
            <button type="submit" className="primary-button" disabled={saving || Boolean(imageError)}>
              <DashboardIcon name="save" />
              {saving ? t.saving : t.saveChanges}
            </button>
          </div>
        </form>
      )}
      {confirmingDelete && (
        <div className="management-delete-confirmation" role="group" aria-label={t.confirmDeleteEmployee}>
          <span>{t.confirmDeleteEmployee}</span>
          <button
            type="button"
            className="danger-text-button compact-action-button"
            disabled={saving}
            onClick={async () => {
              if (await onDelete(employee)) setConfirmingDelete(false);
            }}
          >
            <DashboardIcon name="trash" />
            {t.removeEmployee}
          </button>
          <button
            type="button"
            className="table-action-button"
            onClick={() => setConfirmingDelete(false)}
          >
            {t.cancel}
          </button>
        </div>
      )}
    </li>
  );
}
