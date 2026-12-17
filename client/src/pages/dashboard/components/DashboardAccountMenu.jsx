import { useEffect, useRef, useState } from "react";
import { translateError } from "../../../i18n/translations.js";
import { dashboardRequest } from "../../../services/authApi.js";
import { DashboardIcon } from "./DashboardIcon.jsx";

export function DashboardAccountMenu({
  business,
  canManage,
  onBusinessUpdated,
  language,
  onProfileUpdated,
  onSignOut,
  roleLabel,
  setTheme,
  theme,
  t,
  user,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const [businessName, setBusinessName] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const menuRef = useRef(null);
  const [initial] = user?.name?.trim() || user?.email?.trim() || "";
  const avatar = initial ? initial.toLocaleUpperCase() : (
    <DashboardIcon name="user" className="dashboard-avatar-icon" />
  );
  const themeLabels = {
    light: t.themeLight,
    dark: t.themeDark,
    ocean: t.themeOcean,
    forest: t.themeForest,
    glass: t.themeGlass,
  };

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        setIsEditing(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const profileChanged = name.trim() !== (user?.name ?? "").trim();
  const businessChanged = business && canManage && businessName.trim() !== business.name.trim();

  const saveProfile = async (event) => {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      if (profileChanged) {
        const result = await dashboardRequest("/dashboard/profile", {
          method: "PATCH",
          body: { name: name.trim() },
        });
        onProfileUpdated(result.user);
      }

      if (businessChanged) {
        const result = await dashboardRequest("/dashboard/business", {
          method: "PATCH",
          body: { businessId: business.id, name: businessName.trim() },
        });
        setBusinessName(result.business.name);
        onBusinessUpdated();
      }

      setIsEditing(false);
    } catch (saveError) {
      setError(translateError(saveError, language));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="dashboard-account-menu" ref={menuRef}>
      <button
        type="button"
        className="dashboard-avatar"
        aria-label={t.accountMenu}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {avatar}
      </button>
      {isOpen && (
        <section className="dashboard-account-popover" aria-label={t.account}>
          <div className="dashboard-account-identity">
            <span className="dashboard-account-popover-avatar" aria-hidden="true">
              {avatar}
            </span>
            <span>
              <strong>{user?.name || t.account}</strong>
              <small>{user?.email}</small>
              <small>{roleLabel}</small>
            </span>
          </div>
          <div className="dashboard-account-actions">
            <button
              type="button"
              className="dashboard-account-menu-item"
              onClick={() => {
                setName(user?.name ?? "");
                setBusinessName(business?.name ?? "");
                setError("");
                setIsEditing(true);
              }}
            >
              <DashboardIcon name="settings" />
              <span>{t.editProfile}</span>
              <span className="dashboard-account-menu-trailing" aria-hidden="true">
                <DashboardIcon name="chevronRight" />
              </span>
            </button>
            <label className="dashboard-account-menu-item dashboard-theme-control">
              <DashboardIcon name="theme" />
              <span>{t.theme}</span>
              <span className="dashboard-account-menu-trailing" aria-hidden="true">
                {themeLabels[theme]}
                <DashboardIcon name="chevronDown" />
              </span>
              <select
                value={theme}
                onChange={(event) => setTheme(event.target.value)}
                aria-label={t.theme}
              >
                {Object.entries(themeLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="dashboard-account-popover-footer">
            <button
              type="button"
              className="signout-button"
              onClick={onSignOut}
            >
              <DashboardIcon name="signOut" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </section>
      )}
      {isEditing && (
        <div
          className="dashboard-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsEditing(false);
          }}
        >
          <section
            className="dashboard-modal account-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-settings-title"
          >
            <div className="dashboard-modal-heading">
              <div>
                <h2 id="account-settings-title">{t.editProfile}</h2>
                <p>{t.accountSettingsDescription}</p>
              </div>
              <button
                type="button"
                className="modal-close-button"
                aria-label={t.close}
                onClick={() => setIsEditing(false)}
              >
                ×
              </button>
            </div>
            <form className="account-settings-form" onSubmit={saveProfile}>
              <label>
                <span>{t.displayName}</span>
                <input
                  autoComplete="name"
                  maxLength={160}
                  required={profileChanged}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label>
                <span>{t.accountEmail}</span>
                <input type="email" value={user?.email ?? ""} readOnly />
              </label>

              {business && canManage && (
                <label>
                  <span>{t.businessName}</span>
                  <input
                    value={businessName}
                    onChange={(event) => setBusinessName(event.target.value)}
                    maxLength={160}
                    required
                  />
                </label>
              )}
              {error && (
                <div className="dashboard-alert is-error" role="alert">
                  {error}
                </div>
              )}
              <div className="dashboard-modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setIsEditing(false)}
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={
                    isSaving ||
                    (profileChanged && !name.trim()) ||
                    (business && canManage && !businessName.trim()) ||
                    (!profileChanged && !businessChanged)
                  }
                >
                  {isSaving ? t.saving : t.saveChanges}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
