import { useEffect, useRef, useState } from "react";
import { translateError } from "../../../i18n/translations.js";
import { dashboardRequest } from "../../../services/authApi.js";

const themes = ["light", "dark", "ocean", "forest", "glass", "borderless"];

export function DashboardAccountMenu({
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
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const menuRef = useRef(null);
  const initial =
    (user?.name?.trim()?.[0] ?? user?.email?.trim()?.[0] ?? "S").toLocaleUpperCase();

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

  const saveProfile = async (event) => {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      const result = await dashboardRequest("/dashboard/profile", {
        method: "PATCH",
        body: { name },
      });
      onProfileUpdated(result.user);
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
        {initial}
      </button>
      {isOpen && (
        <section className="dashboard-account-popover" aria-label={t.account}>
          <div className="dashboard-account-identity">
            <span className="dashboard-account-popover-avatar" aria-hidden="true">
              {initial}
            </span>
            <span>
              <strong>{user?.name || t.account}</strong>
              <small>{user?.email}</small>
              <small>{roleLabel}</small>
            </span>
          </div>
          <button
            type="button"
            className="dashboard-account-menu-item"
            onClick={() => {
              setName(user?.name ?? "");
              setError("");
              setIsEditing(true);
            }}
          >
            {t.editProfile}
          </button>
          <label className="dashboard-theme-control">
            <span>{t.theme}</span>
            <select
              value={theme}
              onChange={(event) => setTheme(event.target.value)}
              aria-label={t.theme}
            >
              {themes.map((value) => (
                <option key={value} value={value}>
                  {t[`theme${value[0].toUpperCase()}${value.slice(1)}`]}
                </option>
              ))}
            </select>
          </label>
          <div className="dashboard-account-popover-footer">
            <button
              type="button"
              className="signout-button"
              onClick={onSignOut}
            >
              {t.signOut}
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
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label>
                <span>{t.accountEmail}</span>
                <input type="email" value={user?.email ?? ""} readOnly />
              </label>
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
                  disabled={isSaving || !name.trim()}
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
