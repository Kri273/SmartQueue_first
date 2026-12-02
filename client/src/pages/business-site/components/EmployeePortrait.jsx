import { useState } from "react";
import profilePlaceholder from "../../../assets/business-site/images/profile-placeholder.png";

export function EmployeePortrait({ employee, decorative = false, className = "" }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <img
      className={className}
      src={
        employee.profileImageUrl && !imageFailed
          ? employee.profileImageUrl
          : profilePlaceholder
      }
      alt={decorative ? "" : employee.name}
      title={decorative ? undefined : employee.name}
      loading="lazy"
      onError={() => setImageFailed(true)}
    />
  );
}
