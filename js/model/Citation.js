/**
 * @file Citation.js
 * @description Domain model encapsulating parking citations and appeal/payment state transitions.
 * @layer Model
 * @solid SRP (citation lifecycle state machine only)
 * @trace UC11, UC12, UC13, UC14, UC15, UC17, FR07–FR10, AT-11 to AT-15
 *
 * Key public methods:
 * - canAppeal(currentDate)                : Checks if citation status allows submitting an appeal.
 * - markPaid()                            : Marks citation paid and records wasPaid = true.
 * - markUnderAppeal()                     : Transitions citation to "under appeal".
 * - applyAdjudication(decision, newAmt)   : Applies Uphold, Reduce, or Waive supervisor decision.
 * - markRefunded()                        : Marks an appealed paid citation as refunded.
 */
(function (SCPMS) {
    "use strict";

    class Citation {
        #citationId;
        #issuedAt;
        #citedPlate;
        #violationType;
        #fineAmount;
        #status;
        #officerId;
        #zoneId;
        #evidenceNote;
        #wasPaid;
        #originalFineAmount;

        constructor(citationId, issuedAt, citedPlate, violationType, fineAmount, status, officerId, zoneId, evidenceNote, wasPaid, originalFineAmount) {
            this.#citationId = String(citationId || "").trim();
            this.#issuedAt = String(issuedAt || "");
            this.#citedPlate = String(citedPlate || "").trim();
            this.#violationType = String(violationType || "").trim();
            this.#fineAmount = Math.max(0, Number(fineAmount) || 0);
            this.#status = String(status || "issued (unpaid)").trim();
            this.#officerId = String(officerId || "");
            this.#zoneId = String(zoneId || "");
            this.#evidenceNote = String(evidenceNote || "").trim();
            this.#wasPaid = Boolean(wasPaid);
            this.#originalFineAmount = originalFineAmount !== undefined ? Number(originalFineAmount) : this.#fineAmount;
        }

        get citationId() { return this.#citationId; }
        get issuedAt() { return this.#issuedAt; }
        get citedPlate() { return this.#citedPlate; }
        get violationType() { return this.#violationType; }
        get fineAmount() { return this.#fineAmount; }
        get status() { return this.#status; }
        get officerId() { return this.#officerId; }
        get zoneId() { return this.#zoneId; }
        get evidenceNote() { return this.#evidenceNote; }
        get wasPaid() { return this.#wasPaid; }
        get originalFineAmount() { return this.#originalFineAmount; }

        canAppeal(currentDate) {
            if (this.#status !== "issued (unpaid)" && this.#status !== "paid") return false;
            return Boolean(currentDate) && currentDate >= this.#issuedAt;
        }

        isPayable() {
            return this.#status === "issued (unpaid)" || (this.#status === "reduced" && !this.#wasPaid);
        }

        markPaid() {
            if (!this.isPayable()) return false;
            this.#status = "paid";
            this.#wasPaid = true;
            return true;
        }

        markUnderAppeal() {
            this.#status = "under appeal";
        }

        applyAdjudication(decision, newAmount) {
            if (decision === "Uphold") {
                this.#status = this.#wasPaid ? "paid" : "issued (unpaid)";
            } else if (decision === "Reduce") {
                const amt = Number(newAmount);
                if (Number.isNaN(amt) || amt < 0 || amt >= this.#fineAmount) return false;
                this.#fineAmount = amt;
                this.#status = "reduced";
            } else if (decision === "Waive") {
                this.#fineAmount = 0;
                this.#status = "waived";
            } else {
                return false;
            }
            return true;
        }

        markRefunded() {
            if (this.#wasPaid && (this.#status === "reduced" || this.#status === "waived")) {
                this.#status = "refunded";
                return true;
            }
            return false;
        }

        toJSON() {
            return {
                citationId: this.#citationId,
                issuedAt: this.#issuedAt,
                citedPlate: this.#citedPlate,
                violationType: this.#violationType,
                fineAmount: this.#fineAmount,
                status: this.#status,
                officerId: this.#officerId,
                zoneId: this.#zoneId,
                evidenceNote: this.#evidenceNote,
                wasPaid: this.#wasPaid,
                originalFineAmount: this.#originalFineAmount
            };
        }
    }

    SCPMS.Citation = Citation;
})(window.SCPMS = window.SCPMS || {});
