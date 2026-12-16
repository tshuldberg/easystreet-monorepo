import { beforeEach, describe, expect, it } from "vitest";
import { clearHolidayCache, getHolidays, isHoliday } from "./holidayCalculator";
import { getSFDateKey, getSFDateParts } from "./sfCalendar";
import vectors from "./holiday-test-vectors.json";

describe("holidayCalculator (America/Los_Angeles parity)", () => {
    beforeEach(() => {
        clearHolidayCache();
    });

    it("pins America/Los_Angeles in test vectors", () => {
        expect(vectors.timeZone).toBe("America/Los_Angeles");
    });

    it.each(vectors.yearlyHolidays)(
        "calculates exact 11 SF holidays for $year",
        ({ year, expectedDates }) => {
            const holidays = getHolidays(year);
            expect(holidays).toHaveLength(11);

            const actualDates = holidays.map((d) => getSFDateKey(d));
            expect(actualDates).toEqual(expectedDates);

            for (const holiday of holidays) {
                const parts = getSFDateParts(holiday);
                expect(parts.hour).toBe(0);
                expect(parts.minute).toBe(0);
                expect(parts.second).toBe(0);
            }
        },
    );

    it.each(vectors.isHolidayCases)(
        "$label ($isoTimestamp -> $expected)",
        ({ isoTimestamp, expected }) => {
            const date = new Date(isoTimestamp);
            expect(isHoliday(date)).toBe(expected);
        },
    );
});
