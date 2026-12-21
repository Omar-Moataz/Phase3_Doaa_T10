/**
 * @file ReportExporter.js
 * @description Service generating consolidated CSV reports and triggering offline browser file downloads.
 * @layer Service
 * @solid SRP (report generation and file download formatting only)
 * @trace UC20, FR11, AT-15, AT-17, Local JSON/CSV Data Management
 *
 * Key public methods:
 * - generateOccupancyReport(store) : Builds occupancy headers, rows, and CSV string for all zones.
 * - generateFinancialReport(store) : Builds financial transaction headers, rows, and CSV string.
 * - downloadCsv(filename, rows)    : Triggers an offline CSV download from rows array or CSV string.
 * - downloadJson(filename, text)   : Triggers an offline JSON database backup download.
 */
(function (SCPMS) {
    "use strict";

    class ReportExporter {
        generateOccupancyReport(store) {
            const headers = ["ZoneID", "ZoneName", "Access", "Capacity", "Occupied", "Free", "UtilizationPct", "CounterStatus", "Entries", "Exits"];
            const rows = [headers];
            store.zones.forEach((z) => {
                const entries = store.gateLogs.filter((l) => l.zoneId === z.zoneId && l.direction === "Entry" && (l.decision === "Approved" || l.decision === "Manual Override Approved")).length;
                const exits = store.gateLogs.filter((l) => l.zoneId === z.zoneId && l.direction === "Exit" && (l.decision === "Exit Granted" || l.decision === "Approved" || l.decision === "Manual Override Approved")).length;
                const util = z.totalCapacity ? ((z.currentOccupancy / z.totalCapacity) * 100).toFixed(1) : "0.0";
                rows.push([z.zoneId, `"${z.zoneName}"`, `"${z.accessLabel}"`, z.totalCapacity, z.currentOccupancy, z.getFreeSpaces(), util, z.counterOnline ? "Live" : "Estimated", entries, exits]);
            });
            return {
                headers,
                rows,
                csv: rows.map((r) => r.join(",")).join("\n")
            };
        }

        generateFinancialReport(store) {
            const headers = ["TransactionID", "Date", "UserID", "Type", "ReferenceID", "AmountEGP", "RefundedEGP", "Status"];
            const rows = [headers];
            store.transactions.forEach((t) => {
                rows.push([t.transactionId, t.paidAt, t.userId, t.paymentType, t.referenceId, t.amount.toFixed(2), t.refundedAmount.toFixed(2), `"${t.status}"`]);
            });
            return {
                headers,
                rows,
                csv: rows.map((r) => r.join(",")).join("\n")
            };
        }

        downloadCsv(filename, rowsOrCsv) {
            const content = Array.isArray(rowsOrCsv)
                ? rowsOrCsv.map((r) => r.join(",")).join("\n")
                : String(rowsOrCsv || "");
            this._triggerDownload(filename, content, "text/csv;charset=utf-8");
        }

        downloadJson(filename, jsonString) {
            this._triggerDownload(filename, String(jsonString || "{}"), "application/json;charset=utf-8");
        }

        _triggerDownload(filename, content, mimeType) {
            if (typeof document === "undefined") return;
            const blob = new Blob([content], { type: mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        }
    }

    SCPMS.ReportExporter = ReportExporter;
})(window.SCPMS = window.SCPMS || {});
