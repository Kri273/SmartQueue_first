function validColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(value ?? "") ? value : fallback;
}

function hasContrastWithWhite(color) {
  const [red, green, blue] = color.slice(1).match(/.{2}/g).map((part) => {
    const channel = Number.parseInt(part, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return 1.05 / (luminance + 0.05) >= 4.5;
}

export function getBusinessBrandStyles({ primaryColor, accentColor }) {
  const primary = validColor(primaryColor, "#172e54");
  const accent = validColor(accentColor, "#2663eb");
  const primaryOnWhite = hasContrastWithWhite(primary);
  const accentOnWhite = hasContrastWithWhite(accent);

  return {
    "--business-primary": primary,
    "--business-accent": accent,
    "--business-primary-text": primaryOnWhite ? primary : "#172e54",
    "--business-accent-text": accentOnWhite ? accent : "#1d4ed8",
    "--business-on-primary": primaryOnWhite ? "#fff" : "#000",
    "--business-on-accent": accentOnWhite ? "#fff" : "#000",
  };
}
