import { useEffect, useState } from "react";
import { usePreferredLanguage } from "../../i18n/usePreferredLanguage.js";
import { publicRequest } from "../../services/publicApi.js";
import { AboutPage } from "./pages/AboutPage.jsx";
import { BookingPage } from "./pages/BookingPage.jsx";
import { HomePage } from "./pages/HomePage.jsx";
import { ServicesPage } from "./pages/ServicesPage.jsx";
import { PublicSiteLayout } from "./components/PublicSiteLayout.jsx";
import { businessSiteTranslations } from "./businessSiteTranslations.js";
import "../../styles/business-site.css";

function PublicBusinessSite({ slug, view }) {
  const [language, setLanguage] = usePreferredLanguage("smartQueuePublicLanguage");
  const [businessPage, setBusinessPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const t = businessSiteTranslations[language];

  useEffect(() => {
    const controller = new AbortController();
    publicRequest(`/public/businesses/${encodeURIComponent(slug)}`, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setBusinessPage(result);
      })
      .catch((error) => {
        if (!controller.signal.aborted && error.name !== "AbortError") {
          setNotFound(error.status === 404);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [slug]);

  const businessName = businessPage?.business?.name;
  useEffect(() => {
    document.title = businessName ? `${t[view]} · ${businessName}` : "SmartQueue";
  }, [businessName, t, view]);

  if (loading) {
    return <div className="business-site-state" role="status">{t.loading}</div>;
  }
  if (!businessPage || notFound) {
    return (
      <div className="business-site-state" role="alert">
        <p>{notFound ? t.pageNotFound : t.loadFailed}</p>
        {!notFound && (
          <button type="button" onClick={() => window.location.reload()}>{t.retry}</button>
        )}
      </div>
    );
  }

  const { business, employees, services } = businessPage;
  const pageContent = {
    home: (
      <HomePage
        business={business}
        employees={employees}
        language={language}
        services={services}
        slug={slug}
        t={t}
      />
    ),
    services: (
      <ServicesPage
        business={business}
        language={language}
        services={services}
        slug={slug}
        t={t}
      />
    ),
    about: (
      <AboutPage
        business={business}
        employees={employees}
        slug={slug}
        t={t}
      />
    ),
    book: (
      <BookingPage
        business={business}
        employees={employees}
        language={language}
        services={services}
        slug={slug}
        t={t}
      />
    ),
  }[view];

  if (!pageContent) {
    return <div className="business-site-state" role="alert">{t.pageNotFound}</div>;
  }

  return (
    <PublicSiteLayout
      business={business}
      language={language}
      setLanguage={setLanguage}
      slug={slug}
      view={view}
      t={t}
    >
      {pageContent}
    </PublicSiteLayout>
  );
}

export default PublicBusinessSite;
