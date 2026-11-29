
/**
 * Returns true when a transaction explicitly links
 * to another account owned by the user.
 *
 * Matching amounts or merchant names alone are not sufficient.
 */
export function isOwnTransfer(transaction) {
    if (!transaction || typeof transaction !== "object") {
        return false;
    }

    const accountId =
        typeof transaction.accountId === "string"
            ? transaction.accountId.trim()
            : "";

    if (!accountId) {
        return false;
    }

    // Check modern counterparty metadata.
    const counterparty = transaction.counterparty;

    if (
        counterparty &&
        typeof counterparty === "object" &&
        counterparty.type === "OWN_ACCOUNT" &&
        typeof counterparty.accountId === "string" &&
        counterparty.accountId.trim() !== "" &&
        counterparty.accountId.trim() !== accountId
    ) {
        return true;
    }

    // Support the alternative linkedAccount field.
    const linkedAccount =
        typeof transaction.linkedAccount === "string"
            ? transaction.linkedAccount.trim()
            : "";

    return linkedAccount !== "" && linkedAccount !== accountId;
}
