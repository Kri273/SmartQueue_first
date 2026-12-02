export function formatPrice(price, currency, language) {
  return new Intl.NumberFormat(language === "et" ? "et-EE" : "en-GB", {
    style: "currency",
    currency: currency || "EUR",
  }).format(Number(price));
}
