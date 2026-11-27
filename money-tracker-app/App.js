
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";

const API_URL = "http://192.168.0.106:4010";

export default function App() {
  const [transactionCount, setTransactionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAllTransactions = async () => {
    try {
      setLoading(true);
      setError(null);

      let allTransactions = [];
      let cursor = null;

      while (true) {
        let url = `${API_URL}/v1/transactions?limit=100`;

        if (cursor) {
          url += `&cursor=${encodeURIComponent(cursor)}`;
        }

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data.items)) {
          throw new Error("Invalid API response: transactions array not found");
        }

        allTransactions = allTransactions.concat(data.items);

        cursor = data.next_cursor;

        if (!cursor) {
          break;
        }
      }

      setTransactionCount(allTransactions.length);
    } catch (err) {
      console.error("Transaction fetch failed:", err);
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllTransactions();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Simplify Money</Text>

      <Text style={styles.subtitle}>
        Transaction Data Audit
      </Text>

      {loading ? (
        <View style={styles.statusContainer}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.message}>
            Fetching transactions...
          </Text>
        </View>
      ) : error ? (
        <View style={styles.statusContainer}>
          <Text style={styles.errorText}>{error}</Text>

          <TouchableOpacity
            style={styles.button}
            onPress={fetchAllTransactions}
          >
            <Text style={styles.buttonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>
            Total Raw Transactions
          </Text>

          <Text style={styles.count}>
            {transactionCount}
          </Text>

          <Text style={styles.successMessage}>
            Successfully fetched all pages
          </Text>

          <TouchableOpacity
            style={styles.button}
            onPress={fetchAllTransactions}
          >
            <Text style={styles.buttonText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  heading: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#0F172A",
  },

  subtitle: {
    fontSize: 16,
    color: "#64748B",
    marginTop: 8,
    marginBottom: 40,
  },

  statusContainer: {
    alignItems: "center",
  },

  message: {
    marginTop: 12,
    color: "#475569",
  },

  card: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    padding: 28,
    borderRadius: 16,
    alignItems: "center",
    elevation: 3,
  },

  cardLabel: {
    fontSize: 16,
    color: "#64748B",
  },

  count: {
    fontSize: 48,
    fontWeight: "bold",
    color: "#2563EB",
    marginVertical: 12,
  },

  successMessage: {
    color: "#16A34A",
    marginBottom: 20,
  },

  errorText: {
    color: "#DC2626",
    marginBottom: 16,
    textAlign: "center",
  },

  button: {
    backgroundColor: "#2563EB",
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 8,
  },

  buttonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 15,
  },
});
