/**
 * @file User.js
 * @description Abstract base domain class representing any authenticated SCPMS actor.
 * @layer Model
 * @solid SRP (user identity state only), OCP (extensible via subclasses), LSP (base contract for all roles)
 * @trace UC01, FR01, NFR4, NFR5
 *
 * Key public methods:
 * - authenticate(credential) : Verifies whether a login credential matches this user.
 * - updateContactInfo(e, p)  : Validates and updates email and phone number.
 * - getRole()                : Abstract — returns role label string.
 * - getDashboardTabs(counts) : Abstract — returns RBAC-permitted nav tab definitions.
 * - getDefaultView()         : Abstract — returns initial view ID after login.
 * - getDisplayId()           : Returns user-facing identifier shown in header.
 * - toJSON()                 : Serializes private fields for JSON persistence.
 */
(function (SCPMS) {
    "use strict";

    class User {
        #userId;
        #fullName;
        #email;
        #phoneNumber;

        constructor(userId, fullName, email, phoneNumber) {
            if (new.target === User) {
                throw new Error("User is an abstract class and cannot be instantiated directly.");
            }
            this.#userId = String(userId || "").trim();
            this.#fullName = String(fullName || "").trim();
            this.#email = String(email || "").trim();
            this.#phoneNumber = String(phoneNumber || "").trim();
        }

        get userId() { return this.#userId; }
        get fullName() { return this.#fullName; }
        get email() { return this.#email; }
        get phoneNumber() { return this.#phoneNumber; }

        authenticate(credential) {
            const cred = String(credential || "").trim();
            return Boolean(cred) && cred === this.#userId;
        }

        updateContactInfo(email, phone) {
            const mail = String(email || "").trim();
            const ph = String(phone || "").trim();
            if (!mail || !ph) return false;
            this.#email = mail;
            this.#phoneNumber = ph;
            return true;
        }

        getDisplayId() {
            return this.#userId;
        }

        getRole() {
            throw new Error("User.getRole() must be overridden by a subclass.");
        }

        getDashboardTabs(counts) {
            throw new Error("User.getDashboardTabs() must be overridden by a subclass.");
        }

        getDefaultView() {
            throw new Error("User.getDefaultView() must be overridden by a subclass.");
        }

        toJSON() {
            return {
                userId: this.#userId,
                fullName: this.#fullName,
                email: this.#email,
                phoneNumber: this.#phoneNumber
            };
        }
    }

    SCPMS.User = User;
})(window.SCPMS = window.SCPMS || {});
