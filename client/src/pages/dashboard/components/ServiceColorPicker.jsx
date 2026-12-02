import { serviceColors } from "../../../utils/bookingEvents.js";

export function ServiceColorPicker({ value, onChange, disabled, label, t }) {
  return (
    <fieldset className="service-color-picker" disabled={disabled}>
      <legend>{label}</legend>
      <div className="service-color-options">
        {serviceColors.map((color, index) => (
          <label className="service-color-choice" key={color}>
            <input
              type="radio"
              name="service-color"
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
            />
            <span style={{ "--service-color": color }} />
            <span className="sr-only">
              {t.colorOption} {index + 1}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
