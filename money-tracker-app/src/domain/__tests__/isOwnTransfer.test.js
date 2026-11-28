import { isOwnTransfer } from "../isOwnTransfer";

describe("isOwnTransfer", () => {
    test("returns true when a transaction links to a different account", () => {
        expect(
            isOwnTransfer({
                accountId: "acc_4821",
                linkedAccount: "acc_9150",
            })
        ).toBe(true);
    });

    test("returns false when linked account is the same account", () => {
        expect(
            isOwnTransfer({
                accountId: "acc_4821",
                linkedAccount: "acc_4821",
            })
        ).toBe(false);
    });

    test("returns false when no linked account is present", () => {
        expect(
            isOwnTransfer({
                accountId: "acc_4821",
                merchant: "UPI/CHAI POINT",
                category: "TRANSFER",
            })
        ).toBe(false);
    });

    test("returns false for null or invalid input", () => {
        expect(isOwnTransfer(null)).toBe(false);
        expect(isOwnTransfer(undefined)).toBe(false);
        expect(isOwnTransfer("transaction")).toBe(false);
    });

    test("trims whitespace around account IDs", () => {
        expect(
            isOwnTransfer({
                accountId: " acc_4821 ",
                linkedAccount: " acc_9150 ",
            })
        ).toBe(true);
    });
});