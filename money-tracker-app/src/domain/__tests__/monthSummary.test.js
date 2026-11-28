import { monthSummary } from "../monthSummary";

const makeTransaction = (overrides = {}) => ({
    id: "txn_1",
    accountId: "acc_4821",
    amountPaise: 10000,
    currency: "INR",
    direction: "debit",
    merchant: "SHOP",
    category: "SHOPPING",
    status: "posted",
    occurredAt: "2026-10-10T12:00:00.000Z",
    updatedAt: "2026-10-10T13:00:00.000Z",
    ...overrides,
});

describe("monthSummary", () => {
    test("sums posted debits and credits for the requested month", () => {
        const transactions = [
            makeTransaction({ id: "1", amountPaise: 12000, direction: "debit" }),
            makeTransaction({ id: "2", amountPaise: 50000, direction: "credit" }),
            makeTransaction({ id: "3", amountPaise: 3000, direction: "debit" }),
        ];

        expect(monthSummary(transactions, "2026-10")).toEqual({
            month: "2026-10",
            incomePaise: 50000,
            expensePaise: 15000,
            netPaise: 35000,
            transactionCount: 3,
        });
    });

    test("ignores transactions from other months", () => {
        const transactions = [
            makeTransaction({ id: "oct", amountPaise: 1000 }),
            makeTransaction({
                id: "nov",
                amountPaise: 9000,
                occurredAt: "2026-11-01T00:00:00.000Z",
            }),
        ];

        expect(monthSummary(transactions, "2026-10").expensePaise).toBe(1000);
    });

    test("uses the IST month when a timestamp falls on a UTC month boundary", () => {
        const transactions = [
            makeTransaction({
                occurredAt: "2026-10-31T20:00:00.000Z",
                amountPaise: 2500,
            }),
        ];

        expect(monthSummary(transactions, "2026-11").expensePaise).toBe(2500);
        expect(monthSummary(transactions, "2026-10").expensePaise).toBe(0);
    });

    test("ignores transactions that are not posted", () => {
        const transactions = [
            makeTransaction({ id: "posted", amountPaise: 1000 }),
            makeTransaction({
                id: "pending",
                amountPaise: 2000,
                status: "pending",
            }),
            makeTransaction({
                id: "error",
                amountPaise: 3000,
                status: "error",
            }),
        ];

        expect(monthSummary(transactions, "2026-10")).toEqual({
            month: "2026-10",
            incomePaise: 0,
            expensePaise: 1000,
            netPaise: -1000,
            transactionCount: 1,
        });
    });

    test("excludes own-account transfers from totals and count", () => {
        const transactions = [
            makeTransaction({ id: "purchase", amountPaise: 1000 }),
            makeTransaction({
                id: "own-transfer",
                amountPaise: 5000,
                linkedAccount: "acc_9150",
            }),
        ];

        expect(monthSummary(transactions, "2026-10")).toEqual({
            month: "2026-10",
            incomePaise: 0,
            expensePaise: 1000,
            netPaise: -1000,
            transactionCount: 1,
        });
    });

    test("returns zero totals when no transactions match", () => {
        expect(monthSummary([], "2026-10")).toEqual({
            month: "2026-10",
            incomePaise: 0,
            expensePaise: 0,
            netPaise: 0,
            transactionCount: 0,
        });
    });
});