import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

const slideDuration = 240;
const slideEasing = "cubic-bezier(0.25, 0.8, 0.3, 1)";

export function useDashboardSidebar() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarSliding, setSidebarSliding] = useState(false);
  const sidebarRef = useRef(null);
  const mainRef = useRef(null);
  const activeSlide = useRef(null);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finishSlide = () => activeSlide.current?.finish();
    window.addEventListener("resize", finishSlide);
    motionPreference.addEventListener("change", finishSlide);
    return () => {
      window.removeEventListener("resize", finishSlide);
      motionPreference.removeEventListener("change", finishSlide);
      activeSlide.current?.cancel();
    };
  }, []);

  function toggleSidebar() {
    const nextOpen = !sidebarOpen;
    const sidebar = sidebarRef.current;
    const main = mainRef.current;
    const width = sidebar.offsetWidth;
    const from = sidebar.getBoundingClientRect().right - sidebar.parentElement.getBoundingClientRect().left;
    const to = nextOpen ? width : 0;
    activeSlide.current?.cancel();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || Math.abs(to - from) < 1) {
      setSidebarOpen(nextOpen);
      setSidebarSliding(false);
      return;
    }

    // Keep the calendar at one width during the slide so its grid is only laid out at an endpoint.
    flushSync(() => {
      setSidebarOpen(nextOpen);
      setSidebarSliding(true);
    });
    const options = {
      duration: slideDuration * Math.min(1, Math.abs(to - from) / width),
      easing: slideEasing,
      fill: "both",
    };
    const sidebarAnimation = sidebar.animate({ translate: [`${from - width}px`, `${to - width}px`] }, options);
    const mainAnimation = main.animate({ translate: [`${from}px`, `${to}px`] }, options);

    const slide = {
      cancel() {
        sidebarAnimation.cancel();
        mainAnimation.cancel();
        activeSlide.current = null;
      },
      finish() {
        if (activeSlide.current !== slide) return;
        flushSync(() => setSidebarSliding(false));
        slide.cancel();
      },
    };
    activeSlide.current = slide;
    mainAnimation.onfinish = slide.finish;
  }

  return { sidebarOpen, sidebarSliding, sidebarRef, mainRef, toggleSidebar };
}
