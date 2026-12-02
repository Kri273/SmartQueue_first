import { lazy, Suspense } from "react";
import AuthPage from "./pages/auth/authpage.jsx";

const CalendarDashboard = lazy(() => import("./pages/dashboard/CalendarDashboard.jsx"));
const PublicBusinessSite = lazy(
  () => import("./pages/business-site/PublicBusinessSite.jsx"),
);

function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  const businessPageMatch = path.match(/^\/business\/([^/]+)(?:\/([^/]+))?$/);
  if (businessPageMatch) {
    return (
      <Suspense fallback={<div className="p-6 text-sm text-muted">Loading business page…</div>}>
        <PublicBusinessSite
          slug={decodeURIComponent(businessPageMatch[1])}
          view={businessPageMatch[2] ?? "home"}
        />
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

  return <AuthPage mode="login" />;
}

export default App;