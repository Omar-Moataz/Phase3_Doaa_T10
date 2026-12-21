/**
 * @file PaymentTransaction.js
 * @description Domain model recording hosted payments and refunds (zero card data per PCI-DSS).
 * @layer Model
 * @solid SRP (transaction ledger state only)
 * @trace UC16, UC17, FR10, Constraint C4, NFR4, AT-14, AT-15
 *
 * Key public methods:
 * - recordPayment()            : Marks valid pending transaction as Paid.
 * - recordRefund(refundAmount) : Validates and applies partial or full refund.
 * - toJSON()                   : Serializes strictly without cardNumber, PAN, or CVV fields.
 */
(function (SCPMS) {
    "use strict";

    class PaymentTransaction {
        #transactionId;
        #amount;
        #paymentType;
        #status;
        #paidAt;
        #referenceId;
        #userId;
        #refundedAmount;

        constructor(transactionId, amount, paymentType, status, paidAt, referenceId, userId, refundedAmount = 0) {
            this.#transactionId = String(transactionId || "").trim();
            this.#amount = Number(amount) || 0;
            this.#paymentType = String(paymentType || "Permit").trim();
            this.#status = String(status || "Pending").trim();
            this.#paidAt = String(paidAt || "");
            this.#referenceId = String(referenceId || "").trim();
            this.#userId = String(userId || "").trim();
            this.#refundedAmount = Number(refundedAmount) || 0;
        }

        get transactionId() { return this.#transactionId; }
        get amount() { return this.#amount; }
        get paymentType() { return this.#paymentType; }
        get status() { return this.#status; }
        get paidAt() { return this.#paidAt; }
        get referenceId() { return this.#referenceId; }
        get userId() { return this.#userId; }
        get refundedAmount() { return this.#refundedAmount; }

        recordPayment() {
            if (this.#amount < 0) {
                this.#status = "Failed";
                return false;
            }
            this.#status = "Paid";
            return true;
        }

        recordRefund(refundAmount) {
            const amt = Number(refundAmount);
            if (this.#status !== "Paid" && this.#status !== "Partially Refunded") return false;
            if (Number.isNaN(amt) || amt <= 0 || this.#refundedAmount + amt > this.#amount + 0.001) return false;
            this.#refundedAmount += amt;
            if (this.#refundedAmount >= this.#amount - 0.001) {
                this.#refundedAmount = this.#amount;
                this.#status = "Refunded";
            } else {
                this.#status = "Partially Refunded";
            }
            return true;
        }

        toJSON() {
            return {
                transactionId: this.#transactionId,
                amount: this.#amount,
                paymentType: this.#paymentType,
                status: this.#status,
                paidAt: this.#paidAt,
                referenceId: this.#referenceId,
                userId: this.#userId,
                refundedAmount: this.#refundedAmount
            };
        }
    }

    SCPMS.PaymentTransaction = PaymentTransaction;
})(window.SCPMS = window.SCPMS || {});
