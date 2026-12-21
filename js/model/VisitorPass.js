/**
 * @file VisitorPass.js
 * @description Domain model for temporary visitor parking passes (self-registered or sponsored).
 * @layer Model
 * @solid SRP (visitor pass state), LSP (substitutable for AccessPass)
 * @trace UC06, UC07, UC08, FR03, FR05, AT-05, AT-06
 *
 * Key public methods:
 * - approveByHost(hostMemberId) : Marks pass host-sponsored, activates it, and issues QR.
 * - validateForZone(zone, date) : Validates active date range and denies Faculty-Only zones.
 * - getPassType()               : Returns "VisitorPass".
 * - getAuthorizedPlate()        : Returns temporary visitor plate.
 * - allowsFacultyZone()         : Returns false (visitors cannot enter Faculty-Only zones).
 */
(function (SCPMS) {
    "use strict";

    class VisitorPass extends SCPMS.AccessPass {
        #temporaryPlate;
        #isSponsored;
        #visitorId;
        #hostMemberId;
        #visitPurpose;

        constructor(passId, qrCode, validFrom, validUntil, status, temporaryPlate, isSponsored, visitorId, hostMemberId = "", visitPurpose = "Campus Visit") {
            super(passId, qrCode, validFrom, validUntil, status);
            this.#temporaryPlate = String(temporaryPlate || "").trim();
            this.#isSponsored = Boolean(isSponsored);
            this.#visitorId = String(visitorId || "").trim();
            this.#hostMemberId = String(hostMemberId || "").trim();
            this.#visitPurpose = String(visitPurpose || "Campus Visit").trim();
        }

        get passType() { return "VisitorPass"; }
        get temporaryPlate() { return this.#temporaryPlate; }
        get isSponsored() { return this.#isSponsored; }
        get visitorId() { return this.#visitorId; }
        get hostMemberId() { return this.#hostMemberId; }
        get visitPurpose() { return this.#visitPurpose; }

        approveByHost(hostMemberId) {
            this.#isSponsored = true;
            this.#hostMemberId = String(hostMemberId || "").trim();
            this._setStatus("active");
            return this.generateQR();
        }

        validateForZone(zone, currentDate) {
            if (!this.isValid(currentDate)) {
                return { allowed: false, reason: `Visitor pass ${this.passId} is not active or expired.` };
            }
            if (zone && zone.isFacultyOnly) {
                return { allowed: false, reason: `Visitor pass ${this.passId} is not authorized for ${zone.zoneName} (${zone.accessLabel}).` };
            }
            return { allowed: true, reason: "Authorized." };
        }

        getPassType() {
            return "VisitorPass";
        }

        getAuthorizedPlate() {
            return this.#temporaryPlate;
        }

        allowsFacultyZone() {
            return false;
        }

        toJSON() {
            return {
                ...super.toJSON(),
                passType: "VisitorPass",
                temporaryPlate: this.#temporaryPlate,
                isSponsored: this.#isSponsored,
                visitorId: this.#visitorId,
                hostMemberId: this.#hostMemberId,
                visitPurpose: this.#visitPurpose
            };
        }
    }

    SCPMS.VisitorPass = VisitorPass;
})(window.SCPMS = window.SCPMS || {});
