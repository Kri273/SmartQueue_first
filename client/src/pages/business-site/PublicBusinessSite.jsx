import { useEffect, useState } from "react";
import { publicRequest } from "../../services/publicApi.js";
import { AboutPage } from "./pages/AboutPage.jsx";
import { BookingPage } from "./pages/BookingPage.jsx";
import { HomePage } from "./pages/HomePage.jsx";
import { ServicesPage } from "./pages/ServicesPage.jsx";
import { PublicSiteLayout } from "./components/PublicSiteLayout.jsx";
import { businessSiteTranslations } from "./businessSiteTranslations.js";
import "../../styles/business-site.css";

function PublicBusinessSite({ slug, view }) {
  const [language, setLanguage] = useState("et");
  const [businessPage, setBusinessPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const t = businessSiteTranslations[language];

  useEffect(() => {
    const controller = new AbortController();
    publicRequest(`/public/businesses/${encodeURIComponent(slug)}`, {
      signal: controller.signal,
    })
      .then(setBusinessPage)
      .catch((error) => {
        if (error.name !== "AbortError") {
          setNotFound(error.message.includes("not found"));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [slug]);

  if (loading) {
    return <div className="business-site-state" role="status">{t.loading}</div>;
  }
  if (!businessPage || notFound) {
    return (
      <div className="business-site-state" role="alert">
        <p>{notFound ? t.pageNotFound : t.loadFailed}</p>
        <button type="button" onClick={() => window.location.reload()}>{t.retry}</button>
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
