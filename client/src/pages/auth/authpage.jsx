import { useState } from "react";
import { loginUser, registerUser } from "../../services/authApi.js";
import "../../styles/auth.css";

import logoSvgcal from "../../assets/SQcal.svg";

function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const [values, setValues] = useState({
    businessName: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setError("");
    setSuccess("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const email = values.email.trim();
    const password = values.password;
    const businessName = values.businessName.trim();

    if (isRegister && !businessName) {
      setError("Ettevõtte nimi on kohustuslik.");
      return;
    }

    if (isRegister && businessName.length > 160) {
      setError("Ettevõtte nimi võib olla kuni 160 tähemärki pikk.");
      return;
    }

    if (!email || !password) {
      setError("E-post ja parool on kohustuslikud.");
      return;
    }

    if (isRegister && password.length < 8) {
      setError("Parool peab olema vähemalt 8 tähemärki pikk.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = isRegister
        ? await registerUser({ businessName, email, password })
        : await loginUser({ email, password });

      if (result.token) {
        window.location.assign("/dashboard");
        return;
      }

      setSuccess(result.message || "Toiming õnnestus.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Tekkis ootamatu viga. Proovi uuesti.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <a
          aria-label="SmartQueue avaleht"
          className="auth-brand"
          href="/login"
        >
          <img src={logoSvgcal} alt="" />
          SmartQueue
        </a>

        <div className="auth-brand-copy">
          <p className="auth-brand-title">Broneeringud ja tööajad ühes kohas</p>
          <p>Halda oma ettevõtte kalendrit ja lase klientidel ise aega broneerida.</p>
        </div>
      </aside>

      <main className="auth-main">
        <section
          aria-labelledby="auth-title"
          className="auth-card"
        >
          <nav
            aria-label="Konto toiming"
            className="auth-mode-navigation"
          >
            <a
              aria-current={!isRegister ? "page" : undefined}
              className="auth-mode-link"
              href="/login"
            >
              Logi sisse
            </a>
            <a
              aria-current={isRegister ? "page" : undefined}
              className="auth-mode-link"
              href="/register"
            >
              Loo konto
            </a>
          </nav>

          <div className="auth-intro">
            <h1 id="auth-title">
              {isRegister ? "Loo ettevõtte konto" : "Logi tööruumi sisse"}
            </h1>
            <p>
              {isRegister
                ? "Alusta SmartQueue kasutamist oma ettevõttes."
                : "Logi sisse, et hallata oma ettevõtte broneeringuid."}
            </p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} aria-describedby={error ? "auth-error" : undefined}>
            {isRegister && (
              <div className="auth-field">
                <label className="auth-field-label" htmlFor="businessName">
                  Ettevõtte nimi:
                </label>
                <input
                  autoComplete="organization"
                  className="auth-field-input"
                  id="businessName"
                  maxLength={160}
                  name="businessName"
                  onChange={updateField}
                  placeholder="Näiteks Minu ettevõte"
                  required
                  value={values.businessName}
                />
              </div>
            )}

            <div className="auth-field">
              <label className="auth-field-label" htmlFor="email">
                E-posti aadress:
              </label>
              <input
                autoComplete="email"
                className="auth-field-input"
                id="email"
                name="email"
                onChange={updateField}
                placeholder="nimi@ettevote.ee"
                required
                type="email"
                value={values.email}
              />
            </div>

            <div className="auth-field">
              <label className="auth-field-label" htmlFor="password">
                Parool:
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
                  isRegister ? "Vähemalt 8 tähemärki" : "Sisesta parool"
                }
                required
                type="password"
                value={values.password}
              />
            </div>

            {error && (
              <p className="auth-notice auth-notice--error" id="auth-error" role="alert">
                {error}
              </p>
            )}

            {success && (
              <p className="auth-notice auth-notice--success" role="status">
                {success}
              </p>
            )}

            <button
              className="auth-submit"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting
                ? "Palun oota..."
                : isRegister
                  ? "Loo konto"
                  : "Logi sisse"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

export default AuthPage;
