/**
 * @file ParkingPermit.js
 * @description Domain model for Student/Staff parking permits with state transitions.
 * @layer Model
 * @solid SRP (permit lifecycle only), LSP (substitutable for AccessPass)
 * @trace UC04, UC05, UC08, UC16, FR02, FR05, AT-04, AT-08
 *
 * Key public methods:
 * - renew(newExpiry)            : Extends expiry and transitions to "pending payment".
 * - markPendingPayment()        : Marks permit ready for hosted checkout.
 * - markIneligible()            : Marks permit ineligible after UC05 check.
 * - markCancelled()             : Cancels a pending-payment permit.
 * - activate()                  : Activates permit and generates digital QR token.
 * - validateForZone(zone, date) : Validates active date range and Faculty-Only access.
 */
(function (SCPMS) {
    "use strict";

    class ParkingPermit extends SCPMS.AccessPass {
        #permitTier;
        #facultyZoneAccess;
        #vehicleId;
        #ownerId;
        #plateNumber;

        constructor(passId, qrCode, validFrom, validUntil, status, permitTier, facultyZoneAccess, vehicleId, ownerId, plateNumber) {
            super(passId, qrCode, validFrom, validUntil, status);
            this.#permitTier = String(permitTier || "Semester").trim();
            this.#facultyZoneAccess = Boolean(facultyZoneAccess);
            this.#vehicleId = String(vehicleId || "").trim();
            this.#ownerId = String(ownerId || "").trim();
            this.#plateNumber = String(plateNumber || "").trim();
        }

        get passType() { return "ParkingPermit"; }
        get permitTier() { return this.#permitTier; }
        get facultyZoneAccess() { return this.#facultyZoneAccess; }
        get vehicleId() { return this.#vehicleId; }
        get ownerId() { return this.#ownerId; }
        get plateNumber() { return this.#plateNumber; }

        markIneligible() {
            this._setStatus("ineligible");
        }

        markPendingPayment() {
            this._setStatus("pending payment");
        }

        markCancelled() {
            if (this.status !== "pending payment") return false;
            this._setStatus("cancelled");
            return true;
        }

        activate() {
            this._setStatus("active");
            return this.generateQR();
        }

        renew(newExpiry) {
            if ((this.status !== "expired" && this.status !== "active") || !newExpiry) return false;
            this._setValidUntil(newExpiry);
            this._setStatus("pending payment");
            return true;
        }

        validateForZone(zone, currentDate) {
            if (!this.isValid(currentDate)) {
                return { allowed: false, reason: `Permit ${this.passId} is not active or expired.` };
            }
            if (zone && zone.isFacultyOnly && !this.#facultyZoneAccess) {
                return { allowed: false, reason: `Pass ${this.passId} is not authorized for ${zone.zoneName} (${zone.accessLabel}).` };
            }
            return { allowed: true, reason: "Authorized." };
        }

        getPassType() {
            return "ParkingPermit";
        }

        getAuthorizedPlate() {
            return this.#plateNumber;
        }

        allowsFacultyZone() {
            return this.#facultyZoneAccess;
        }

        toJSON() {
            return {
                ...super.toJSON(),
                passType: "ParkingPermit",
                permitTier: this.#permitTier,
                facultyZoneAccess: this.#facultyZoneAccess,
                vehicleId: this.#vehicleId,
                ownerId: this.#ownerId,
                plateNumber: this.#plateNumber
            };
        }
    }

    SCPMS.ParkingPermit = ParkingPermit;
})(window.SCPMS = window.SCPMS || {});
