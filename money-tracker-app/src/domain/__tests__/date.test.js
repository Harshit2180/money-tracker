import { toIstMonthKey } from "../date.js";

describe("toIstMonthKey", () => {
    it.each([
        [
            "UTC timestamp that becomes April in India",
            "2025-03-31T20:00:00Z",
            "2025-04",
        ],
        [
            "UTC timestamp that stays in March",
            "2025-03-31T18:00:00Z",
            "2025-03",
        ],
        [
            "timestamp in the middle of the month",
            "2025-06-15T10:30:00Z",
            "2025-06",
        ],
        [
            "Unix timestamp in seconds",
            1743451200,
            "2025-04",
        ],
    ])("%s", (_description, input, expected) => {
        expect(toIstMonthKey(input)).toBe(expected);
    });

    it.each([
        null,
        undefined,
        "",
        "invalid-date",
    ])("rejects invalid timestamp: %s", (input) => {
        expect(toIstMonthKey(input)).toBeNull();
    });
});