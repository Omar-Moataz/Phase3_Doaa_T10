/**
 * @file UniversityMember.js
 * @description Domain model for Students (S1) and Faculty/Staff Hosts (S2, S8).
 * @layer Model
 * @solid SRP (member lifecycle & rules), LSP (substitutable for User), OCP
 * @trace UC01, UC02, UC04, UC07, FR01–FR03, NFR5, AT-01, AT-02
 *
 * Key public methods:
 * - isActiveMember()          : Checks whether SIS/HR status is Active.
 * - deactivateAccount()       : Marks account Inactive (SIS/HR revocation).
 * - reactivateAccount()       : Restores account to Active status.
 * - registerVehicle(p, t)     : Domain precondition check for registering a vehicle.
 * - applyForPermit(vId, tier) : Domain precondition check for permit application.
 * - sponsorVisitorPass(pId)   : Validates Staff host sponsorship eligibility.
 * - getRole()                 : Returns "Student" or "Staff".
 * - getDashboardTabs(counts)  : Returns RBAC-filtered tabs (no admin/test tools).
 */
(function (SCPMS) {
    "use strict";

    class UniversityMember extends SCPMS.User {
        #ssoId;
        #memberType;
        #faculty;
        #sisStatus;

        constructor(userId, fullName, email, phoneNumber, ssoId, memberType, faculty, isActive = true) {
            super(userId, fullName, email, phoneNumber);
            this.#ssoId = String(ssoId || "").trim();
            this.#memberType = memberType === "Staff" ? "Staff" : "Student";
            this.#faculty = String(faculty || "General Faculty").trim();
            this.#sisStatus = (isActive === true || isActive === "Active") ? "Active" : "Inactive";
        }

        get classType() { return "UniversityMember"; }
        get ssoId() { return this.#ssoId; }
        get memberType() { return this.#memberType; }
        get faculty() { return this.#faculty; }
        get department() { return this.#faculty; }
        get sisStatus() { return this.#sisStatus; }
        get isActive() { return this.#sisStatus === "Active"; }

        isActiveMember() {
            return this.#sisStatus === "Active";
        }

        deactivateAccount() {
            this.#sisStatus = "Inactive";
        }

        reactivateAccount() {
            this.#sisStatus = "Active";
        }

        authenticate(credential) {
            const cred = String(credential || "").trim();
            return this.isActiveMember() && (cred === this.#ssoId || cred === this.userId);
        }

        registerVehicle(plateNumber, vehicleType) {
            return this.isActiveMember() && Boolean(plateNumber) && Boolean(vehicleType);
        }

        applyForPermit(vehicleId, permitTier) {
            return this.isActiveMember() && Boolean(vehicleId) && Boolean(permitTier);
        }

        sponsorVisitorPass(passId) {
            return this.isActiveMember() && this.#memberType === "Staff" && Boolean(passId);
        }

        payFine(citationId) {
            return Boolean(citationId);
        }

        submitAppeal(citationId, reason) {
            return Boolean(citationId) && Boolean(String(reason || "").trim());
        }

        getDisplayId() {
            return this.#ssoId || this.userId;
        }

        getRole() {
            return this.#memberType;
        }

        getDefaultView() {
            return "overview";
        }

        getDashboardTabs() {
            const tabs = [
                { id: "overview", label: "Overview" },
                { id: "vehicles", label: "Vehicles & Permits" }
            ];
            if (this.#memberType === "Staff") {
                tabs.push({ id: "visitors", label: "Visitor Passes" });
            }
            tabs.push({ id: "citations", label: "Citations & Appeals" });
            return tabs;
        }

        toJSON() {
            return {
                ...super.toJSON(),
                classType: "UniversityMember",
                ssoId: this.#ssoId,
                memberType: this.#memberType,
                faculty: this.#faculty,
                sisStatus: this.#sisStatus,
                isActive: this.isActive
            };
        }
    }

    SCPMS.UniversityMember = UniversityMember;
})(window.SCPMS = window.SCPMS || {});
