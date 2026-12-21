/**
 * @file Appeal.js
 * @description Domain model representing a citation appeal and supervisor adjudication.
 * @layer Model
 * @solid SRP (appeal record and decision transition only)
 * @trace UC13, UC15, FR08, FR09, AT-12, AT-13
 *
 * Key public methods:
 * - isPending()                                     : Returns true if awaiting supervisor decision.
 * - submitDecision(supervisorId, decision, justif.) : Records official adjudication with justification.
 * - toJSON()                                        : Serializes private fields for JSON persistence.
 */
(function (SCPMS) {
    "use strict";

    class Appeal {
        #appealId;
        #submittedAt;
        #reason;
        #decision;
        #reviewerJustification;
        #citationId;
        #reviewerId;

        constructor(appealId, submittedAt, reason, decision, reviewerJustification, citationId, reviewerId = "") {
            this.#appealId = String(appealId || "").trim();
            this.#submittedAt = String(submittedAt || "");
            this.#reason = String(reason || "").trim();
            this.#decision = String(decision || "Pending").trim();
            this.#reviewerJustification = String(reviewerJustification || "").trim();
            this.#citationId = String(citationId || "").trim();
            this.#reviewerId = String(reviewerId || "").trim();
        }

        get appealId() { return this.#appealId; }
        get submittedAt() { return this.#submittedAt; }
        get reason() { return this.#reason; }
        get decision() { return this.#decision; }
        get reviewerJustification() { return this.#reviewerJustification; }
        get citationId() { return this.#citationId; }
        get reviewerId() { return this.#reviewerId; }

        isPending() {
            return this.#decision === "Pending";
        }

        submitDecision(supervisorId, decision, justification) {
            const justText = String(justification || "").trim();
            if (!this.isPending() || !supervisorId || !decision || !justText) return false;
            this.#reviewerId = String(supervisorId).trim();
            this.#decision = String(decision).trim();
            this.#reviewerJustification = justText;
            return true;
        }

        toJSON() {
            return {
                appealId: this.#appealId,
                submittedAt: this.#submittedAt,
                reason: this.#reason,
                decision: this.#decision,
                reviewerJustification: this.#reviewerJustification,
                citationId: this.#citationId,
                reviewerId: this.#reviewerId
            };
        }
    }

    SCPMS.Appeal = Appeal;
})(window.SCPMS = window.SCPMS || {});
