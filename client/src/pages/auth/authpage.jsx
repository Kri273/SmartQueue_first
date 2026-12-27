import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { usePreferredLanguage, workspaceLanguageKey } from "../../i18n/usePreferredLanguage.js";
import { loginUser, registerUser } from "../../services/authApi.js";
import { setHoverOrigin } from "../../utils/radialReveal.js";
import { authTranslations, getAuthErrorMessage } from "./authTranslations.js";
import "../../styles/auth.css";

import logoSvgcal from "../../assets/SQcal.svg?no-inline";

const passwordVisibilityTimeoutMs = 5_000;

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
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const passwordAutocomplete = isRegister ? "new-password" : "current-password";
  const passwordToggleLabel = isPasswordVisible ? t.hidePassword : t.showPassword;
  const errorMessage = typeof error === "string" ? t[error] : error && getAuthErrorMessage(error, language);

  useEffect(() => {
    document.title = `${title} · SmartQueue`;
  }, [title]);

  useEffect(() => {
    if (!isPasswordVisible) return;

    const timeoutId = window.setTimeout(() => setIsPasswordVisible(false), passwordVisibilityTimeoutMs);
    return () => window.clearTimeout(timeoutId);
  }, [isPasswordVisible, values.password]);

  useEffect(() => {
    if (!isPasswordVisible) return;

    const hidePassword = () => {
      // Update the input before the browser finishes handling the background event.
      flushSync(() => setIsPasswordVisible(false));
    };
    const handleVisibilityChange = () => {
      if (document.hidden) hidePassword();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", hidePassword);
    window.addEventListener("pagehide", hidePassword);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", hidePassword);
      window.removeEventListener("pagehide", hidePassword);
    };
  }, [isPasswordVisible]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsPasswordVisible(false);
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
          <span className="smartqueue-wordmark">SmartQueue</span>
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
              <div className="auth-password-control">
                <input
                  autoCapitalize="none"
                  autoComplete={isPasswordVisible ? "off" : passwordAutocomplete}
                  autoCorrect="off"
                  className="auth-field-input"
                  id="password"
                  minLength={isRegister ? 8 : undefined}
                  name="password"
                  onChange={updateField}
                  placeholder={
                    isRegister ? t.registerPasswordPlaceholder : t.loginPasswordPlaceholder
                  }
                  required
                  spellCheck={false}
                  type={isPasswordVisible ? "text" : "password"}
                  value={values.password}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-controls="password"
                  aria-label={passwordToggleLabel}
                  title={passwordToggleLabel}
                  disabled={isSubmitting}
                  onClick={() => setIsPasswordVisible((visible) => !visible)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {isPasswordVisible ? (
                      <path d="M3 3l18 18M10.6 6.1c.5-.1.9-.1 1.4-.1 6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.4M6.5 7.7A17.6 17.6 0 0 0 2 12s3.6 6 10 6a11.8 11.8 0 0 0 4.1-.7M9.9 9.9a3 3 0 0 0 4.2 4.2" />
                    ) : (
                      <>
                        <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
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
