import brandLogo from "../../../assets/SQcal.svg";

function validColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(value ?? "") ? value : fallback;
}

export function PublicSiteLayout({
  business,
  children,
  language,
  setLanguage,
  slug,
  view,
  t,
}) {
  const primaryColor = validColor(business.primaryColor, "#172e54");
  const accentColor = validColor(business.accentColor, "#2663eb");
  const pageUrl = (page) =>
    page === "home" ? `/business/${encodeURIComponent(slug)}` : `/business/${encodeURIComponent(slug)}/${page}`;

  return (
    <div
      className="business-site"
      style={{
        "--business-primary": primaryColor,
        "--business-accent": accentColor,
      }}
    >
      <header className="business-site-header">
        <a className="business-site-brand" href={pageUrl("home")}>
          <img
            src={business.logoImageUrl || brandLogo}
            alt=""
            className="business-site-logo"
          />
          <span>{business.name}</span>
        </a>
        <nav className="business-site-navigation" aria-label={t.mainNavigation}>
          <a className={view === "home" ? "is-current" : ""} href={pageUrl("home")}>
            {t.home}
          </a>
          <a
            className={view === "services" ? "is-current" : ""}
            href={pageUrl("services")}
          >
            {t.services}
          </a>
          <a className={view === "about" ? "is-current" : ""} href={pageUrl("about")}>
            {t.about}
          </a>
        </nav>
        <div className="business-site-header-actions">
          <button
            type="button"
            className="business-language-button"
            aria-label={`${t.language}: ${language === "et" ? "English" : "Eesti"}`}
            onClick={() => setLanguage((current) => (current === "et" ? "en" : "et"))}
          >
            {language === "et" ? "EN" : "ET"}
          </button>
          <a className="business-button business-button-small" href={pageUrl("book")}>
            {t.book}
          </a>
        </div>
      </header>
      <main>{children}</main>
      <footer className="business-site-footer">
        <a className="business-footer-brand" href={pageUrl("home")}>
          <img src={brandLogo} alt="" />
          <span>SmartQueue</span>
        </a>
        <span>{t.footer}</span>
      </footer>
    </div>
  );
}
