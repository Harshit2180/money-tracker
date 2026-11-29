
import { buildMonths } from "../buildMonth";

describe("buildMonths", () => {
    const transactions = [
        {
            id: "1",
            occurredAt: "2026-10-15T10:00:00+05:30",
            direction: "debit",
            amountPaise: 50000,
            status: "posted",
            accountId: "acc_1",
        },
        {
            id: "2",
            occurredAt: "2026-10-20T10:00:00+05:30",
            direction: "credit",
            amountPaise: 100000,
            status: "posted",
            accountId: "acc_1",
        },
        {
            id: "3",
            occurredAt: "2026-11-05T10:00:00+05:30",
            direction: "debit",
            amountPaise: 30000,
            status: "posted",
            accountId: "acc_1",
        },
    ];

    test("groups transactions by month", () => {
        const result = buildMonths(transactions);

        expect(result).toHaveLength(2);
        expect(result[0].month).toBe("2026-11");
        expect(result[1].month).toBe("2026-10");
    });

    test("keeps transactions inside their correct month", () => {
        const result = buildMonths(transactions);

        expect(result[0].transactions).toHaveLength(1);
        expect(result[1].transactions).toHaveLength(2);
    });

    test("calculates monthly spending and earnings", () => {
        const result = buildMonths(transactions);

        const october = result.find((item) => item.month === "2026-10");
        const november = result.find((item) => item.month === "2026-11");

        expect(october.spentPaise).toBe(50000);
        expect(october.earnedPaise).toBe(100000);

        expect(november.spentPaise).toBe(30000);
        expect(november.earnedPaise).toBe(0);
    });

    test("returns an empty array when there are no transactions", () => {
        expect(buildMonths([])).toEqual([]);
    });

    test("skips transactions with invalid dates", () => {
        const result = buildMonths([
            {
                id: "invalid",
                occurredAt: "not-a-date",
                direction: "debit",
                amountPaise: 10000,
                status: "posted",
                accountId: "acc_1",
            },
        ]);

        expect(result).toEqual([]);
    });
});
