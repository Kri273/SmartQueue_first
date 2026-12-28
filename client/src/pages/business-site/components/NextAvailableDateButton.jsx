import { parseISO } from "date-fns";
import { useEffect, useRef, useState } from "react";
import { publicRequest } from "../../../services/publicApi.js";

export function NextAvailableDateButton({ slug, employeeSelection, serviceId, date, onSelectDate, t }) {
  const [status, setStatus] = useState("idle");
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  async function findNextDate() {
    const controller = new AbortController();
    request.current = controller;
    setStatus("loading");
    const query = new URLSearchParams({ ...employeeSelection, serviceId, date });
    try {
      const result = await publicRequest(
        `/public/businesses/${encodeURIComponent(slug)}/availability/next?${query}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      if (result.date) {
        onSelectDate(parseISO(result.date));
      } else {
        setStatus("empty");
      }
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    }
  }

  return (
    <div className="business-next-date">
      <button
        className="business-button"
        type="button"
        onClick={findNextDate}
        disabled={status === "loading" || status === "empty"}
      >
        {status === "loading" ? t.loading : t.nextAvailableDate}
      </button>
      {status === "empty" && <p className="business-empty-state" role="status">{t.noNextAvailableDate}</p>}
      {status === "error" && <p className="business-form-error" role="alert">{t.loadFailed}</p>}
    </div>
  );
}
