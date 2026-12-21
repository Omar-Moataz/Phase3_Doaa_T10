/**
 * @file FinanceStaff.js
 * @description Domain model for Finance Staff handling transactions and refunds (Stakeholder S6).
 * @layer Model
 * @solid SRP (finance staff identity & access rules), LSP (substitutable for User)
 * @trace UC17, UC20, FR10, NFR4, AT-15
 *
 * Key public methods:
 * - authenticate(credential) : Matches SSO ID or account ID when active.
 * - getRole()                : Returns "FinanceStaff".
 * - getDashboardTabs()       : Returns Finance & Refunds and Lot Availability tabs.
 */
(function (SCPMS) {
    "use strict";

    class FinanceStaff extends SCPMS.User {
        #ssoId;
        #department;
        #isActive;

        constructor(userId, fullName, email, phoneNumber, ssoId, department = "University Finance Office", isActive = true) {
            super(userId, fullName, email, phoneNumber);
            this.#ssoId = String(ssoId || userId).trim();
            this.#department = String(department || "University Finance Office").trim();
            this.#isActive = Boolean(isActive);
        }

        get classType() { return "FinanceStaff"; }
        get ssoId() { return this.#ssoId; }
        get department() { return this.#department; }
        get isActive() { return this.#isActive; }

        authenticate(credential) {
            const cred = String(credential || "").trim();
            return this.#isActive && (cred === this.#ssoId || cred === this.userId);
        }

        getDisplayId() {
            return this.#ssoId;
        }

        getRole() {
            return "FinanceStaff";
        }

        getDefaultView() {
            return "finance";
        }

        getDashboardTabs() {
            return [
                { id: "finance", label: "Finance & Refunds" },
                { id: "overview", label: "Lot Availability" }
            ];
        }

        toJSON() {
            return {
                ...super.toJSON(),
                classType: "FinanceStaff",
                ssoId: this.#ssoId,
                department: this.#department,
                isActive: this.#isActive
            };
        }
    }

    SCPMS.FinanceStaff = FinanceStaff;
})(window.SCPMS = window.SCPMS || {});
