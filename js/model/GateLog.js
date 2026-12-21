/**
 * @file GateLog.js
 * @description Domain model recording a gate entry/exit event and guard review workflow.
 * @layer Model
 * @solid SRP (access log audit record & manual override state)
 * @trace UC08, UC09, FR05, FR06, AT-08, AT-09, AT-10
 *
 * Key public methods:
 * - flagForManualReview()   : Flags event as Pending Guard Review.
 * - approveManualOverride() : Clears flag and records Manual Override Approved.
 * - denyManualOverride()    : Clears flag and records Manual Override Denied.
 * - setLatencyMs(ms)        : Stores measured NFR1 validation latency.
 * - isFlagged()             : Returns true when awaiting manual guard verification.
 */
(function (SCPMS) {
    "use strict";

    class GateLog {
        #logId;
        #timestamp;
        #capturedPlate;
        #confidenceScore;
        #decision;
        #flaggedForReview;
        #gateId;
        #zoneId;
        #passId;
        #direction;
        #latencyMs;
        #mode;

        constructor(logId, timestamp, capturedPlate, confidenceScore, decision, flaggedForReview, gateId, zoneId, passId, direction, latencyMs = 0, mode = "ANPR") {
            this.#logId = String(logId || "").trim();
            this.#timestamp = String(timestamp || "");
            this.#capturedPlate = String(capturedPlate || "");
            this.#confidenceScore = Number(confidenceScore) || 0;
            this.#decision = String(decision || "");
            this.#flaggedForReview = Boolean(flaggedForReview);
            this.#gateId = String(gateId || "");
            this.#zoneId = String(zoneId || "");
            this.#passId = String(passId || "");
            this.#direction = direction === "Exit" ? "Exit" : "Entry";
            this.#latencyMs = Number(latencyMs) || 0;
            this.#mode = mode || "ANPR";
        }

        get logId() { return this.#logId; }
        get timestamp() { return this.#timestamp; }
        get capturedPlate() { return this.#capturedPlate; }
        get confidenceScore() { return this.#confidenceScore; }
        get decision() { return this.#decision; }
        get flaggedForReview() { return this.#flaggedForReview; }
        get gateId() { return this.#gateId; }
        get zoneId() { return this.#zoneId; }
        get passId() { return this.#passId; }
        get direction() { return this.#direction; }
        get latencyMs() { return this.#latencyMs; }
        get mode() { return this.#mode; }

        flagForManualReview() {
            this.#flaggedForReview = true;
            this.#decision = "Pending Guard Review";
        }

        approveManualOverride() {
            this.#flaggedForReview = false;
            this.#decision = "Manual Override Approved";
        }

        denyManualOverride() {
            this.#flaggedForReview = false;
            this.#decision = "Manual Override Denied";
        }

        setLatencyMs(ms) {
            this.#latencyMs = Math.max(0, Number(ms) || 0);
        }

        isFlagged() {
            return this.#flaggedForReview;
        }

        toJSON() {
            return {
                logId: this.#logId,
                timestamp: this.#timestamp,
                capturedPlate: this.#capturedPlate,
                confidenceScore: this.#confidenceScore,
                decision: this.#decision,
                flaggedForReview: this.#flaggedForReview,
                gateId: this.#gateId,
                zoneId: this.#zoneId,
                passId: this.#passId,
                direction: this.#direction,
                latencyMs: this.#latencyMs,
                mode: this.#mode
            };
        }
    }

    SCPMS.GateLog = GateLog;
})(window.SCPMS = window.SCPMS || {});
