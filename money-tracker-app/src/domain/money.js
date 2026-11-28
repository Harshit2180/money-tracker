/**
 * Convert a rupee amount into integer paise.
 *
 * Accepts numbers or strings such as:
 *   12       -> 1200
 *   "12.50"  -> 1250
 *   "₹1,234.50" -> 123450
 *
 * Returns null for invalid or ambiguous input.
 */
export function parseAmount(raw) {
    if (typeof raw !== "string" && typeof raw !== "number") {
        return null;
    }

    if (typeof raw === "number" && !Number.isFinite(raw)) {
        return null;
    }

    let value = String(raw).trim();

    if (value === "") {
        return null;
    }

    // Remove an optional rupee symbol and whitespace.
    value = value.replace(/₹/g, "").replace(/\s/g, "");

    // Extract the sign separately so the amount itself stays unsigned.
    let sign = 1;

    if (value.startsWith("-")) {
        sign = -1;
        value = value.slice(1);
    } else if (value.startsWith("+")) {
        value = value.slice(1);
    }

    // Accept either ungrouped digits (1234) or correctly grouped digits (1,234).
    const validAmountPattern =
        /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;

    if (!validAmountPattern.test(value)) {
        return null;
    }

    const [wholePart, fractionPart = ""] = value.split(".");
    const wholeRupees = Number(wholePart.replace(/,/g, ""));

    // Pad the decimal portion: ".5" means 50 paise, ".05" means 5 paise.
    const paisePart = Number(fractionPart.padEnd(2, "0"));

    const amountPaise = wholeRupees * 100 + paisePart;

    if (!Number.isSafeInteger(amountPaise)) {
        return null;
    }

    return sign * amountPaise;
}