import bannerPlaceholder from "../../../assets/business-site/images/banner-placeholder.png";
import galleryPlaceholder from "../../../assets/business-site/images/gallery-placeholder.png";
import profilePlaceholder from "../../../assets/business-site/images/profile-placeholder.png";
import { EmployeePortrait } from "../components/EmployeePortrait.jsx";

export function AboutPage({ business, employees, slug, t }) {
  const gallery =
    business.galleryImageUrls?.length > 0
      ? business.galleryImageUrls
      : [bannerPlaceholder, galleryPlaceholder, profilePlaceholder];
  const mapUrl = business.address
    ? `https://www.google.com/maps?q=${encodeURIComponent(business.address)}&output=embed`
    : "";

  return (
    <section className="business-section business-inner-page">
      <div className="business-about-intro">
        <div>
          <span className="business-eyebrow">{business.name}</span>
          <h1>{t.aboutUs}</h1>
          <p>{business.description || t.aboutDescription}</p>
        </div>
        <a className="business-button" href={`/business/${encodeURIComponent(slug)}/book`}>
          {t.bookNow}
        </a>
      </div>

      <div className="business-about-grid">
        <section className="business-contact-card">
          <span className="business-eyebrow">{t.contact}</span>
          <h2>{business.name}</h2>
          {business.address && (
            <p>
              <span aria-hidden="true">⌖</span>
              {business.address}
            </p>
          )}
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
          {!business.address && !business.contactPhone && !business.contactEmail && (
            <p>{t.noAddress}</p>
          )}
        </section>
        <section className="business-map-card">
          <h2>{t.location}</h2>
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
            <span className="business-eyebrow">{business.name}</span>
            <h2>{t.gallery}</h2>
          </div>
        </div>
        <div className="business-gallery-grid">
          {gallery.slice(0, 6).map((image, index) => (
            <img key={`${image}-${index}`} src={image} alt="" loading="lazy" />
          ))}
        </div>
      </section>

      {employees.length > 0 && (
        <section className="business-about-team">
          <div className="business-section-heading">
            <div>
              <span className="business-eyebrow">{t.about}</span>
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
