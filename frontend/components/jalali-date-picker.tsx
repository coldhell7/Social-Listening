"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toJalali, toGregorian, jalaliMonths, jalaliDaysInMonth, genJalaliYears } from "@/lib/jalali";

interface JalaliDatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
}

export function JalaliDatePicker({ value, onChange }: JalaliDatePickerProps) {
  const [year, setYear] = useState(1400);
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!initialized) {
      if (value) {
        const d = new Date(value);
        if (!isNaN(d.getTime())) {
          const j = toJalali(d);
          setYear(j.jy);
          setMonth(j.jm);
          setDay(j.jd);
        } else {
          const now = toJalali(new Date());
          setYear(now.jy);
          setMonth(now.jm);
          setDay(now.jd);
        }
      } else {
        const now = toJalali(new Date());
        setYear(now.jy);
        setMonth(now.jm);
        setDay(now.jd);
      }
      setInitialized(true);
    }
  }, [value, initialized]);

  const years = useMemo(() => genJalaliYears(5), []);
  const months = useMemo(() => jalaliMonths(), []);
  const daysInMonth = useMemo(() => jalaliDaysInMonth(year, month), [year, month]);
  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);

  const handleChange = useCallback(
    (field: "year" | "month" | "day", val: number) => {
      let y = year;
      let m = month;
      let d = day;
      if (field === "year") y = val;
      if (field === "month") m = val;
      if (field === "day") d = val;
      const maxDay = jalaliDaysInMonth(y, m);
      const clampedDay = Math.min(d, maxDay);
      if (field === "year") setYear(val);
      if (field === "month") setMonth(val);
      if (field === "day") setDay(val);
      if (clampedDay !== d) setDay(clampedDay);
      const g = toGregorian(y, m, clampedDay);
      onChange(g.toISOString().split("T")[0]);
    },
    [year, month, day, onChange]
  );

  return (
    <div className="flex gap-1" dir="ltr">
      <select
        value={day}
        onChange={(e) => handleChange("day", Number(e.target.value))}
        className="h-9 w-16 rounded-lg border border-input bg-background px-2 py-1 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
      >
        {days.map((d) => (
          <option key={d} value={d}>{String(d).padStart(2, "0")}</option>
        ))}
      </select>
      <select
        value={month}
        onChange={(e) => handleChange("month", Number(e.target.value))}
        className="h-9 w-24 rounded-lg border border-input bg-background px-2 py-1 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
      >
        {months.map((m) => (
          <option key={m.value} value={m.value}>{m.label}</option>
        ))}
      </select>
      <select
        value={year}
        onChange={(e) => handleChange("year", Number(e.target.value))}
        className="h-9 w-20 rounded-lg border border-input bg-background px-2 py-1 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
      >
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </div>
  );
}
