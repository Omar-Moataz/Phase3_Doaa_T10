/**
 * @file AuthView.js
 * @description Renders Sign-In screen (University SSO & Visitor Token tabs), Demo Accounts table, and Create Account modal.
 * @layer View
 * @solid SRP (authentication screen UI only — delegates logic to AuthController)
 * @trace UC01, FR01, NFR5, AT-01, AT-02, AT-03
 *
 * Key public methods:
 * - render(root)             : Renders Sign-In page and attaches form/tab listeners.
 * - openCreateAccountModal() : Opens dynamic account creation modal for all 7 roles.
 */
(function (SCPMS) {
    "use strict";

    class AuthView {
        #authCtrl;
        #ui;
        #app;
        #authTab = "sso";

        constructor(authCtrl, ui, app) {
            this.#authCtrl = authCtrl;
            this.#ui = ui;
            this.#app = app;
        }

        render(root) {
            const demoRows = [
                { role: "Student", id: "stu101", type: "sso" },
                { role: "Staff", id: "stf201", type: "sso" },
                { role: "Officer", id: "off301", type: "sso" },
                { role: "Supervisor", id: "sup401", type: "sso" },
                { role: "Admin", id: "adm501", type: "sso" },
                { role: "Finance", id: "fin601", type: "sso" },
                { role: "Inactive Student", id: "stu999", type: "sso" },
                { role: "Visitor Token", id: "VIS-TOKEN-01", type: "visitor" }
            ];

            root.innerHTML = `
                <div class="signin-wrapper">
                    <div class="signin-grid">
                        <div class="card" style="margin-bottom:0; padding:26px 28px;">
                            <h1 class="page-title" style="font-size:26px; margin-bottom:14px;">Sign in to Campus Parking</h1>

                            <div class="underline-tabs">
                                <button class="underline-tab ${this.#authTab === "sso" ? "active" : ""}" id="tabSso" type="button">University SSO</button>
                                <button class="underline-tab ${this.#authTab === "visitor" ? "active" : ""}" id="tabVisitor" type="button">Visitor One-Time Link</button>
                            </div>

                            ${this.#authTab === "sso" ? `
                                <form id="ssoLoginForm">
                                    <div class="form-group">
                                        <label class="form-label" for="ssoIdInput">University SSO ID</label>
                                        <input class="form-control mono" id="ssoIdInput" placeholder="stu101" value="stu101" required>
                                    </div>
                                    <button class="btn btn-primary btn-full" type="submit">Sign in</button>
                                </form>
                            ` : `
                                <form id="visitorLoginForm">
                                    <div class="form-group">
                                        <label class="form-label" for="visitorTokenInput">One-Time SMS / Email Token</label>
                                        <input class="form-control mono" id="visitorTokenInput" placeholder="VIS-TOKEN-01" required>
                                        <div class="sample-links">
                                            <span>Samples:</span>
                                            <button type="button" class="text-link" data-fill-id="visitorTokenInput" data-fill-val="VIS-TOKEN-01">VIS-TOKEN-01</button>
                                            <span>|</span>
                                            <button type="button" class="text-link" data-fill-id="visitorTokenInput" data-fill-val="EXPIRED-999">EXPIRED-999</button>
                                        </div>
                                    </div>
                                    <button class="btn btn-primary btn-full" type="submit">Verify Link &amp; Sign in</button>
                                </form>
                            `}

                            <div style="text-align:center; margin-top:16px;">
                                <button class="text-link" id="openCreateAccountBtn" type="button">+ Create a new account</button>
                            </div>
                            <p class="small muted" style="text-align:center; margin-top:10px;">No local passwords stored (SAML 2.0 / OpenID Connect &mdash; NFR5).</p>
                        </div>

                        <div class="card" style="margin-bottom:0; padding:26px 28px;">
                            <h2 class="card-title" style="font-size:21px; margin-bottom:12px;">Demo Accounts (Phase 3 Evaluation)</h2>
                            <div class="table-wrap">
                                <table class="ruled">
                                    <thead>
                                        <tr>
                                            <th>Role</th>
                                            <th>Account ID</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${demoRows.map((d) => `
                                            <tr>
                                                <td>${this.#ui.esc(d.role)}</td>
                                                <td class="mono">${this.#ui.esc(d.id)}</td>
                                                <td>
                                                    <button class="text-link" type="button" data-demo-fill="${this.#ui.esc(d.id)}" data-demo-type="${d.type}">Fill</button>
                                                </td>
                                            </tr>
                                        `).join("")}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            document.getElementById("tabSso").addEventListener("click", () => { this.#authTab = "sso"; this.#app.render(); });
            document.getElementById("tabVisitor").addEventListener("click", () => { this.#authTab = "visitor"; this.#app.render(); });
            document.getElementById("openCreateAccountBtn").addEventListener("click", () => this.openCreateAccountModal());

            this.#ui.bindFillLinks(root);

            root.querySelectorAll("[data-demo-fill]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const targetTab = btn.dataset.demoType;
                    const val = btn.dataset.demoFill;
                    if (this.#authTab !== targetTab) {
                        this.#authTab = targetTab;
                        this.#app.render();
                    }
                    const inputId = targetTab === "sso" ? "ssoIdInput" : "visitorTokenInput";
                    const input = document.getElementById(inputId);
                    if (input) {
                        input.value = val;
                        input.focus();
                    }
                });
            });

            const ssoForm = document.getElementById("ssoLoginForm");
            if (ssoForm) {
                ssoForm.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#authCtrl.loginSSO(document.getElementById("ssoIdInput").value);
                    if (res.ok) {
                        this.#app.setAuthenticatedUser(res.user, res.message);
                    } else {
                        this.#ui.showBanner(res.message, "error");
                    }
                });
            }

            const visForm = document.getElementById("visitorLoginForm");
            if (visForm) {
                visForm.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#authCtrl.loginVisitorToken(document.getElementById("visitorTokenInput").value, true);
                    if (res.ok) {
                        this.#app.setAuthenticatedUser(res.user, res.message);
                    } else {
                        this.#ui.showBanner(res.message, "error");
                    }
                });
            }
        }

        openCreateAccountModal() {
            this.#ui.openModal("Create New Campus Account (UC01)", `
                <form id="createAccountForm">
                    <div class="form-group">
                        <label class="form-label" for="newRole">Account Role</label>
                        <select class="form-control" id="newRole">
                            <option value="Student">Student (S1)</option>
                            <option value="Staff">Staff / Faculty Host (S2 / S8)</option>
                            <option value="Visitor">Visitor — Auto One-Time Token (S3)</option>
                            <option value="EnforcementOfficer">Enforcement Officer / Guard (S4)</option>
                            <option value="SecuritySupervisor">Security Supervisor (S7)</option>
                            <option value="ParkingAdministrator">Parking Administrator (S5)</option>
                            <option value="FinanceStaff">Finance Staff (S6)</option>
                        </select>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label" for="newName">Full Name</label>
                            <input class="form-control" id="newName" placeholder="e.g., Salma Mansour" required>
                        </div>
                        <div class="form-group">
                            <label class="form-label" for="newEmail">Email Address</label>
                            <input class="form-control" id="newEmail" type="email" placeholder="salma@cu.edu.eg" required>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label" for="newPhone">Phone Number</label>
                            <input class="form-control mono" id="newPhone" placeholder="01012345678" required>
                        </div>
                        <div class="form-group" id="newLoginIdGroup">
                            <label class="form-label" for="newLoginId">SSO / Login ID</label>
                            <input class="form-control mono" id="newLoginId" placeholder="e.g., stu205">
                        </div>
                    </div>
                    <div class="form-group" id="newDeptGroup">
                        <label class="form-label" for="newDept">Faculty / Department</label>
                        <input class="form-control" id="newDept" value="Faculty of Engineering">
                    </div>
                    <button class="btn btn-primary btn-full" type="submit">Create Account</button>
                </form>
            `, (body) => {
                const roleSel = body.querySelector("#newRole");
                const loginGrp = body.querySelector("#newLoginIdGroup");
                const deptGrp = body.querySelector("#newDeptGroup");
                const syncFields = () => {
                    const r = roleSel.value;
                    loginGrp.classList.toggle("hidden", r === "Visitor");
                    deptGrp.classList.toggle("hidden", r !== "Student" && r !== "Staff" && r !== "FinanceStaff");
                };
                roleSel.addEventListener("change", syncFields);
                syncFields();

                body.querySelector("#createAccountForm").addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#authCtrl.createAccount({
                        role: roleSel.value,
                        fullName: body.querySelector("#newName").value,
                        email: body.querySelector("#newEmail").value,
                        phoneNumber: body.querySelector("#newPhone").value,
                        loginId: body.querySelector("#newLoginId").value,
                        department: body.querySelector("#newDept").value,
                        shift: "Morning",
                        adminLevel: "Standard",
                        assignedZone: "Z1"
                    });
                    if (!res.ok) {
                        this.#ui.showBanner(res.message, "error");
                        return;
                    }
                    this.#ui.closeModal();
                    this.#app.setAuthenticatedUser(res.user, res.message);
                });
            });
        }
    }

    SCPMS.AuthView = AuthView;
})(window.SCPMS = window.SCPMS || {});
