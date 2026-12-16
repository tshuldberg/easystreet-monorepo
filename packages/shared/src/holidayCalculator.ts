import {
    addSFDays,
    formatSFYMD,
    getSFDateParts,
    makeSFDate,
} from "./sfCalendar";

interface CalendarDay {
    year: number;
    month: number;
    day: number;
}

const holidayCache = new Map<number, Date[]>();
const holidayKeyCache = new Map<number, Set<string>>();

export function getHolidays(year: number): Date[] {
    const cached = holidayCache.get(year);
    if (cached) return cached;

    const days: CalendarDay[] = [];

    days.push(observedDate(year, 1, 1));
    days.push(observedDate(year, 7, 4));
    days.push(observedDate(year, 11, 11));
    days.push(observedDate(year, 12, 25));

    days.push(nthWeekdayInMonth(3, 1, 1, year));
    days.push(nthWeekdayInMonth(3, 1, 2, year));
    days.push(lastWeekdayInMonth(1, 5, year));
    days.push(nthWeekdayInMonth(1, 1, 9, year));
    days.push(nthWeekdayInMonth(2, 1, 10, year));

    const thanksgiving = nthWeekdayInMonth(4, 4, 11, year);
    days.push(thanksgiving);
    days.push(addSFDays(thanksgiving.year, thanksgiving.month, thanksgiving.day, 1));

    const result = days.map((d) => makeSFDate(d.year, d.month, d.day));
    const keys = new Set(days.map((d) => formatSFYMD(d.year, d.month, d.day)));

    holidayCache.set(year, result);
    holidayKeyCache.set(year, keys);
    return result;
}

export function isHoliday(date: Date): boolean {
    const { year, month, day } = getSFDateParts(date);
    const key = formatSFYMD(year, month, day);

    getHolidays(year);
    if (holidayKeyCache.get(year)?.has(key)) return true;

    if (month === 12) {
        getHolidays(year + 1);
        return holidayKeyCache.get(year + 1)?.has(key) ?? false;
    }
    return false;
}

export function clearHolidayCache(): void {
    holidayCache.clear();
    holidayKeyCache.clear();
}

function observedDate(year: number, month: number, day: number): CalendarDay {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    if (weekday === 6) {
        return addSFDays(year, month, day, -1);
    }
    if (weekday === 0) {
        return addSFDays(year, month, day, 1);
    }
    return { year, month, day };
}

function nthWeekdayInMonth(
    nth: number,
    weekday: number,
    month: number,
    year: number,
): CalendarDay {
    const firstDayOfWeek = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    let dayOffset = weekday - firstDayOfWeek;
    if (dayOffset < 0) dayOffset += 7;
    const day = 1 + dayOffset + (nth - 1) * 7;
    return { year, month, day };
}

function lastWeekdayInMonth(
    weekday: number,
    month: number,
    year: number,
): CalendarDay {
    const lastDay = new Date(Date.UTC(year, month, 0));
    const lastDayOfWeek = lastDay.getUTCDay();
    let diff = lastDayOfWeek - weekday;
    if (diff < 0) diff += 7;
    return {
        year: lastDay.getUTCFullYear(),
        month: lastDay.getUTCMonth() + 1,
        day: lastDay.getUTCDate() - diff,
    };
}
