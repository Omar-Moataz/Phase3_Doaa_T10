/**
 * @file EnforcementOfficer.js
 * @description Domain model for Campus Enforcement Officers and Gate Guards (S4).
 * @layer Model
 * @solid SRP (officer identity & citation precondition), LSP (substitutable for User)
 * @trace UC09, UC11, FR06, FR07, NFR4, AT-10, AT-11
 *
 * Key public methods:
 * - issueCitation(plate, type) : Validates required citation fields.
 * - authenticate(credential)   : Matches badge number or internal user ID.
 * - getRole()                  : Returns "EnforcementOfficer".
 * - getDashboardTabs(counts)   : Returns Enforcement, Lot Availability, and Gate Console tabs.
 */
(function (SCPMS) {
    "use strict";

    class EnforcementOfficer extends SCPMS.User {
        #badgeNumber;
        #assignedZoneId;

        constructor(userId, fullName, email, phoneNumber, badgeNumber, assignedZoneId) {
            super(userId, fullName, email, phoneNumber);
            this.#badgeNumber = String(badgeNumber || userId).trim();
            this.#assignedZoneId = String(assignedZoneId || "Z1").trim();
        }

        get classType() { return "EnforcementOfficer"; }
        get badgeNumber() { return this.#badgeNumber; }
        get assignedZoneId() { return this.#assignedZoneId; }

        authenticate(credential) {
            const cred = String(credential || "").trim();
            return Boolean(cred) && (cred === this.#badgeNumber || cred === this.userId);
        }

        issueCitation(plateNumber, violationType) {
            return Boolean(String(plateNumber || "").trim()) && Boolean(String(violationType || "").trim());
        }

        getDisplayId() {
            return this.#badgeNumber;
        }

        getRole() {
            return "EnforcementOfficer";
        }

        getDefaultView() {
            return "enforcement";
        }

        getDashboardTabs(counts = {}) {
            return [
                { id: "enforcement", label: "Enforcement", badge: counts.flaggedCount || 0 },
                { id: "overview", label: "Lot Availability" },
                { id: "gateConsole", label: "Gate Console", badge: 0 }
            ];
        }

        toJSON() {
            return {
                ...super.toJSON(),
                classType: "EnforcementOfficer",
                badgeNumber: this.#badgeNumber,
                assignedZoneId: this.#assignedZoneId
            };
        }
    }

    SCPMS.EnforcementOfficer = EnforcementOfficer;
})(window.SCPMS = window.SCPMS || {});
