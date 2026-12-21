/**
 * @file SecuritySupervisor.js
 * @description Domain model for Security Supervisors reviewing citation appeals (S7).
 * @layer Model
 * @solid SRP (supervisor identity & appeal precondition), LSP (substitutable for User)
 * @trace UC15, FR09, NFR4, AT-13
 *
 * Key public methods:
 * - reviewAppeal(id, dec, amt) : Validates appeal adjudication parameters.
 * - authenticate(credential)   : Matches supervisorCode or internal userId.
 * - getRole()                  : Returns "SecuritySupervisor".
 * - getDashboardTabs(counts)   : Returns Appeals Review and Lot Availability tabs.
 */
(function (SCPMS) {
    "use strict";

    class SecuritySupervisor extends SCPMS.User {
        #supervisorCode;
        #shift;

        constructor(userId, fullName, email, phoneNumber, supervisorCode, shift = "Morning") {
            super(userId, fullName, email, phoneNumber);
            this.#supervisorCode = String(supervisorCode || userId).trim();
            this.#shift = String(shift || "Morning").trim();
        }

        get classType() { return "SecuritySupervisor"; }
        get supervisorCode() { return this.#supervisorCode; }
        get shift() { return this.#shift; }

        authenticate(credential) {
            const cred = String(credential || "").trim();
            return Boolean(cred) && (cred === this.#supervisorCode || cred === this.userId);
        }

        reviewAppeal(appealId, decision, adjustedFine) {
            return Boolean(appealId) && Boolean(decision) && Number(adjustedFine) >= 0;
        }

        getDisplayId() {
            return this.#supervisorCode;
        }

        getRole() {
            return "SecuritySupervisor";
        }

        getDefaultView() {
            return "appeals";
        }

        getDashboardTabs(counts = {}) {
            return [
                { id: "appeals", label: "Appeals Review", badge: counts.pendingAppealCount || 0 },
                { id: "overview", label: "Lot Availability" }
            ];
        }

        toJSON() {
            return {
                ...super.toJSON(),
                classType: "SecuritySupervisor",
                supervisorCode: this.#supervisorCode,
                shift: this.#shift
            };
        }
    }

    SCPMS.SecuritySupervisor = SecuritySupervisor;
})(window.SCPMS = window.SCPMS || {});
