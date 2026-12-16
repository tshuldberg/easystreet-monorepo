import { isHoliday } from "./holidayCalculator";
import { addSFDays, getSFDateParts, makeSFDate } from "./sfCalendar";
import type { SweepingRule, SweepingStatus, MapColorStatus } from "./types";

/**
 * Check if a sweeping rule applies to the given date.
 * Matches Swift SweepingRule.appliesTo(date:).
 */
export function ruleAppliesTo(rule: SweepingRule, date: Date): boolean {
    // Holiday rules ignore the weekday and week of month: they apply on every holiday.
    if (rule.kind === "holiday") return isHoliday(date);

    const sf = getSFDateParts(date);
    const ruleDay = sf.dayOfWeek + 1;
    if (ruleDay !== rule.dayOfWeek) return false;

    // Week of month = nth occurrence of the weekday (days 1-7 = 1st, 8-14 = 2nd, ...).
    if (rule.weeksOfMonth.length > 0) {
        const weekOfMonth = Math.ceil(sf.day / 7);
        if (!rule.weeksOfMonth.includes(weekOfMonth)) return false;
    }

    // Check holiday: if rule doesn't apply on holidays and it IS a holiday, skip
    if (!rule.applyOnHolidays && isHoliday(date)) return false;

    return true;
}

/** Parse "HH:MM" time string into hours and minutes. */
function parseTime(time: string): { hours: number; minutes: number } | null {
    const parts = time.split(":");
    if (parts.length !== 2) return null;
    const hours = parseInt(parts[0]!, 10);
    const minutes = parseInt(parts[1]!, 10);
    if (isNaN(hours) || isNaN(minutes)) return null;
    if (hours < 0 || hours > 23) return null;
    if (minutes < 0 || minutes > 59) return null;
    return { hours, minutes };
}

/**
 * Determine sweeping status for a set of rules at a given time.
 * Matches Swift SweepingRuleEngine.determineStatus(for:at:).
 */
export function getStatus(
    rules: SweepingRule[],
    streetName: string,
    at: Date = new Date(),
): SweepingStatus {
    if (rules.length === 0) return { type: "noData" };

    const sfAt = getSFDateParts(at);
    const todaySweepWindows: Array<{ start: Date; end: Date }> = [];
    let hadParseError = false;

    for (const rule of rules) {
        if (!ruleAppliesTo(rule, at)) continue;

        const startParsed = parseTime(rule.startTime);
        const endParsed = parseTime(rule.endTime);
        if (!startParsed || !endParsed) {
            hadParseError = true;
            continue;
        }

        const sweepStart = makeSFDate(
            sfAt.year,
            sfAt.month,
            sfAt.day,
            startParsed.hours,
            startParsed.minutes,
        );
        const sweepEnd = makeSFDate(
            sfAt.year,
            sfAt.month,
            sfAt.day,
            endParsed.hours,
            endParsed.minutes,
        );
        todaySweepWindows.push({ start: sweepStart, end: sweepEnd });
    }

    if (todaySweepWindows.length === 0 && hadParseError) {
        return { type: "unknown" };
    }

    const activeSweep = mergedActiveWindow(todaySweepWindows, at);
    if (activeSweep) {
        return { type: "activeNow", streetName, endTime: activeSweep.end };
    }

    const nextTodaySweep = todaySweepWindows
        .filter((window) => window.start > at)
        .sort((a, b) => a.start.getTime() - b.start.getTime())[0];
    if (nextTodaySweep) {
        const msRemaining = nextTodaySweep.start.getTime() - at.getTime();
        const hoursRemaining = msRemaining / (1000 * 60 * 60);

        if (hoursRemaining < 1) {
            return { type: "imminent", time: nextTodaySweep.start, streetName };
        }
        return { type: "today", time: nextTodaySweep.start, streetName };
    }

    const nextSweep = getNextSweepingTime(rules, at);
    if (nextSweep) {
        return { type: "upcoming", time: nextSweep, streetName };
    }
    return { type: "safe" };
}

/**
 * The window in progress at `at`, extended across back-to-back or overlapping
 * windows so `end` is when the street is actually clear (matches iOS
 * StreetSegment.activeWindow).
 */
export function mergedActiveWindow(
    windows: Array<{ start: Date; end: Date }>,
    at: Date,
): { start: Date; end: Date } | null {
    const sorted = windows
        .filter((w) => w.end > w.start)
        .sort((a, b) => a.start.getTime() - b.start.getTime());
    const first = sorted.find((w) => at >= w.start && at < w.end);
    if (!first) return null;
    let active = { start: first.start, end: first.end };
    let extended = true;
    while (extended) {
        extended = false;
        for (const w of sorted) {
            if (w.start <= active.end && w.end > active.end) {
                active = { start: active.start < w.start ? active.start : w.start, end: w.end };
                extended = true;
            }
        }
    }
    return active;
}

/**
 * Find the next sweeping time after a given date.
 * Checks up to 180 days in the future.
 */
export function getNextSweepingTime(
    rules: SweepingRule[],
    after: Date = new Date(),
): Date | null {
    const sfAfter = getSFDateParts(after);
    const todayStart = makeSFDate(sfAfter.year, sfAfter.month, sfAfter.day);
    let earliest: Date | null = null;

    for (const rule of rules) {
        const startParsed = parseTime(rule.startTime);
        if (!startParsed) continue;

        if (ruleAppliesTo(rule, todayStart)) {
            const todaySweepStart = makeSFDate(
                sfAfter.year,
                sfAfter.month,
                sfAfter.day,
                startParsed.hours,
                startParsed.minutes,
            );
            if (
                todaySweepStart > after &&
                (!earliest || todaySweepStart < earliest)
            ) {
                earliest = todaySweepStart;
            }
        }

        for (let dayOffset = 1; dayOffset <= 180; dayOffset++) {
            const nextDay = addSFDays(
                sfAfter.year,
                sfAfter.month,
                sfAfter.day,
                dayOffset,
            );
            const checkDate = makeSFDate(nextDay.year, nextDay.month, nextDay.day);

            if (ruleAppliesTo(rule, checkDate)) {
                const sweepDate = makeSFDate(
                    nextDay.year,
                    nextDay.month,
                    nextDay.day,
                    startParsed.hours,
                    startParsed.minutes,
                );
                if (!earliest || sweepDate < earliest) {
                    earliest = sweepDate;
                }
                break; // Found soonest for this rule
            }
        }
    }

    return earliest;
}

/**
 * Get map color status for a set of rules.
 * Matches Swift StreetSegment.mapColorStatus().
 */
export function getMapColorStatus(
    rules: SweepingRule[],
    referenceDate: Date = new Date(),
): MapColorStatus {
    if (rules.length === 0) return "gray";

    // Check today
    if (rules.some((rule) => ruleAppliesTo(rule, referenceDate))) {
        return "red";
    }

    // Check next 3 days
    const sfRef = getSFDateParts(referenceDate);
    for (let dayOffset = 1; dayOffset <= 3; dayOffset++) {
        const future = addSFDays(sfRef.year, sfRef.month, sfRef.day, dayOffset);
        const futureDate = makeSFDate(future.year, future.month, future.day);
        if (rules.some((rule) => ruleAppliesTo(rule, futureDate))) {
            return dayOffset === 1 ? "orange" : "yellow";
        }
    }

    return "green";
}
