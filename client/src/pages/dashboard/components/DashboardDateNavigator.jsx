import { useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";

export function DashboardDateNavigator({ selectedDate, onSelectDate, language, locale, label }) {
  const [browsedMonth, setBrowsedMonth] = useState(null);
  const month = browsedMonth?.fromDate === selectedDate
    ? browsedMonth.month
    : selectedDate;

  function selectDate(date) {
    if (!date) return;
    setBrowsedMonth(null);
    onSelectDate(date);
  }

  return (
    <aside className="dashboard-compact-datepicker" aria-label={label}>
      <DayPicker
        mode="single"
        month={month}
        onMonthChange={(nextMonth) => setBrowsedMonth({ fromDate: selectedDate, month: nextMonth })}
        selected={selectedDate}
        onSelect={selectDate}
        weekStartsOn={language === "et" ? 1 : 0}
        locale={locale}
        navLayout="around"
        fixedWeeks
        showOutsideDays
      />
    </aside>
  );
}
