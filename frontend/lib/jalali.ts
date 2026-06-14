import jalaali from "jalaali-js";

export function toJalali(date: Date): { jy: number; jm: number; jd: number } {
  return jalaali.toJalaali(date);
}

export function toGregorian(jy: number, jm: number, jd: number): Date {
  const g = jalaali.toGregorian(jy, jm, jd);
  return new Date(g.gy, g.gm - 1, g.gd);
}

export function formatJalali(date: Date): string {
  const j = toJalali(date);
  return `${j.jy}/${String(j.jm).padStart(2, "0")}/${String(j.jd).padStart(2, "0")}`;
}

export function formatPersianWeekday(date: Date): string {
  const days = ["یک‌شنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه"];
  return days[date.getDay()];
}

export function jalaliMonths(): { value: number; label: string }[] {
  return [
    { value: 1, label: "فروردین" },
    { value: 2, label: "اردیبهشت" },
    { value: 3, label: "خرداد" },
    { value: 4, label: "تیر" },
    { value: 5, label: "مرداد" },
    { value: 6, label: "شهریور" },
    { value: 7, label: "مهر" },
    { value: 8, label: "آبان" },
    { value: 9, label: "آذر" },
    { value: 10, label: "دی" },
    { value: 11, label: "بهمن" },
    { value: 12, label: "اسفند" },
  ];
}

export function jalaliDaysInMonth(jy: number, jm: number): number {
  return jalaali.jalaaliMonthLength(jy, jm);
}

export function genJalaliYears(count = 20): number[] {
  const now = toJalali(new Date());
  const years: number[] = [];
  for (let i = count; i >= 0; i--) {
    years.push(now.jy - i);
  }
  return years;
}
