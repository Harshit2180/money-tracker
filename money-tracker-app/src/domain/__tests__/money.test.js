import { parseAmount } from "../money.js";

describe("parseAmount", () => {
    it.each([
        ["whole rupees as a number", 12, 1200],
        ["decimal rupees as a number", 12.5, 1250],
        ["whole rupees as a string", "12", 1200],
        ["decimal string", "12.50", 1250],
        ["comma-grouped amount", "1,234.50", 123450],
        ["rupee symbol", "₹1,234.50", 123450],
        ["negative amount", "-25.00", -2500],
        ["negative amount with rupee symbol", "-₹25.00", -2500],
        ["zero", "0.00", 0],
    ])("parses %s", (_description, input, expected) => {
        expect(parseAmount(input)).toBe(expected);
    });

    it.each([
        ["too many decimal places", "12.345"],
        ["text", "not an amount"],
        ["empty string", ""],
        ["missing amount", null],
        ["undefined amount", undefined],
        ["invalid comma grouping", "12,34.50"],
    ])("rejects %s", (_description, input) => {
        expect(parseAmount(input)).toBeNull();
    });
});