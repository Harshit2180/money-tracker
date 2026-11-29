
import React from "react";
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
} from "react-native";
import { isOwnTransfer } from "../domain/isOwnTransfer.js";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
});

function TransactionRow({ transaction, onPress }) {
    const isCredit = transaction.direction === "credit";
    const isTransfer = isOwnTransfer(transaction);

    const formattedAmount = currencyFormatter.format(
        transaction.amountPaise / 100
    );

    const amountText = isCredit
        ? `+ ${formattedAmount}`
        : `- ${formattedAmount}`;

    const transactionDate = new Date(transaction.occurredAt);

    const formattedDate = transactionDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        timeZone: "Asia/Kolkata",
    });

    return (
        <TouchableOpacity
            style={styles.container}
            onPress={() => onPress(transaction.id)}
            activeOpacity={0.7}
        >
            <View style={styles.leftSection}>
                <Text style={styles.merchant} numberOfLines={1}>
                    {transaction.merchant || "Unknown merchant"}
                </Text>

                <View style={styles.subtitleRow}>
                    <Text style={styles.date}>{formattedDate}</Text>

                    {isTransfer && (
                        <View style={styles.transferBadge}>
                            <Text style={styles.transferText}>Transfer</Text>
                        </View>
                    )}
                </View>
            </View>

            <Text
                style={[
                    styles.amount,
                    isCredit ? styles.credit : styles.debit,
                ]}
            >
                {amountText}
            </Text>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
        paddingVertical: 16,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: "#F1F5F9",
    },

    leftSection: {
        flex: 1,
        marginRight: 12,
    },

    merchant: {
        fontSize: 15,
        fontWeight: "600",
        color: "#0F172A",
    },

    subtitleRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 6,
    },

    date: {
        fontSize: 12,
        color: "#64748B",
    },

    transferBadge: {
        backgroundColor: "#FEF3C7",
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        marginLeft: 8,
    },

    transferText: {
        fontSize: 10,
        fontWeight: "600",
        color: "#92400E",
    },

    amount: {
        fontSize: 14,
        fontWeight: "700",
    },

    credit: {
        color: "#16A34A",
    },

    debit: {
        color: "#DC2626",
    },
});

export default React.memo(TransactionRow);