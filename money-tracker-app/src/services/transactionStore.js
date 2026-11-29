
let transactions = [];

export function setTransactions(data) {
    transactions = data;
}

export function getTransactionById(id) {
    return transactions.find(
        (transaction) => transaction.id === id
    ) || null;
}
