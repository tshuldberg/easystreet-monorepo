export const SF_TIME_ZONE = "America/Los_Angeles";

export interface SFDateParts {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    dayOfWeek: number;
}

const sfPartsFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: SF_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
});

const WEEKDAY_MAP: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
};

export function getSFDateParts(date: Date): SFDateParts {
    const parts = sfPartsFormatter.formatToParts(date);
    let year = 0;
    let month = 0;
    let day = 0;
    let hour = 0;
    let minute = 0;
    let second = 0;
    let dayOfWeek = 0;

    for (const part of parts) {
        switch (part.type) {
            case "year":
                year = parseInt(part.value, 10);
                break;
            case "month":
                month = parseInt(part.value, 10);
                break;
            case "day":
                day = parseInt(part.value, 10);
                break;
            case "hour":
                hour = parseInt(part.value, 10) % 24;
                break;
            case "minute":
                minute = parseInt(part.value, 10);
                break;
            case "second":
                second = parseInt(part.value, 10);
                break;
            case "weekday":
                dayOfWeek = WEEKDAY_MAP[part.value] ?? 0;
                break;
        }
    }

    return { year, month, day, hour, minute, second, dayOfWeek };
}

export function makeSFDate(
    year: number,
    month: number,
    day: number,
    hour = 0,
    minute = 0,
    second = 0,
): Date {
    const targetAsUTC = Date.UTC(year, month - 1, day, hour, minute, second);
    let candidate = targetAsUTC;
    for (let i = 0; i < 2; i++) {
        const p = getSFDateParts(new Date(candidate));
        const actualAsUTC = Date.UTC(
            p.year,
            p.month - 1,
            p.day,
            p.hour,
            p.minute,
            p.second,
        );
        const diff = actualAsUTC - targetAsUTC;
        if (diff === 0) break;
        candidate -= diff;
    }
    return new Date(candidate);
}

export function addSFDays(
    year: number,
    month: number,
    day: number,
    deltaDays: number,
): { year: number; month: number; day: number } {
    const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
    return {
        year: shifted.getUTCFullYear(),
        month: shifted.getUTCMonth() + 1,
        day: shifted.getUTCDate(),
    };
}

export function formatSFYMD(year: number, month: number, day: number): string {
    const mm = String(month).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
}

export function getSFDateKey(date: Date = new Date()): string {
    const { year, month, day } = getSFDateParts(date);
    return formatSFYMD(year, month, day);
}
