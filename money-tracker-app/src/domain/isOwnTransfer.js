/**
 * Returns true only when a transaction explicitly links
 * to a different account.
 */
export function isOwnTransfer(transaction) {
    if (!transaction || typeof transaction !== "object") {
        return false;
    }

    const accountId =
        typeof transaction.accountId === "string"
            ? transaction.accountId.trim()
            : "";

    const linkedAccount =
        typeof transaction.linkedAccount === "string"
            ? transaction.linkedAccount.trim()
            : "";

    return (
        accountId !== "" &&
        linkedAccount !== "" &&
        accountId !== linkedAccount
    );
}