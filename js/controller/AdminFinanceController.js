/**
 * @file AdminFinanceController.js
 * @description Controller managing zone capacities, policy rates, refunds, and consolidated CSV reports.
 * @layer Controller
 * @solid SRP (admin configuration & finance ledger only), DIP (uses IStorage, IPaymentMethod, ReportExporter)
 * @trace UC17, UC19, UC20, FR10, FR11, AT-15, AT-16, AT-17
 *
 * Key public methods:
 * - updateZoneCapacity(admin, zId, cap) : Validates and updates ParkingZone capacity (>= occupancy).
 * - updateSystemRates(rates)            : Updates permit fees, visitor fee, fine rate, and ANPR threshold.
 * - processRefund(txId, refundAmount)   : Executes refund via IPaymentMethod and updates citation/ledger.
 * - getFinancialSummary()               : Calculates gross revenue, refunds, net revenue, and counts.
 * - getOccupancyReport()                : Delegates occupancy CSV generation to ReportExporter.
 * - getFinancialReport()                : Delegates financial CSV generation to ReportExporter.
 */
(function (SCPMS) {
    "use strict";

    class AdminFinanceController {
        #store;
        #storage;
        #paymentMethod;
        #exporter;

        constructor(store, storage, paymentMethod, exporter) {
            this.#store = store;
            this.#storage = storage;
            this.#paymentMethod = paymentMethod;
            this.#exporter = exporter;
        }

        updateZoneCapacity(admin, zoneId, newCap) {
            const z = this.#store.findZoneById(zoneId);
            const cap = Number(newCap);
            if (!z) return { ok: false, message: "Zone not found." };
            if (!admin.configureZoneCapacity(zoneId, cap) || !z.updateCapacity(cap)) {
                return { ok: false, message: `Invalid capacity: cannot be below current occupancy (${z.currentOccupancy}).` };
            }
            this.#storage.saveAll();
            return { ok: true, message: `${z.zoneName} capacity updated to ${cap}.` };
        }

        updateSystemRates({ semesterPermitFee, annualPermitFee, facultyPermitFee, visitorDailyFee, defaultFineRate, anprConfidenceThreshold }) {
            const vals = [semesterPermitFee, annualPermitFee, facultyPermitFee, visitorDailyFee, defaultFineRate].map(Number);
            const thresh = Number(anprConfidenceThreshold);
            if (vals.some((v) => Number.isNaN(v) || v < 0)) {
                return { ok: false, message: "Fees and fine rates cannot be negative." };
            }
            if (Number.isNaN(thresh) || thresh < 0 || thresh > 100) {
                return { ok: false, message: "ANPR confidence threshold must be between 0% and 100%." };
            }
            this.#store.policies.semesterPermitFee = vals[0];
            this.#store.policies.annualPermitFee = vals[1];
            this.#store.policies.facultyPermitFee = vals[2];
            this.#store.policies.visitorDailyFee = vals[3];
            this.#store.policies.defaultFineRate = vals[4];
            this.#store.policies.anprConfidenceThreshold = thresh;
            this.#store.syncGateThresholds();
            this.#storage.saveAll();
            return { ok: true, message: "Parking policies & ANPR threshold updated prospectively across all 6 gates." };
        }

        processRefund(txId, refundAmount) {
            const tx = this.#store.findTransactionById(txId);
            if (!tx) return { ok: false, message: "Transaction not found." };

            const amt = Number(refundAmount);
            if (!this.#paymentMethod.refund(amt, { txId }) || !tx.recordRefund(amt)) {
                return { ok: false, message: "Refund failed: invalid amount or transaction is not refundable." };
            }

            const c = this.#store.findCitationById(tx.referenceId);
            if (c) c.markRefunded();

            this.#storage.saveAll();
            return {
                ok: true,
                message: `Refund of ${amt.toFixed(2)} EGP processed for ${tx.transactionId}. Status: ${tx.status}.`
            };
        }

        getFinancialSummary() {
            let totalRev = 0, totalRef = 0, permitRev = 0, visitorRev = 0, fineRev = 0, paidCount = 0, refundCount = 0;
            this.#store.transactions.forEach((t) => {
                if (t.status === "Paid" || t.status === "Refunded" || t.status === "Partially Refunded") {
                    totalRev += t.amount;
                    paidCount += 1;
                    if (t.paymentType === "Permit") permitRev += t.amount;
                    else if (t.paymentType === "VisitorPass") visitorRev += t.amount;
                    else if (t.paymentType === "Fine") fineRev += t.amount;
                }
                if (t.refundedAmount > 0) {
                    totalRef += t.refundedAmount;
                    refundCount += 1;
                }
            });
            return { totalRev, totalRef, netRev: totalRev - totalRef, permitRev, visitorRev, fineRev, paidCount, refundCount };
        }

        getOccupancyReport() {
            return this.#exporter.generateOccupancyReport(this.#store);
        }

        getFinancialReport() {
            return this.#exporter.generateFinancialReport(this.#store);
        }
    }

    SCPMS.AdminFinanceController = AdminFinanceController;
})(window.SCPMS = window.SCPMS || {});
