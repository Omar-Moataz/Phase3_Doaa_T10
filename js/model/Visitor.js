/**
 * @file Visitor.js
 * @description Domain model for External Visitors (S3) authenticating via single-use token.
 * @layer Model
 * @solid SRP (visitor token lifecycle), LSP (substitutable for User)
 * @trace UC01, UC06, FR01, FR03, NFR5, NFR6, AT-03, AT-06
 *
 * Key public methods:
 * - validateOneTimeToken(date) : Returns true if token is non-empty, unused, and unexpired.
 * - consumeToken()             : Permanently marks the single-use token as consumed.
 * - authenticate(token, date)  : Verifies token match and validity.
 * - requestPass(plateNumber)   : Precondition check for requesting a temporary pass.
 * - getRole()                  : Returns "Visitor".
 * - getDashboardTabs()         : Returns RBAC-filtered visitor tabs.
 */
(function (SCPMS) {
    "use strict";

    class Visitor extends SCPMS.User {
        #oneTimeToken;
        #tokenExpiresAt;
        #tokenUsed;

        constructor(userId, fullName, email, phoneNumber, oneTimeToken, tokenExpiresAt, tokenUsed = false) {
            super(userId, fullName, email, phoneNumber);
            this.#oneTimeToken = String(oneTimeToken || "").trim();
            this.#tokenExpiresAt = String(tokenExpiresAt || "").trim();
            this.#tokenUsed = Boolean(tokenUsed);
        }

        get classType() { return "Visitor"; }
        get oneTimeToken() { return this.#oneTimeToken; }
        get tokenExpiresAt() { return this.#tokenExpiresAt; }
        get tokenUsed() { return this.#tokenUsed; }

        validateOneTimeToken(currentDate) {
            return (
                Boolean(this.#oneTimeToken) &&
                Boolean(this.#tokenExpiresAt) &&
                !this.#tokenUsed &&
                Boolean(currentDate) &&
                currentDate <= this.#tokenExpiresAt
            );
        }

        consumeToken() {
            this.#tokenUsed = true;
        }

        authenticate(credential, currentDate) {
            const cred = String(credential || "").trim();
            return cred === this.#oneTimeToken && this.validateOneTimeToken(currentDate);
        }

        requestPass(plateNumber) {
            return Boolean(String(plateNumber || "").trim());
        }

        payFine(citationId) {
            return Boolean(citationId);
        }

        submitAppeal(citationId, reason) {
            return Boolean(citationId) && Boolean(String(reason || "").trim());
        }

        getDisplayId() {
            return this.#oneTimeToken || this.userId;
        }

        getRole() {
            return "Visitor";
        }

        getDefaultView() {
            return "overview";
        }

        getDashboardTabs() {
            return [
                { id: "overview", label: "Overview" },
                { id: "visitors", label: "Visitor Passes" },
                { id: "citations", label: "Citations & Appeals" }
            ];
        }

        toJSON() {
            return {
                ...super.toJSON(),
                classType: "Visitor",
                oneTimeToken: this.#oneTimeToken,
                tokenExpiresAt: this.#tokenExpiresAt,
                tokenUsed: this.#tokenUsed
            };
        }
    }

    SCPMS.Visitor = Visitor;
})(window.SCPMS = window.SCPMS || {});
