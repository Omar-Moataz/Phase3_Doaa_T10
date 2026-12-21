/**
 * @file AuthController.js
 * @description Controller handling SSO authentication, visitor single-use tokens, account creation, and SIS/HR status toggles.
 * @layer Controller
 * @solid SRP (authentication & account lifecycle only), DIP (depends on IStorage abstraction), LSP (polymorphic User.authenticate)
 * @trace UC01, FR01, NFR4, NFR5, Integration X5, AT-01, AT-02, AT-03
 *
 * Key public methods:
 * - loginSSO(ssoId)                          : Authenticates any university role via polymorphic User.authenticate().
 * - loginVisitorToken(token, consumeToken)   : Validates & consumes single-use visitor link tokens.
 * - createAccount(payload)                   : Creates a new account for any of the 7 system roles.
 * - toggleSisHrStatus(ssoId)                 : Simulates SIS/HR Active/Inactive toggle and revokes active permits.
 * - updateProfileContact(user, email, phone) : Updates user contact details and persists to storage.
 * - logout()                                 : Returns clean signed-out status response.
 */
(function (SCPMS) {
    "use strict";

    class AuthController {
        #store;
        #storage;
        #notifier;

        constructor(store, storage, notifier) {
            this.#store = store;
            this.#storage = storage;
            this.#notifier = notifier;
        }

        loginSSO(ssoId) {
            const id = String(ssoId || "").trim();
            const user = this.#store.findUserByLoginId(id);
            if (!user) {
                return { ok: false, message: `Invalid University SSO ID "${id}". Check Demo Accounts or create a new account.` };
            }

            if (user instanceof SCPMS.UniversityMember && !user.isActiveMember()) {
                this.#store.deactivateMemberPermits(user.userId);
                return {
                    ok: false,
                    message: `Access DENIED: Account "${user.fullName}" is INACTIVE in University SIS/HR (AT-02).`
                };
            }

            if (!user.authenticate(id)) {
                return { ok: false, message: `Access DENIED: Account "${user.fullName}" is inactive or credentials are invalid.` };
            }

            return {
                ok: true,
                user,
                roleType: user.getRole(),
                message: `SSO Authenticated: ${user.fullName} (${user.getRole()})`
            };
        }

        loginVisitorToken(token, consumeToken = true) {
            const cleanToken = String(token || "").trim();
            const visitor = this.#store.findVisitorByToken(cleanToken);
            const today = this.#store.getCurrentDate();

            if (!visitor || !visitor.authenticate(cleanToken, today)) {
                if (visitor && visitor.tokenUsed) {
                    return { ok: false, message: "This one-time visitor link has already been used (AT-03). Request a new link." };
                }
                return { ok: false, message: "Invalid or expired one-time visitor link token (AT-03)." };
            }

            if (consumeToken) {
                visitor.consumeToken();
                this.#storage.saveAll();
            }

            return {
                ok: true,
                user: visitor,
                roleType: visitor.getRole(),
                message: `One-Time Token Verified: ${visitor.fullName} (${visitor.getRole()})`
            };
        }

        createAccount({ role, fullName, email, phoneNumber, loginId, department, shift, adminLevel, assignedZone }) {
            const name = String(fullName || "").trim();
            const mail = String(email || "").trim();
            const phone = String(phoneNumber || "").trim() || "01000000000";
            const id = String(loginId || "").trim();

            if (!name || !mail) {
                return { ok: false, message: "Full name and email address are required." };
            }

            if (role !== "Visitor") {
                if (!id) return { ok: false, message: "SSO / Login ID is required for university accounts." };
                if (this.#store.findUserByLoginId(id)) {
                    return { ok: false, message: `Account ID "${id}" already exists. Choose a different ID.` };
                }
            }

            const today = this.#store.getCurrentDate();
            let createdUser = null;
            let credential = id;

            if (role === "Student" || role === "Staff") {
                const uid = this.#store.generateId("U", this.#store.users, "userId");
                createdUser = new SCPMS.UniversityMember(uid, name, mail, phone, id, role, String(department || "").trim() || "General Faculty", true);
            } else if (role === "Visitor") {
                const uid = this.#store.generateId("U", this.#store.users, "userId");
                const token = `VIS-${Math.floor(1000 + Math.random() * 9000)}-${this.#store.users.length + 1}`;
                const expiry = this.#store.addDaysToDate(today, 7);
                createdUser = new SCPMS.Visitor(uid, name, mail, phone, token, expiry, false);
                credential = token;
                this.#notifier.sendNotification(mail, "Email/SMS", "Visitor Link Issued", `One-time visitor token issued: ${token} (valid until ${expiry}).`);
            } else if (role === "EnforcementOfficer") {
                const uid = this.#store.generateId("U", this.#store.users, "userId");
                createdUser = new SCPMS.EnforcementOfficer(uid, name, mail, phone, id, assignedZone || "Z1");
            } else if (role === "SecuritySupervisor") {
                const uid = this.#store.generateId("U", this.#store.users, "userId");
                createdUser = new SCPMS.SecuritySupervisor(uid, name, mail, phone, id, shift || "Morning");
            } else if (role === "ParkingAdministrator") {
                const uid = this.#store.generateId("U", this.#store.users, "userId");
                createdUser = new SCPMS.ParkingAdministrator(uid, name, mail, phone, id, adminLevel || "Standard");
            } else if (role === "FinanceStaff") {
                const fid = this.#store.generateId("F", this.#store.users, "userId");
                createdUser = new SCPMS.FinanceStaff(fid, name, mail, phone, id, String(department || "").trim() || "University Finance Office", true);
            } else {
                return { ok: false, message: "Unsupported account role." };
            }

            this.#store.users.push(createdUser);
            this.#storage.saveAll();

            return {
                ok: true,
                user: createdUser,
                roleType: createdUser.getRole(),
                credential,
                message: role === "Visitor"
                    ? `Visitor account created for ${name}. Single-use token: ${credential}`
                    : `${role} account created for ${name}. Sign in with SSO ID: ${credential}`
            };
        }

        toggleSisHrStatus(ssoId) {
            const member = this.#store.findMemberBySsoId(ssoId);
            if (!member) return { ok: false, message: "University member not found." };

            let notif = null;
            if (member.isActiveMember()) {
                member.deactivateAccount();
                this.#store.deactivateMemberPermits(member.userId);
                notif = this.#notifier.sendNotification(
                    member.email,
                    "Email/SMS",
                    "SIS/HR Deactivation",
                    "Your university status changed to inactive; active parking permits have been deactivated."
                );
                this.#storage.saveAll();
                return {
                    ok: true,
                    message: `${member.fullName} marked INACTIVE in SIS/HR. All active permits deactivated.`,
                    notification: notif
                };
            }

            member.reactivateAccount();
            this.#storage.saveAll();
            return { ok: true, message: `${member.fullName} marked ACTIVE in SIS/HR.` };
        }

        updateProfileContact(user, email, phone) {
            if (!user || !user.updateContactInfo(email, phone)) {
                return { ok: false, message: "Email and phone number are required." };
            }
            this.#storage.saveAll();
            return { ok: true, message: `Contact information updated (${user.email} / ${user.phoneNumber}).` };
        }

        logout() {
            return { ok: true, message: "Signed out of your Cairo University session." };
        }
    }

    SCPMS.AuthController = AuthController;
})(window.SCPMS = window.SCPMS || {});
