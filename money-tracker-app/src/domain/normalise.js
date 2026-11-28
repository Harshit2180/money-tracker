import { parseAmount } from "./money";

/**
 * Convert a raw API transaction into the app's common transaction shape.
 *
 * Returns:
 *   { ok: true, transaction }
 * or
 *   { ok: false, reason }
 */
export function normalise(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { ok: false, reason: "Transaction must be an object" };
    }

    // Support both legacy and modern field names.
    const id = raw.id;
    const accountId = raw.account_id ?? raw.account;
    const rawAmount = raw.amount_minor ?? raw.amount;
    const rawDirection = raw.direction ?? raw.type;
    const rawTimestamp = raw.occurred_at ?? raw.txn_time;
    const rawMerchant = raw.merchant ?? raw.merchant_name;

    if (id === undefined || id === null || String(id).trim() === "") {
        return { ok: false, reason: "Missing transaction ID" };
    }

    if (
        accountId === undefined ||
        accountId === null ||
        String(accountId).trim() === ""
    ) {
        return { ok: false, reason: "Missing account ID" };
    }

    let amountPaise;

    if (raw.amount_minor !== undefined && raw.amount_minor !== null) {
        // Modern amounts are already integer paise.
        if (
            typeof raw.amount_minor !== "number" ||
            !Number.isSafeInteger(raw.amount_minor)
        ) {
            return { ok: false, reason: "Invalid amount_minor" };
        }

        amountPaise = raw.amount_minor;
    } else {
        // Legacy amounts are rupees, so parseAmount converts them to paise.
        amountPaise = parseAmount(raw.amount);
    }

    if (amountPaise === null) {
        return { ok: false, reason: "Invalid amount" };
    }

    let direction;

    if (raw.direction !== undefined && raw.direction !== null) {
        const value = String(raw.direction).trim().toLowerCase();

        if (value === "debit" || value === "credit") {
            direction = value;
        }
    } else {
        const value = String(raw.type ?? "").trim().toUpperCase();

        if (value === "DR") direction = "debit";
        if (value === "CR") direction = "credit";
    }

    if (!direction) {
        return { ok: false, reason: "Invalid transaction direction" };
    }

    let occurredAt;

    if (typeof rawTimestamp === "number") {
        // Legacy txn_time is Unix seconds; Date expects milliseconds.
        occurredAt = new Date(rawTimestamp * 1000);
    } else if (
        typeof rawTimestamp === "string" &&
        rawTimestamp.trim() !== ""
    ) {
        occurredAt = new Date(rawTimestamp);
    }

    if (!occurredAt || Number.isNaN(occurredAt.getTime())) {
        return { ok: false, reason: "Invalid transaction timestamp" };
    }

    const merchant =
        typeof rawMerchant === "string"
            ? rawMerchant.trim().replace(/\s+/g, " ")
            : "";

    const status =
        typeof raw.status === "string"
            ? raw.status.trim().toLowerCase()
            : "unknown";

    const currency =
        typeof raw.currency === "string" && raw.currency.trim() !== ""
            ? raw.currency.trim().toUpperCase()
            : "INR";

    const transaction = {
        id: String(id).trim(),
        accountId: String(accountId).trim(),
        amountPaise,
        currency,
        direction,
        merchant,
        category:
            typeof raw.category === "string" && raw.category.trim() !== ""
                ? raw.category.trim().toUpperCase()
                : null,
        status,
        occurredAt: occurredAt.toISOString(),
        updatedAt: null,
    };

    if (typeof raw.updated_at === "string" && raw.updated_at.trim() !== "") {
        const updatedAt = new Date(raw.updated_at);

        if (Number.isNaN(updatedAt.getTime())) {
            return { ok: false, reason: "Invalid updated_at timestamp" };
        }

        transaction.updatedAt = updatedAt.toISOString();
    }

    // Preserve transfer indicators if the API provides them.
    if (raw.counterparty !== undefined) {
        transaction.counterparty = raw.counterparty;
    }

    if (raw.linked_account !== undefined) {
        transaction.linkedAccount = String(raw.linked_account);
    }

    return { ok: true, transaction };
}