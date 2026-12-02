import { useState } from "react";

export function EmployeePortrait({ employee, decorative = false, className = "" }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (!employee.profileImageUrl || imageFailed) {
    const initials = employee.name.trim().split(/\s+/).slice(0, 2)
      .map((part) => Array.from(part)[0]).join("").toUpperCase();
    return (
      <span className={`business-portrait-initials ${className}`} aria-hidden="true">
        {initials}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={employee.profileImageUrl}
      alt={decorative ? "" : employee.name}
      title={decorative ? undefined : employee.name}
      loading="lazy"
      onError={() => setImageFailed(true)}
    />
  );
}
