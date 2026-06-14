"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { toJalali, toGregorian, formatJalali, jalaliMonths, jalaliDaysInMonth } from "@/lib/jalali";

interface JalaliCalendarProps {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
}

const WEEKDAYS_FA = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const WEEKDAYS_EN = ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"];

export function JalaliCalendar({ value, onChange, placeholder = "انتخاب تاریخ" }: JalaliCalendarProps) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(1403);
  const [month, setMonth] = useState(1);
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        const j = toJalali(d);
        setYear(j.jy);
        setMonth(j.jm);
      }
    } else {
      const now = toJalali(new Date());
      setYear(now.jy);
      setMonth(now.jm);
    }
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handler);
      return () => document.removeEventListener("mousedown", handler);
    }
  }, [open]);

  const months = useMemo(() => jalaliMonths(), []);
  const daysInMonth = useMemo(() => jalaliDaysInMonth(year, month), [year, month]);
  const firstWeekday = useMemo(() => {
    const g = toGregorian(year, month, 1);
    return new Date(g.getFullYear(), g.getMonth(), 1).getDay();
  }, [year, month]);

  const days = useMemo(() => {
    const result: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      result.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      result.push(i);
    }
    return result;
  }, [daysInMonth, firstWeekday]);

  const displayDate = useMemo(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) return formatJalali(d);
    }
    return "";
  }, [value]);

  const prevMonth = useCallback(() => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  }, [month]);

  const nextMonth = useCallback(() => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  }, [month]);

  const selectDay = useCallback(
    (day: number) => {
      const g = toGregorian(year, month, day);
      onChange(g.toISOString().split("T")[0]);
      setOpen(false);
    },
    [year, month, onChange]
  );

  const today = useMemo(() => toJalali(new Date()), []);

  return (
    <div className="relative" ref={popupRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-sm hover:bg-accent transition-colors"
      >
        <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className={value ? "text-foreground" : "text-muted-foreground"}>
          {displayDate || placeholder}
        </span>
      </button>

      {open && (
        <div className="absolute top-full mt-1 left-0 z-50 w-72 rounded-xl border border-border bg-card shadow-xl p-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={prevMonth}
              className="p-1 rounded-md hover:bg-accent text-muted-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold">
              {months[month - 1].label} {year}
            </span>
            <button
              onClick={nextMonth}
              className="p-1 rounded-md hover:bg-accent text-muted-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAYS_FA.map((wd, i) => (
              <div key={i} className="text-[10px] text-muted-foreground text-center font-medium py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {days.map((d, i) => {
              if (d === null) {
                return <div key={`e-${i}`} />;
              }
              const isToday = d === today.jd && month === today.jm && year === today.jy;
              const isSelected = (() => {
                if (!value) return false;
                const dv = new Date(value);
                if (isNaN(dv.getTime())) return false;
                const jv = toJalali(dv);
                return d === jv.jd && month === jv.jm && year === jv.jy;
              })();
              return (
                <button
                  key={d}
                  onClick={() => selectDay(d)}
                  className={`h-8 w-full rounded-lg text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : isToday
                        ? "bg-primary/10 text-primary"
                        : "hover:bg-accent text-foreground"
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
