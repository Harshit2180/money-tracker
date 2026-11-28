/**
 * Convert a timestamp into a YYYY-MM month key using Indian Standard Time.
 *
 * Accepts:
 * - ISO date strings
 * - Unix timestamps in seconds
 *
 * Returns null for invalid timestamps.
 */
export function toIstMonthKey(timestamp) {
    let date;

    if (typeof timestamp === "number") {
        // API's legacy timestamps are in seconds, but JavaScript expects milliseconds.
        date = new Date(timestamp * 1000);
    } else if (typeof timestamp === "string" && timestamp.trim() !== "") {
        date = new Date(timestamp);
    } else {
        return null;
    }

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    // Explicitly use India time, regardless of the device's timezone.
    const parts = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
    }).formatToParts(date);

    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;

    if (!year || !month) {
        return null;
    }

    return `${year}-${month}`;
}