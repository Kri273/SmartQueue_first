import { EmployeePortrait } from "../components/EmployeePortrait.jsx";

export function AboutPage({ business, employees, slug, t }) {
  const gallery = business.galleryImageUrls ?? [];
  const mapUrl = business.address
    ? `https://www.google.com/maps?q=${encodeURIComponent(business.address)}&output=embed`
    : "";

  return (
    <section className="business-section business-inner-page">
      <div className="business-about-intro">
        <div>
          <h1>{t.aboutUs}</h1>
          <p>{business.description || t.aboutDescription}</p>
        </div>
        <a className="business-button" href={`/business/${encodeURIComponent(slug)}/book`}>
          {t.bookNow}
        </a>
      </div>

      <div className="business-about-grid">
        <section className="business-contact-card" id="business-contact">
          <div className="business-section-heading">
            <h2>{t.contact}</h2>
          </div>
          {business.contactPhone && (
            <p>
              <span aria-hidden="true">☎</span>
              <a href={`tel:${business.contactPhone}`}>{business.contactPhone}</a>
            </p>
          )}
          {business.contactEmail && (
            <p>
              <span aria-hidden="true">@</span>
              <a href={`mailto:${business.contactEmail}`}>{business.contactEmail}</a>
            </p>
          )}
          {!business.contactPhone && !business.contactEmail && (
            <p>{t.noContact}</p>
          )}
        </section>
        <section className="business-map-card">
          <h2>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            <span>{business.address || t.location}</span>
          </h2>
          {mapUrl ? (
            <iframe
              title={`${business.name} — ${t.location}`}
              src={mapUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          ) : (
            <div className="business-map-placeholder">{t.noAddress}</div>
          )}
        </section>
      </div>

      <section className="business-gallery-section">
        <div className="business-section-heading">
          <div>
            <h2>{t.gallery}</h2>
          </div>
        </div>
        {gallery.length ? (
          <div className="business-gallery-grid">
            {gallery.slice(0, 6).map((image, index) => (
              <img key={`${image}-${index}`} src={image} alt="" loading="lazy" />
            ))}
          </div>
        ) : (
          <p className="business-empty-state">{t.noGalleryImages}</p>
        )}
      </section>

      {employees.length > 0 && (
        <section className="business-about-team">
          <div className="business-section-heading">
            <div>
              <h2>{t.ourTeam}</h2>
            </div>
          </div>
          <div className="business-team-grid">
            {employees.map((employee) => (
              <article className="business-person-card" key={employee.id}>
                <EmployeePortrait employee={employee} />
                <h3>{employee.name}</h3>
                {employee.description && <p>{employee.description}</p>}
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
