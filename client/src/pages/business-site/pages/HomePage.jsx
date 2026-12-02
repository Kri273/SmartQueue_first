import bannerPlaceholder from "../../../assets/business-site/images/banner-placeholder.png";
import { EmployeePortrait } from "../components/EmployeePortrait.jsx";
import { ServiceCard } from "../components/ServiceCard.jsx";

export function HomePage({ business, employees, language, services, slug, t }) {
  const bookingUrl = `/business/${encodeURIComponent(slug)}/book`;
  const coverImage = business.coverImageUrl || bannerPlaceholder;

  return (
    <>
      <section className="business-hero">
        <img className="business-hero-image" src={coverImage} alt="" />
        <div className="business-hero-content">
          <span className="business-eyebrow">{business.heroWelcome || t.welcome}</span>
          <h1>{business.heroTitle || t.heroTitle}</h1>
          <p>{business.description || t.heroDescription}</p>
          <div className="business-hero-actions">
            <a className="business-button" href={bookingUrl}>
              {t.bookNow}
            </a>
            <a className="business-button business-button-quiet" href={`/business/${encodeURIComponent(slug)}/services`}>
              {t.discoverServices}
            </a>
          </div>
        </div>
      </section>

      <section className="business-section business-featured-section">
        <div className="business-section-heading">
          <div>
            <span className="business-eyebrow">{business.name}</span>
            <h2>{t.featuredServices}</h2>
          </div>
          <a className="business-text-link" href={`/business/${encodeURIComponent(slug)}/services`}>
            {t.allServices} <span aria-hidden="true">→</span>
          </a>
        </div>
        {services.length ? (
          <div className="business-service-grid">
            {services.slice(0, 3).map((service) => (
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

      {employees.length > 0 && (
        <section className="business-team-strip">
          <div className="business-section business-team-content">
            <div>
              <span className="business-eyebrow">{t.about}</span>
              <h2>{t.ourTeam}</h2>
            </div>
            <div className="business-team-avatars" aria-label={t.ourTeam}>
              {employees.slice(0, 5).map((employee) => (
                <EmployeePortrait
                  key={employee.id}
                  employee={employee}
                  decorative
                />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
