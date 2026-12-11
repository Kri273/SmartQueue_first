import { useState } from "react";
import { dashboardRequest } from "../../../services/authApi.js";
import { getBusinessBrandStyles } from "../../../utils/businessBrand.js";
import { setHoverOrigin } from "../../../utils/radialReveal.js";
import { DashboardIcon } from "./DashboardIcon.jsx";
import "../../../styles/public-page-settings.css";

const copy = {
  et: {
    title: "Kliendi broneerimisleht",
    description: "Muuda ettevõtte avaliku lehe tutvustust, pilte ja värve.",
    preview: "Ava lehe eelvaade",
    opensInNewTab: "avaneb uuel vahelehel",
    appearance: "Välimus",
    details: "Ettevõtte info",
    heroWelcome: "Päise tervitustekst",
    heroTitle: "Päise pealkiri",
    brandLogo: "Logo pildi URL",
    cover: "Päisepildi URL",
    gallery: "Galerii piltide URL-id",
    imageHelp: "Kasuta HTTPS-pildi aadressi. Galerii iga pilt eraldi real.",
    primary: "Põhivärv",
    accent: "Rõhuvärv",
    descriptionLabel: "Lühitutvustus",
    address: "Aadress",
    phone: "Telefon",
    email: "Kontakt e-post",
    save: "Salvesta leht",
    saved: "Kliendilehe seaded salvestatud.",
    failed: "Kliendilehe seadeid ei saanud salvestada. Kontrolli välju ja proovi uuesti.",
    restricted: "Kliendilehte saavad muuta ainult omanikud ja administraatorid.",
  },
  en: {
    title: "Customer booking page",
    description: "Customize your public page description, images, and colors.",
    preview: "Open page preview",
    opensInNewTab: "opens in a new tab",
    appearance: "Appearance",
    details: "Business details",
    heroWelcome: "Hero welcome text",
    heroTitle: "Hero headline",
    brandLogo: "Logo image URL",
    cover: "Cover image URL",
    gallery: "Gallery image URLs",
    imageHelp: "Use HTTPS image URLs. Enter one gallery image per line.",
    primary: "Primary color",
    accent: "Accent color",
    descriptionLabel: "Short description",
    address: "Address",
    phone: "Phone",
    email: "Contact email",
    save: "Save page",
    saved: "Customer page settings saved.",
    failed: "Could not save your customer page. Check the fields and try again.",
    restricted: "Only owners and administrators can edit the customer page.",
  },
};

function getSettings(business) {
  return {
    description: business.description || "",
    heroWelcome: business.heroWelcome || "",
    heroTitle: business.heroTitle || "",
    address: business.address || "",
    contactPhone: business.contactPhone || "",
    contactEmail: business.contactEmail || "",
    logoImageUrl: business.logoImageUrl || "",
    coverImageUrl: business.coverImageUrl || "",
    galleryImageUrls: (business.galleryImageUrls || []).join("\n"),
    primaryColor: business.primaryColor || "#172e54",
    accentColor: business.accentColor || "#2663eb",
  };
}

export function PublicPageSettings({ business, canManage, language }) {
  const [values, setValues] = useState(() => getSettings(business));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const t = copy[language];
  const publicUrl = `/business/${encodeURIComponent(business.slug)}`;

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function saveSettings(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const galleryImageUrls = values.galleryImageUrls
        .split(/\r?\n/)
        .map((url) => url.trim())
        .filter(Boolean);
      const imageUrls = [values.logoImageUrl, values.coverImageUrl, ...galleryImageUrls];
      if (
        galleryImageUrls.length > 6 ||
        imageUrls.some((value) => {
          if (!value) return false;
          try {
            return new URL(value).protocol !== "https:";
          } catch {
            return true;
          }
        })
      ) {
        setError(t.failed);
        return;
      }

      const result = await dashboardRequest("/dashboard/public-page", {
        method: "PUT",
        body: {
          ...values,
          galleryImageUrls,
          businessId: business.id,
        },
      });
      setValues(getSettings(result.business));
      setMessage(t.saved);
    } catch {
      setError(t.failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="public-page-settings">
      <header className="public-page-settings-heading">
        <a
          className="dashboard-action-button public-page-preview-link radial-reveal"
          href={publicUrl}
          target="_blank"
          rel="noopener noreferrer"
          onPointerEnter={setHoverOrigin}
        >
          {t.preview}
          <DashboardIcon name="externalLink" />
          <span className="sr-only"> ({t.opensInNewTab})</span>
        </a>
      </header>

      {!canManage && (
        <p className="dashboard-alert is-error" role="alert">{t.restricted}</p>
      )}
      {message && <p className="dashboard-alert is-success" role="status">{message}</p>}
      {error && <p className="dashboard-alert is-error" role="alert">{error}</p>}

      <form className="public-page-settings-grid" onSubmit={saveSettings}>
        <section className="dashboard-panel public-page-settings-panel">
          <h2 className="dashboard-section-title">{t.appearance}</h2>
          <div className="public-page-preview" style={getBusinessBrandStyles(values)}>
            {values.coverImageUrl && <img src={values.coverImageUrl} alt="" />}
            <strong>{values.heroTitle || business.name}</strong>
          </div>
          <label>
            <span>{t.brandLogo}</span>
            <input
              name="logoImageUrl"
              type="url"
              inputMode="url"
              placeholder="https://example.com/logo.png"
              value={values.logoImageUrl}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.cover}</span>
            <input
              name="coverImageUrl"
              type="url"
              inputMode="url"
              placeholder="https://example.com/cover.jpg"
              value={values.coverImageUrl}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.gallery}</span>
            <textarea
              name="galleryImageUrls"
              rows="4"
              placeholder={"https://example.com/photo-1.jpg\nhttps://example.com/photo-2.jpg"}
              value={values.galleryImageUrls}
              onChange={updateField}
              disabled={!canManage || saving}
            />
            <small>{t.imageHelp}</small>
          </label>
          <div className="public-page-color-fields">
            <label>
              <span>{t.primary}</span>
              <input
                name="primaryColor"
                type="color"
                value={values.primaryColor}
                onChange={updateField}
                disabled={!canManage || saving}
              />
            </label>
            <label>
              <span>{t.accent}</span>
              <input
                name="accentColor"
                type="color"
                value={values.accentColor}
                onChange={updateField}
                disabled={!canManage || saving}
              />
            </label>
          </div>
        </section>

        <section className="dashboard-panel public-page-settings-panel">
          <h2 className="dashboard-section-title">{t.details}</h2>
          <label>
            <span>{t.heroWelcome}</span>
            <input
              name="heroWelcome"
              maxLength={100}
              value={values.heroWelcome}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.heroTitle}</span>
            <input
              name="heroTitle"
              maxLength={180}
              value={values.heroTitle}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.descriptionLabel}</span>
            <textarea
              name="description"
              rows="5"
              maxLength="1000"
              value={values.description}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.address}</span>
            <input
              name="address"
              maxLength="255"
              value={values.address}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.phone}</span>
            <input
              name="contactPhone"
              maxLength="40"
              value={values.contactPhone}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <label>
            <span>{t.email}</span>
            <input
              name="contactEmail"
              type="email"
              maxLength="320"
              value={values.contactEmail}
              onChange={updateField}
              disabled={!canManage || saving}
            />
          </label>
          <button className="primary-button" disabled={!canManage || saving} type="submit">
            {saving ? "…" : t.save}
          </button>
        </section>
      </form>
    </div>
  );
}
