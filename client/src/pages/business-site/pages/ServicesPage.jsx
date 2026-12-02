import { ServiceCard } from "../components/ServiceCard.jsx";

export function ServicesPage({ business, language, services, slug, t }) {
  const bookingUrl = `/business/${encodeURIComponent(slug)}/book`;

  return (
    <section className="business-section business-inner-page">
      <div className="business-section-heading">
        <div>
          <span className="business-eyebrow">{business.name}</span>
          <h1>{t.ourServices}</h1>
          <p>{t.servicesDescription}</p>
        </div>
      </div>
      {services.length ? (
        <div className="business-service-grid">
          {services.map((service) => (
            <ServiceCard
              key={service.id}
              currency={business.currency}
              language={language}
              service={service}
              t={t}
              url={`${bookingUrl}?service=${encodeURIComponent(service.id)}`}
            />
          ))}
        </div>
      ) : (
        <p className="business-empty-state">{t.noServices}</p>
      )}
    </section>
  );
}
