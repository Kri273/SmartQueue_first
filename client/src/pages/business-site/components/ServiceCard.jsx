import { formatPrice } from "../utils/formatPrice.js";

export function ServiceCard({ currency, language, service, t, url }) {
  return (
    <article className="business-service-card">
      <div className="business-service-card-top">
        <span className="business-service-duration">
          {service.durationMinutes} {t.minutes}
        </span>
      </div>
      <h3>{service.name}</h3>
      <p>{service.description || t.serviceDescription}</p>
      <div className="business-service-card-bottom">
        <strong>{formatPrice(service.price, currency, language)}</strong>
        <a href={url}>{t.bookNow}</a>
      </div>
    </article>
  );
}
