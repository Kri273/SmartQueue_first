import { useEffect, useState } from "react";
import { usePreferredLanguage, workspaceLanguageKey } from "../../i18n/usePreferredLanguage.js";
import { loginUser, registerUser } from "../../services/authApi.js";
import { setHoverOrigin } from "../../utils/radialReveal.js";
import { authTranslations, getAuthErrorMessage } from "./authTranslations.js";
import "../../styles/auth.css";

import logoSvgcal from "../../assets/SQcal.svg";

function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const [language, setLanguage] = usePreferredLanguage(workspaceLanguageKey);
  const t = authTranslations[language];
  const title = isRegister ? t.registerTitle : t.loginTitle;
  const languageLabel = `${t.language}: ${language === "et" ? "English" : "Eesti"}`;
  const [values, setValues] = useState({
    businessName: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const errorMessage = typeof error === "string" ? t[error] : error && getAuthErrorMessage(error, language);

  useEffect(() => {
    document.title = `${title} · SmartQueue`;
  }, [title]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    const email = values.email.trim();
    const password = values.password;
    const businessName = values.businessName.trim();

    if (isRegister && !businessName) {
      setError("businessRequired");
      return;
    }

    if (isRegister && businessName.length > 160) {
      setError("businessTooLong");
      return;
    }

    if (!email || !password) {
      setError("credentialsRequired");
      return;
    }

    if (event.currentTarget.elements.namedItem("email").validity.typeMismatch) {
      setError("invalidEmail");
      return;
    }

    if (isRegister && password.length < 8) {
      setError("shortPassword");
      return;
    }

    setIsSubmitting(true);

    try {
      await (isRegister
        ? registerUser({ businessName, email, password })
        : loginUser({ email, password }));
      window.location.assign("/dashboard");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError : "requestFailed");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <a
          aria-label={t.home}
          className="auth-brand"
          href="/login"
        >
          <img src={logoSvgcal} alt="" />
          SmartQueue
        </a>

        <div className="auth-brand-copy">
          <p className="auth-brand-title">{t.brandTitle}</p>
          <p>{t.brandDescription}</p>
        </div>
      </aside>

      <main className="auth-main">
        <section
          aria-labelledby="auth-title"
          className="auth-card"
        >
          <div className="auth-controls">
            <nav aria-label={t.accountAction} className="auth-mode-navigation">
              <a
                aria-current={!isRegister ? "page" : undefined}
                className="auth-mode-link radial-reveal"
                href="/login"
                onPointerEnter={setHoverOrigin}
              >
                {t.signIn}
              </a>
              <a
                aria-current={isRegister ? "page" : undefined}
                className="auth-mode-link radial-reveal"
                href="/register"
                onPointerEnter={setHoverOrigin}
              >
                {t.createAccount}
              </a>
            </nav>
            <button
              type="button"
              aria-label={languageLabel}
              title={languageLabel}
              className="auth-language-toggle"
              onClick={() => setLanguage((current) => (current === "et" ? "en" : "et"))}
            >
              {language === "et" ? "EN" : "ET"}
            </button>
          </div>

          <div className="auth-intro">
            <h1 id="auth-title">{title}</h1>
            <p>{isRegister ? t.registerDescription : t.loginDescription}</p>
          </div>

          <form
            className="auth-form"
            onSubmit={handleSubmit}
            aria-describedby={errorMessage ? "auth-error" : undefined}
            noValidate
          >
            {isRegister && (
              <div className="auth-field">
                <label className="auth-field-label" htmlFor="businessName">
                  {t.businessName}
                </label>
                <input
                  autoComplete="organization"
                  className="auth-field-input"
                  id="businessName"
                  maxLength={160}
                  name="businessName"
                  onChange={updateField}
                  placeholder={t.businessPlaceholder}
                  required
                  value={values.businessName}
                />
              </div>
            )}

            <div className="auth-field">
              <label className="auth-field-label" htmlFor="email">
                {t.email}
              </label>
              <input
                autoComplete="email"
                className="auth-field-input"
                id="email"
                name="email"
                onChange={updateField}
                placeholder={t.emailPlaceholder}
                required
                type="email"
                value={values.email}
              />
            </div>

            <div className="auth-field">
              <label className="auth-field-label" htmlFor="password">
                {t.password}
              </label>
              <input
                autoComplete={
                  isRegister ? "new-password" : "current-password"
                }
                className="auth-field-input"
                id="password"
                minLength={isRegister ? 8 : undefined}
                name="password"
                onChange={updateField}
                placeholder={
                  isRegister ? t.registerPasswordPlaceholder : t.loginPasswordPlaceholder
                }
                required
                type="password"
                value={values.password}
              />
            </div>

            {errorMessage && (
              <p className="auth-notice auth-notice--error" id="auth-error" role="alert">
                {errorMessage}
              </p>
            )}

            <button
              className="auth-submit radial-reveal"
              disabled={isSubmitting}
              onPointerEnter={setHoverOrigin}
              type="submit"
            >
              {isSubmitting ? t.submitting : isRegister ? t.createAccount : t.signIn}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

export default AuthPage;
