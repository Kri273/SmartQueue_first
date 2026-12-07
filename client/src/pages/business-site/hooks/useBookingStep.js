import { useEffect, useRef, useState } from "react";

export function useBookingStep(initialStep) {
  const [session] = useState(() => Math.random().toString(36).slice(2));
  const [step, setStep] = useState(initialStep);
  const goingBack = useRef(false);

  useEffect(() => {
    const history = window.history;
    // Keep only wizard progress in history. Contact details stay in the form.
    history.replaceState({
      ...history.state,
      smartQueueBooking: { session, step: initialStep, depth: 0 },
    }, "");

    function restoreStep(event) {
      const entry = event.state?.smartQueueBooking;
      goingBack.current = false;
      setStep(entry?.session === session ? entry.step : initialStep);
    }

    window.addEventListener("popstate", restoreStep);
    return () => window.removeEventListener("popstate", restoreStep);
  }, [initialStep, session]);

  function advanceTo(nextStep) {
    if (goingBack.current) return;
    const history = window.history;
    const entry = history.state?.smartQueueBooking;
    const depth = entry?.session === session ? entry.depth : 0;
    history.pushState({
      ...history.state,
      smartQueueBooking: { session, step: nextStep, depth: depth + 1, previousStep: step },
    }, "");
    setStep(nextStep);
  }

  function goBackTo(previousStep) {
    if (goingBack.current) return;
    const history = window.history;
    const entry = history.state?.smartQueueBooking;
    if (entry?.session === session && entry.step <= previousStep) return;
    if (entry?.session === session && entry.previousStep === previousStep) {
      goingBack.current = true;
      history.back();
    } else if (entry?.session === session && entry.depth > 0) {
      advanceTo(previousStep);
    } else {
      history.replaceState({ ...history.state, smartQueueBooking: { session, step: previousStep, depth: 0 } }, "");
      setStep(previousStep);
    }
  }

  return { step, advanceTo, goBackTo };
}
