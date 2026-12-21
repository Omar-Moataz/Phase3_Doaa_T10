/**
 * @file ParkingAdministrator.js
 * @description Domain model for Parking Administrators managing policies and approvals (S5).
 * @layer Model
 * @solid SRP (admin identity & domain preconditions), LSP (substitutable for User)
 * @trace UC03, UC10, UC19, UC20, FR11, NFR4, AT-16, AT-17
 *
 * Key public methods:
 * - approveVehicle(vId, ok)       : Validates vehicle approval parameters.
 * - configureZoneCapacity(z, cap) : Validates non-negative zone capacity configuration.
 * - authenticate(credential)      : Matches loginId or internal userId.
 * - getRole()                     : Returns "ParkingAdministrator".
 * - getDashboardTabs(counts)      : Returns full Admin, Gate Console, NFR & System Tests tabs.
 */
(function (SCPMS) {
    "use strict";

    class ParkingAdministrator extends SCPMS.User {
        #loginId;
        #adminLevel;

        constructor(userId, fullName, email, phoneNumber, loginId, adminLevel = "Standard") {
            super(userId, fullName, email, phoneNumber);
            this.#loginId = String(loginId || userId).trim();
            this.#adminLevel = String(adminLevel || "Standard").trim();
        }

        get classType() { return "ParkingAdministrator"; }
        get loginId() { return this.#loginId; }
        get adminLevel() { return this.#adminLevel; }

        authenticate(credential) {
            const cred = String(credential || "").trim();
            return Boolean(cred) && (cred === this.#loginId || cred === this.userId);
        }

        approveVehicle(vehicleId, approved) {
            return Boolean(vehicleId) && typeof approved === "boolean";
        }

        configureZoneCapacity(zoneId, capacity) {
            return Boolean(zoneId) && Number(capacity) >= 0;
        }

        getDisplayId() {
            return this.#loginId;
        }

        getRole() {
            return "ParkingAdministrator";
        }

        getDefaultView() {
            return "admin";
        }

        getDashboardTabs(counts = {}) {
            return [
                { id: "admin", label: "Admin & Policies", badge: counts.pendingVehCount || 0 },
                { id: "overview", label: "Lot Availability" },
                { id: "gateConsole", label: "Gate Console", badge: counts.flaggedCount || 0 },
                { id: "nfr", label: "NFR & Security" },
                { id: "tests", label: "System Tests" }
            ];
        }

        toJSON() {
            return {
                ...super.toJSON(),
                classType: "ParkingAdministrator",
                loginId: this.#loginId,
                adminLevel: this.#adminLevel
            };
        }
    }

    SCPMS.ParkingAdministrator = ParkingAdministrator;
})(window.SCPMS = window.SCPMS || {});
