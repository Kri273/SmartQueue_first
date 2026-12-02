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
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto grid min-h-screen max-w-none md:grid-cols-2">
        <aside className="auth-brand-panel grid min-h-36 flex-col justify-center px-6 py-7 text-white sm:px-10 md:min-h-screen md:px-12 md:py-12">
          <a
            aria-label="SmartQueue avaleht"
            className="flex w-auto h-24 items-center gap-3 text-lg font-bold tracking-tight text-white no-underline"
            href="/login"
          >
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center rounded-xl"
            >
              <img src={logoSvgcal} alt="" className="size-10 object-contain" />
            </span>
            SmartQueue
          </a>

          <div className="auth-brand-copy hidden md:block">
            <h1 className="mb-5 text-4xl font-semibold leading-tight tracking-tight lg:text-5xl">
              Järjekorrad, mis liiguvad sujuvalt.
            </h1>
            <p className="max-w-lg text-base leading-7 text-blue-100">
              Hoia oma ettevõtte broneeringud ja kliendivoog ühes kohas.
            </p>
          </div>
        </aside>

        <main className="flex items-start justify-center px-5 py-10 sm:px-10 md:px-12 md:pt-28">
          <section
            aria-labelledby="auth-title"
            className="auth-card w-full max-w-md"
          >
            <nav
              aria-label="Konto toiming"
              className="mb-9 flex gap-6 border-b border-slate-200 pb-3"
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

            <div className="mb-7">
              <h2
                className="mb-2 text-3xl font-semibold tracking-tight text-ink"
                id="auth-title"
              >
                {isRegister ? "Loo ettevõtte konto" : "Tere tulemast tagasi!"}
              </h2>
              <p className="text-sm leading-6 text-muted">
                {isRegister
                  ? "Alusta SmartQueue kasutamist oma ettevõttes."
                  : "Logi sisse, et hallata oma ettevõtte broneeringuid."}
              </p>
            </div>

            <form className="grid gap-5" onSubmit={handleSubmit}>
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
                <p className="auth-notice auth-notice--error" role="alert">
                  {error}
                </p>
              )}

              {success && (
                <p className="auth-notice auth-notice--success" role="status">
                  {success}
                </p>
              )}

              <button
                className="auth-submit mt-1 w-full px-4"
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

            <p className="mt-7 text-center text-sm text-muted">
              {isRegister
                ? "Konto on juba olemas?"
                : "Uus SmartQueue kasutaja?"}{" "}
              <a
                className="font-semibold text-brand-700 underline-offset-4 hover:underline"
                href={isRegister ? "/login" : "/register"}
              >
                {isRegister ? "Logi sisse" : "Loo konto"}
              </a>
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}

export default AuthPage;
