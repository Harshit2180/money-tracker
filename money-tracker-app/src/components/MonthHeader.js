
import React from "react";
import {
    View,
    Text,
    StyleSheet,
} from "react-native";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
});

function MonthHeader({ month, spentPaise, earnedPaise }) {
    // Convert "2026-04" into "April 2026".
    const [year, monthNumber] = month.split("-");

    const monthName = new Date(
        Number(year),
        Number(monthNumber) - 1
    ).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
    });

    const formattedSpent = currencyFormatter.format(spentPaise / 100);
    const formattedEarned = currencyFormatter.format(earnedPaise / 100);

    return (
        <View style={styles.container}>
            <Text style={styles.monthName}>{monthName}</Text>

            <View style={styles.summaryContainer}>
                <View style={styles.summaryItem}>
                    <Text style={styles.label}>Spent</Text>
                    <Text style={styles.spent}>{formattedSpent}</Text>
                </View>

                <View style={styles.summaryItem}>
                    <Text style={styles.label}>Earned</Text>
                    <Text style={styles.earned}>{formattedEarned}</Text>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: "#F1F5F9",
        paddingHorizontal: 16,
        paddingVertical: 16,
    },

    monthName: {
        fontSize: 18,
        fontWeight: "700",
        color: "#0F172A",
        marginBottom: 12,
    },

    summaryContainer: {
        flexDirection: "row",
        justifyContent: "space-between",
    },

    summaryItem: {
        flex: 1,
    },

    label: {
        fontSize: 12,
        color: "#64748B",
        marginBottom: 4,
    },

    spent: {
        fontSize: 15,
        fontWeight: "700",
        color: "#DC2626",
    },

    earned: {
        fontSize: 15,
        fontWeight: "700",
        color: "#16A34A",
    },
});

export default React.memo(MonthHeader);