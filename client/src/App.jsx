import { lazy, Suspense } from "react";
import AuthPage from "./pages/auth/authpage.jsx";

const CalendarDashboard = lazy(() => import("./pages/dashboard/CalendarDashboard.jsx"));
const PublicBusinessSite = lazy(
  () => import("./pages/business-site/PublicBusinessSite.jsx"),
);

function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-2xl font-semibold">Lehte ei leitud</h1>
      <a className="mt-4 inline-block text-brand-700 underline" href="/login">Logi sisse</a>
    </main>
  );
}

function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  const businessPageMatch = path.match(/^\/business\/([^/]+)(?:\/([^/]+))?$/);
  if (businessPageMatch) {
    let slug;
    try {
      slug = decodeURIComponent(businessPageMatch[1]);
    } catch {
      return <NotFound />;
    }
    const view = businessPageMatch[2] ?? "home";
    if (!["home", "services", "about", "book"].includes(view)) return <NotFound />;

    return (
      <Suspense fallback={<div className="p-6 text-sm text-muted">Loading business page…</div>}>
        <PublicBusinessSite slug={slug} view={view} />
      </Suspense>
    );
  }

  if (path === "/dashboard") {
    return (
      <Suspense fallback={<div className="p-6 text-sm text-muted">Opening dashboard…</div>}>
        <CalendarDashboard />
      </Suspense>
    );
  }

  if (path === "/register") {
    return <AuthPage mode="register" />;
  }

  if (path === "/" || path === "/login") return <AuthPage mode="login" />;

  return <NotFound />;
}

export default App;
