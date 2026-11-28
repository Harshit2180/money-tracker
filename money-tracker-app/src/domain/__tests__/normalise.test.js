import { normalise } from "../normalise.js";

describe("normalise", () => {
    it("normalizes a legacy transaction", () => {
        const raw = {
            id: "115509",
            account: "4821",
            txn_time: 1774981380,
            amount: "516.49",
            type: "DR",
            merchant_name: "BLINKIT",
            category: "GROCERIES",
            status: "POSTED",
        };

        expect(normalise(raw)).toEqual({
            ok: true,
            transaction: {
                id: "115509",
                accountId: "4821",
                amountPaise: 51649,
                currency: "INR",
                direction: "debit",
                merchant: "BLINKIT",
                category: "GROCERIES",
                status: "posted",
                occurredAt: "2026-03-31T18:23:00.000Z",
                updatedAt: null,
            },
        });
    });

    it("normalizes a modern transaction", () => {
        const raw = {
            id: "txn_CAB0F6461E85B5772A81",
            account_id: "acc_4821",
            occurred_at: "2026-10-10T17:03:00Z",
            direction: "debit",
            amount_minor: 4800,
            currency: "INR",
            merchant: "UPI/CHAI POINT",
            category: "FOOD",
            status: "POSTED",
            updated_at: "2026-10-10T17:50:00Z",
        };

        expect(normalise(raw)).toEqual({
            ok: true,
            transaction: {
                id: "txn_CAB0F6461E85B5772A81",
                accountId: "acc_4821",
                amountPaise: 4800,
                currency: "INR",
                direction: "debit",
                merchant: "UPI/CHAI POINT",
                category: "FOOD",
                status: "posted",
                occurredAt: "2026-10-10T17:03:00.000Z",
                updatedAt: "2026-10-10T17:50:00.000Z",
            },
        });
    });

    it("normalizes a legacy credit transaction", () => {
        const raw = {
            id: "115510",
            account: "4821",
            txn_time: 1774981380,
            amount: "1000.00",
            type: "CR",
            merchant_name: "Salary",
            category: "INCOME",
            status: "POSTED",
        };

        const result = normalise(raw);

        expect(result.ok).toBe(true);
        expect(result.transaction.direction).toBe("credit");
        expect(result.transaction.amountPaise).toBe(100000);
    });

    it("trims extra whitespace from merchant names", () => {
        const raw = {
            id: "115511",
            account: "4821",
            txn_time: 1774981380,
            amount: "50.00",
            type: "DR",
            merchant_name: "  CHAI   POINT  ",
            status: "POSTED",
        };

        const result = normalise(raw);

        expect(result.transaction.merchant).toBe("CHAI POINT");
    });

    it("rejects a transaction without an ID", () => {
        const result = normalise({
            account: "4821",
            txn_time: 1774981380,
            amount: "50.00",
            type: "DR",
        });

        expect(result.ok).toBe(false);
    });

    it("rejects an invalid amount", () => {
        const result = normalise({
            id: "115512",
            account: "4821",
            txn_time: 1774981380,
            amount: "invalid",
            type: "DR",
        });

        expect(result.ok).toBe(false);
    });

    it("rejects an invalid transaction direction", () => {
        const result = normalise({
            id: "115513",
            account: "4821",
            txn_time: 1774981380,
            amount: "50.00",
            type: "UNKNOWN",
        });

        expect(result.ok).toBe(false);
    });

    it("rejects an invalid timestamp", () => {
        const result = normalise({
            id: "115514",
            account: "4821",
            txn_time: "invalid",
            amount: "50.00",
            type: "DR",
        });

        expect(result.ok).toBe(false);
    });
});