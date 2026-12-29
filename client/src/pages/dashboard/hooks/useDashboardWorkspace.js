import { addDays, startOfDay, startOfWeek } from "date-fns";
import { useCallback, useEffect, useMemo, useState } from "react";
import { translateError } from "../../../i18n/translations.js";
import { dashboardRequest } from "../../../services/authApi.js";

export function useDashboardWorkspace(selectedDate, language) {
  const [workspace, setWorkspace] = useState(null);
  const [loadedWeek, setLoadedWeek] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const rangeStart = useMemo(
    () => startOfWeek(selectedDate, { weekStartsOn: 1 }),
    [selectedDate],
  );
  const rangeEnd = useMemo(() => addDays(rangeStart, 7), [rangeStart]);

  const refreshWorkspace = useCallback(() => {
    setReloadVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setLoadError("");
      const now = new Date();
      const query = new URLSearchParams({
        from: rangeStart.toISOString(),
        to: rangeEnd.toISOString(),
        todayFrom: startOfDay(now).toISOString(),
        todayTo: startOfDay(addDays(now, 1)).toISOString(),
      });

      try {
        const result = await dashboardRequest(`/dashboard?${query}`, { signal });
        if (!signal.aborted) {
          setWorkspace(result);
          setLoadedWeek(rangeStart.getTime());
        }
      } catch (error) {
        if (!signal.aborted && error.name !== "AbortError") {
          setLoadError(translateError(error, language));
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [language, rangeEnd, rangeStart, reloadVersion]);

  useEffect(() => {
    const timer = window.setInterval(refreshWorkspace, 60_000);
    return () => window.clearInterval(timer);
  }, [refreshWorkspace]);

  function updateWorkspaceUser(user) {
    setWorkspace((current) => (current ? { ...current, user } : current));
  }

  function updateWorkspaceWorkingHours(employeeId, workingHours) {
    setWorkspace((current) => current && ({
      ...current,
      employees: current.employees.map((employee) =>
        employee.id === employeeId ? { ...employee, workingHours } : employee,
      ),
    }));
  }

  return {
    workspace,
    loading,
    loadError,
    isChangingWeek: loadedWeek !== rangeStart.getTime(),
    rangeStart,
    rangeEnd,
    reloadVersion,
    refreshWorkspace,
    updateWorkspaceUser,
    updateWorkspaceWorkingHours,
  };
}
