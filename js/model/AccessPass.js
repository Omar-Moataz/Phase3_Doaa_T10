/**
 * @file AccessPass.js
 * @description Abstract base class for digital campus access passes (ParkingPermit & VisitorPass).
 * @layer Model
 * @solid OCP (extensible pass types), LSP (controllers validate any AccessPass polymorphically)
 * @trace UC04–UC08, FR02, FR03, FR05, AT-04, AT-05, AT-06, AT-08
 *
 * Key public methods:
 * - isValid(currentDate)         : Checks active status and validity date range.
 * - validateForZone(zone, date)  : Abstract — validates pass authorization for a ParkingZone.
 * - deactivate()                 : Deactivates pass (e.g., SIS/HR inactive revocation).
 * - generateQR()                 : Generates a deterministic digital QR token.
 * - expireIfPast(currentDate)    : Marks active pass expired if currentDate > validUntil.
 * - getPassType()                : Abstract — returns subclass type name.
 * - getAuthorizedPlate()         : Abstract — returns authorized license plate.
 * - allowsFacultyZone()          : Abstract — indicates whether Faculty-Only zones are allowed.
 */
(function (SCPMS) {
    "use strict";

    class AccessPass {
        #passId;
        #qrCode;
        #validFrom;
        #validUntil;
        #status;

        constructor(passId, qrCode, validFrom, validUntil, status) {
            if (new.target === AccessPass) {
                throw new Error("AccessPass is an abstract class and cannot be instantiated directly.");
            }
            this.#passId = String(passId || "").trim();
            this.#qrCode = String(qrCode || "").trim();
            this.#validFrom = String(validFrom || "").trim();
            this.#validUntil = String(validUntil || "").trim();
            this.#status = String(status || "pending").trim();
        }

        get passId() { return this.#passId; }
        get qrCode() { return this.#qrCode; }
        get validFrom() { return this.#validFrom; }
        get validUntil() { return this.#validUntil; }
        get status() { return this.#status; }

        _setStatus(newStatus) {
            this.#status = String(newStatus || "").trim();
        }

        _setValidUntil(dateStr) {
            this.#validUntil = String(dateStr || "").trim();
        }

        generateQR() {
            this.#qrCode = `QR-${this.#passId}-${this.#validUntil}`;
            return this.#qrCode;
        }

        isValid(currentDate) {
            if (this.#status !== "active") return false;
            if (!currentDate) return false;
            return currentDate >= this.#validFrom && currentDate <= this.#validUntil;
        }

        expireIfPast(currentDate) {
            if (this.#status === "active" && currentDate > this.#validUntil) {
                this.#status = "expired";
                return true;
            }
            return false;
        }

        deactivate() {
            this.#status = "deactivated";
        }

        validateForZone(zone, currentDate) {
            throw new Error("AccessPass.validateForZone() must be overridden by a subclass.");
        }

        getPassType() {
            throw new Error("AccessPass.getPassType() must be overridden by a subclass.");
        }

        getAuthorizedPlate() {
            throw new Error("AccessPass.getAuthorizedPlate() must be overridden by a subclass.");
        }

        allowsFacultyZone() {
            throw new Error("AccessPass.allowsFacultyZone() must be overridden by a subclass.");
        }

        toJSON() {
            return {
                passId: this.#passId,
                qrCode: this.#qrCode,
                validFrom: this.#validFrom,
                validUntil: this.#validUntil,
                status: this.#status
            };
        }
    }

    SCPMS.AccessPass = AccessPass;
})(window.SCPMS = window.SCPMS || {});
