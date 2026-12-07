import brandLogo from "../../../assets/SQcal.svg?no-inline";
import { getBusinessBrandStyles } from "../../../utils/businessBrand.js";

export function PublicSiteLayout({
  business,
  children,
  language,
  setLanguage,
  slug,
  view,
  t,
}) {
  const pageUrl = (page) =>
    page === "home" ? `/business/${encodeURIComponent(slug)}` : `/business/${encodeURIComponent(slug)}/${page}`;

  return (
    <div className="business-site" style={getBusinessBrandStyles(business)}>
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
          <a className={view === "home" ? "is-current" : ""} aria-current={view === "home" ? "page" : undefined} href={pageUrl("home")}>
            {t.home}
          </a>
          <a
            className={view === "services" ? "is-current" : ""}
            aria-current={view === "services" ? "page" : undefined}
            href={pageUrl("services")}
          >
            {t.services}
          </a>
          <a className={view === "about" ? "is-current" : ""} aria-current={view === "about" ? "page" : undefined} href={pageUrl("about")}>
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
          <a className="business-button business-button-small" aria-current={view === "book" ? "page" : undefined} href={pageUrl("book")}>
            {t.book}
          </a>
        </div>
      </header>
      <main className={view === "book" ? undefined : "business-page-enter"}>
        {children}
      </main>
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
