/**
 * @file Gate.js
 * @description Domain model representing a physical campus barrier gate with ANPR/QR hardware state.
 * @layer Model
 * @solid SRP (gate hardware state and threshold check only)
 * @trace UC08, UC09, FR05, FR06, NFR2, Constraint C5, AT-08, AT-09, AT-10
 *
 * Key public methods:
 * - openBarrier()                  : Opens the gate barrier arm.
 * - closeBarrier()                 : Closes/locks the gate barrier arm.
 * - setOfflineMode(isOffline)      : Switches gate between Online and Offline guard fallback.
 * - isOperational()                : Returns true when gate hardware is online.
 * - verifyPlate(plate, confidence) : Checks plate presence and ANPR confidence >= threshold.
 * - verifyQR(qrCode)               : Checks gate online status and non-empty QR token.
 * - setConfidenceThreshold(pct)    : Updates prospective ANPR confidence threshold (0–100%).
 */
(function (SCPMS) {
    "use strict";

    class Gate {
        #gateId;
        #locationName;
        #direction;
        #isOnline;
        #confidenceThreshold;
        #zoneId;
        #barrierOpen;

        constructor(gateId, locationName, direction, isOnline, confidenceThreshold, zoneId) {
            this.#gateId = String(gateId || "").trim();
            this.#locationName = String(locationName || "").trim();
            this.#direction = direction === "Exit" ? "Exit" : "Entry";
            this.#isOnline = Boolean(isOnline);
            this.#confidenceThreshold = Number(confidenceThreshold);
            this.#zoneId = String(zoneId || "").trim();
            this.#barrierOpen = false;
        }

        get gateId() { return this.#gateId; }
        get locationName() { return this.#locationName; }
        get direction() { return this.#direction; }
        get isOnline() { return this.#isOnline; }
        get confidenceThreshold() { return this.#confidenceThreshold; }
        get zoneId() { return this.#zoneId; }
        get barrierOpen() { return this.#barrierOpen; }

        openBarrier() {
            this.#barrierOpen = true;
        }

        closeBarrier() {
            this.#barrierOpen = false;
        }

        setOfflineMode(isOffline) {
            this.#isOnline = !Boolean(isOffline);
        }

        isOperational() {
            return this.#isOnline;
        }

        setConfidenceThreshold(threshold) {
            const num = Number(threshold);
            if (Number.isNaN(num) || num < 0 || num > 100) return false;
            this.#confidenceThreshold = num;
            return true;
        }

        verifyPlate(plateNumber, confidence) {
            return this.#isOnline && Boolean(plateNumber) && Number(confidence) >= this.#confidenceThreshold;
        }

        verifyQR(qrCode) {
            return this.#isOnline && Boolean(String(qrCode || "").trim());
        }

        toJSON() {
            return {
                gateId: this.#gateId,
                locationName: this.#locationName,
                direction: this.#direction,
                isOnline: this.#isOnline,
                confidenceThreshold: this.#confidenceThreshold,
                zoneId: this.#zoneId
            };
        }
    }

    SCPMS.Gate = Gate;
})(window.SCPMS = window.SCPMS || {});
