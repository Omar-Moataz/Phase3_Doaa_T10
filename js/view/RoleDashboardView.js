/**
 * @file RoleDashboardView.js
 * @description Renders all role-specific tabs (Overview, Vehicles & Permits, Visitor Passes, Citations & Appeals, Enforcement, Appeals Review, Admin & Policies with JSON backup/restore, Finance & Refunds).
 * @layer View
 * @solid SRP (role screen rendering only — delegates all domain rules to controllers)
 * @trace UC02–UC20, FR02–FR12, Local JSON/CSV Data Management
 *
 * Key public methods:
 * - renderOverview(root, user)        : Live lot availability, vehicles, active permit QR, fines, private recent logs.
 * - renderVehiclesPermits(root, user) : Vehicle registration/resubmit/edit and permit apply/retry/cancel/renew.
 * - renderVisitorPasses(root, user)   : Staff host sponsorship and visitor paid temporary pass cards.
 * - renderCitationsAppeals(root, user): Citation payment, appeal submission, and personal X6 notifications.
 * - renderEnforcement(root, officer)  : Manual guard queue, plate lookup, and mandatory-photo citation form.
 * - renderAppealsReview(root, sup)    : Supervisor appeal adjudication queue and resolved history.
 * - renderAdminPolicies(root, admin)  : Vehicle approvals, policy rates, capacities, SIS/HR toggle, CSV & JSON backup/restore.
 * - renderFinanceRefunds(root)        : Financial KPIs, pending refunds, audit log, and financial CSV download.
 */
(function (SCPMS) {
    "use strict";

    class RoleDashboardView {
        #store;
        #storage;
        #exporter;
        #ui;
        #app;
        #authCtrl;
        #vehicleCtrl;
        #permitCtrl;
        #gateCtrl;
        #citationCtrl;
        #adminFinanceCtrl;
        #lastPlateLookup = null;

        constructor(deps) {
            this.#store = deps.store;
            this.#storage = deps.storage;
            this.#exporter = deps.exporter;
            this.#ui = deps.ui;
            this.#app = deps.app;
            this.#authCtrl = deps.authCtrl;
            this.#vehicleCtrl = deps.vehicleCtrl;
            this.#permitCtrl = deps.permitCtrl;
            this.#gateCtrl = deps.gateCtrl;
            this.#citationCtrl = deps.citationCtrl;
            this.#adminFinanceCtrl = deps.adminFinanceCtrl;
        }

        clearTransient() {
            this.#lastPlateLookup = null;
        }

        /* 1. OVERVIEW */
        renderOverview(root, user) {
            const isMember = user instanceof SCPMS.UniversityMember;
            const isVisitor = user instanceof SCPMS.Visitor;

            const myVehicles = isMember ? this.#store.vehicles.filter((v) => v.ownerId === user.userId) : [];
            const myPasses = isMember
                ? this.#store.passes.filter((p) => p instanceof SCPMS.ParkingPermit && p.ownerId === user.userId)
                : (isVisitor ? this.#store.passes.filter((p) => p instanceof SCPMS.VisitorPass && p.visitorId === user.userId) : []);
            const activePass = myPasses.find((p) => p.status === "active") || null;

            const plates = this.#citationCtrl.getUserPlates(user);
            const myCitations = (isMember || isVisitor) ? this.#store.citations.filter((c) => plates.includes(c.citedPlate)) : [];
            const unpaidCits = myCitations.filter((c) => c.isPayable());
            const unpaidSum = unpaidCits.reduce((s, c) => s + c.fineAmount, 0);

            // Privacy fix: Members & Visitors with 0 plates never see other users' gate logs
            const recentLogs = (isMember || isVisitor)
                ? (plates.length ? this.#store.gateLogs.filter((l) => plates.includes(l.capturedPlate)).slice(0, 4) : [])
                : this.#store.gateLogs.slice(0, 5);

            const subtitle = isMember
                ? `${this.#ui.esc(user.memberType)} Account — ${this.#ui.esc(user.faculty)} | Status: ${user.sisStatus}`
                : `${this.#ui.esc(user.getRole())} Account | Email: ${this.#ui.esc(user.email)}`;

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Parking Overview</h1>
                        <p class="page-subtitle">${subtitle}</p>
                    </div>
                </div>

                <div class="overview-grid">
                    <div>
                        ${this.#ui.renderParkingLotsCard()}

                        ${isMember ? `
                            <div class="card">
                                <div class="card-header">
                                    <h2 class="card-title">Registered Vehicles</h2>
                                    <button class="btn btn-primary btn-sm" id="ovRegVehBtn" type="button">+ Register Vehicle</button>
                                </div>
                                <div class="table-wrap">
                                    <table class="ruled">
                                        <thead>
                                            <tr><th>Vehicle ID</th><th>License Plate</th><th>Make &amp; Model</th><th>Type</th><th>Approval Status</th></tr>
                                        </thead>
                                        <tbody>
                                            ${myVehicles.map((v) => `
                                                <tr>
                                                    <td class="mono">${this.#ui.esc(v.vehicleId)}</td>
                                                    <td class="mono"><strong>${this.#ui.esc(this.#ui.formatPlate(v.plateNumber))}</strong></td>
                                                    <td>${this.#ui.esc(v.makeModel)}</td>
                                                    <td>${this.#ui.esc(v.vehicleType)}</td>
                                                    <td>${this.#ui.statusPill(this.#ui.formatApprovalStatus(v.approvalStatus))}</td>
                                                </tr>
                                            `).join("") || '<tr><td colspan="5" class="muted">No vehicles registered yet. Click "+ Register Vehicle" to add one.</td></tr>'}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ` : ""}
                    </div>

                    <div>
                        ${(isMember || isVisitor) ? `
                            <div class="card permit-card">
                                <div class="permit-card-head">
                                    <h2 class="card-title">Active Permit</h2>
                                    ${activePass ? '<span class="pill pill-ok">Active / Verified</span>' : '<span class="pill pill-neutral">No Active Pass</span>'}
                                </div>
                                <div class="permit-card-body">
                                    ${activePass ? `
                                        <div class="permit-grid">
                                            <table class="kv-table">
                                                <tr><td class="kv-key">Permit ID</td><td class="kv-val mono">${this.#ui.esc(activePass.passId)}</td></tr>
                                                <tr><td class="kv-key">Plate Number</td><td class="kv-val mono">${this.#ui.esc(this.#ui.formatPlate(activePass.getAuthorizedPlate()))}</td></tr>
                                                <tr><td class="kv-key">Valid Dates</td><td class="kv-val mono">${this.#ui.esc(activePass.validFrom)} &ndash; ${this.#ui.esc(activePass.validUntil)}</td></tr>
                                                <tr><td class="kv-key">Category</td><td class="kv-val">${activePass instanceof SCPMS.ParkingPermit ? `${this.#ui.esc(activePass.permitTier)} &mdash; ${activePass.facultyZoneAccess ? "All Zones" : "General Lots"}` : "Temporary Visitor Pass"}</td></tr>
                                                <tr><td class="kv-key">Status</td><td class="kv-val">Active / Verified</td></tr>
                                            </table>
                                            <div class="qr-box">${this.#ui.renderQrSvg(activePass.qrCode, 96)}</div>
                                        </div>
                                        <div class="permit-links no-print">
                                            <button class="text-link" type="button" id="dlQrBtn">Download QR Code</button>
                                            <button class="text-link" type="button" id="printPermitBtn">Print Permit Copy</button>
                                            ${activePass instanceof SCPMS.ParkingPermit ? `<button class="text-link" type="button" id="ovRenewBtn">Renew permit</button>` : ""}
                                            <button class="text-link" type="button" id="ovContactBtn">Update contact info</button>
                                        </div>
                                    ` : `
                                        <p class="muted" style="margin-bottom:12px;">You do not have an active parking pass yet.</p>
                                        <div class="btn-group">
                                            ${isMember ? `<button class="btn btn-primary btn-sm" type="button" id="goPermitsBtn">Vehicles &amp; Permits</button>` : `<button class="btn btn-primary btn-sm" type="button" id="goVisitorBtn">Request Visitor Pass</button>`}
                                            <button class="text-link" type="button" id="ovContactBtn">Update contact info</button>
                                        </div>
                                    `}
                                </div>
                            </div>

                            <div class="card card-compact ${unpaidCits.length ? "fines-card-due" : "fines-card-clear"}">
                                <h2 class="card-title" style="font-size:17px; margin-bottom:8px;">Fines &amp; Violations</h2>
                                <div style="margin-bottom:6px;">
                                    <span class="muted">Unpaid Fines:</span>
                                    <strong class="mono" style="margin-left:8px; color:${unpaidCits.length ? "var(--err-text)" : "var(--text-main)"};">${this.#ui.money(unpaidSum)}</strong>
                                    ${unpaidCits.length ? `<span class="pill pill-err" style="margin-left:8px;">${unpaidCits.length} Unpaid</span>` : ""}
                                </div>
                                <p class="small muted" style="margin-bottom:8px;">
                                    ${unpaidCits.length ? "Please settle outstanding fines or submit an appeal within the allowed window." : "No outstanding citations on registered vehicles."}
                                </p>
                                <button class="text-link" type="button" id="ovGoCitationsBtn">${unpaidCits.length ? "View or appeal" : "View citation history"}</button>
                            </div>
                        ` : ""}

                        <div class="card card-compact">
                            <h2 class="card-title" style="font-size:17px; margin-bottom:10px;">Recent Access Logs</h2>
                            <ul class="log-list">
                                ${recentLogs.map((l) => `
                                    <li>
                                        <span class="mono">${this.#ui.esc(l.timestamp)}</span> &mdash;
                                        ${this.#ui.esc(l.direction)} ${this.#ui.esc(l.gateId)}
                                        (<span class="mono">${this.#ui.esc(this.#ui.formatPlate(l.capturedPlate))}</span>) &middot;
                                        ${this.#ui.statusPill(l.decision)}
                                    </li>
                                `).join("") || '<li class="muted">No recent gate access events recorded.</li>'}
                            </ul>
                        </div>
                    </div>
                </div>
            `;

            const regBtn = document.getElementById("ovRegVehBtn");
            if (regBtn) regBtn.addEventListener("click", () => this.#app.navigate("vehicles"));
            const goPermits = document.getElementById("goPermitsBtn");
            if (goPermits) goPermits.addEventListener("click", () => this.#app.navigate("vehicles"));
            const goVis = document.getElementById("goVisitorBtn");
            if (goVis) goVis.addEventListener("click", () => this.#app.navigate("visitors"));
            const goCit = document.getElementById("ovGoCitationsBtn");
            if (goCit) goCit.addEventListener("click", () => this.#app.navigate("citations"));
            const contactBtn = document.getElementById("ovContactBtn");
            if (contactBtn) contactBtn.addEventListener("click", () => this.#openContactModal(user));

            const dlQrBtn = document.getElementById("dlQrBtn");
            if (dlQrBtn && activePass) {
                dlQrBtn.addEventListener("click", () => {
                    const svg = this.#ui.renderQrSvg(activePass.qrCode, 280);
                    this.#exporter._triggerDownload(`${activePass.passId}-QR.svg`, svg, "image/svg+xml");
                    this.#ui.showBanner(`Downloaded QR code image (${activePass.passId}-QR.svg).`, "success");
                });
            }
            const printBtn = document.getElementById("printPermitBtn");
            if (printBtn) printBtn.addEventListener("click", () => window.print());

            const renewBtn = document.getElementById("ovRenewBtn");
            if (renewBtn && activePass && isMember) {
                renewBtn.addEventListener("click", () => {
                    const res = this.#permitCtrl.renewPermit(user, activePass.passId, false);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            }
        }

        #openContactModal(user) {
            this.#ui.openModal("Update Contact Information", `
                <form id="contactForm">
                    <div class="form-group">
                        <label class="form-label" for="ctEmail">Email Address</label>
                        <input class="form-control" id="ctEmail" type="email" value="${this.#ui.esc(user.email)}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="ctPhone">Phone Number</label>
                        <input class="form-control mono" id="ctPhone" value="${this.#ui.esc(user.phoneNumber || "")}" required>
                    </div>
                    <button class="btn btn-primary btn-full" type="submit">Save Contact Info</button>
                </form>
            `, (body) => {
                body.querySelector("#contactForm").addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#authCtrl.updateProfileContact(user, body.querySelector("#ctEmail").value, body.querySelector("#ctPhone").value);
                    this.#ui.closeModal();
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });
        }

        /* 2. VEHICLES & PERMITS */
        renderVehiclesPermits(root, member) {
            if (!(member instanceof SCPMS.UniversityMember)) {
                root.innerHTML = `<div class="card"><p class="muted">Sign in as a Student or Staff member to manage vehicles and permits.</p></div>`;
                return;
            }
            const myVehicles = this.#store.vehicles.filter((v) => v.ownerId === member.userId);
            const approvedVehicles = myVehicles.filter((v) => v.approvalStatus === "approved");
            const myPermits = this.#store.passes.filter((p) => p instanceof SCPMS.ParkingPermit && p.ownerId === member.userId);

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Vehicles &amp; Permits</h1>
                        <p class="page-subtitle">Register personal vehicles, apply for digital permits (UC04/UC05), and complete hosted PCI-DSS payments (C4).</p>
                    </div>
                </div>

                <div class="two-col-grid">
                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:14px;">Register a Vehicle (UC02)</h2>
                        <form id="regVehForm">
                            <div class="form-row">
                                <div class="form-group">
                                    <label class="form-label" for="rvPlate">License Plate</label>
                                    <input class="form-control mono" id="rvPlate" placeholder="e.g., CAI-450 or س ص 123" required>
                                </div>
                                <div class="form-group">
                                    <label class="form-label" for="rvType">Vehicle Type</label>
                                    <select class="form-control" id="rvType">
                                        <option value="Car">Car</option>
                                        <option value="Motorcycle">Motorcycle</option>
                                    </select>
                                </div>
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="rvModel">Make &amp; Model</label>
                                <input class="form-control" id="rvModel" placeholder="e.g., Toyota Corolla">
                                <div class="sample-links">
                                    <span>Samples:</span>
                                    <button type="button" class="text-link" data-fill-id="rvPlate" data-fill-val="CAI-450">CAI-450</button>
                                    <span>|</span>
                                    <button type="button" class="text-link" data-fill-id="rvPlate" data-fill-val="س ص ١٢٣">Arabic: س ص ١٢٣</button>
                                </div>
                            </div>
                            <button class="btn btn-primary" type="submit">Submit for Approval</button>
                        </form>
                    </div>

                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:14px;">Apply for Parking Permit (UC04 / UC05 / UC16)</h2>
                        ${approvedVehicles.length ? `
                            <form id="applyPermitForm">
                                <div class="form-group">
                                    <label class="form-label" for="apVehicle">Approved Vehicle</label>
                                    <select class="form-control" id="apVehicle">
                                        ${approvedVehicles.map((v) => `<option value="${v.vehicleId}">${v.vehicleId} — ${this.#ui.esc(v.plateNumber)} (${this.#ui.esc(v.makeModel)})</option>`).join("")}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label class="form-label" for="apTier">Permit Tier</label>
                                    <select class="form-control" id="apTier">
                                        <option value="Semester">Semester — ${this.#ui.money(this.#store.policies.semesterPermitFee)} (120 days)</option>
                                        <option value="Annual">Annual — ${this.#ui.money(this.#store.policies.annualPermitFee)} (365 days)</option>
                                        <option value="Faculty">Faculty — ${this.#ui.money(this.#store.policies.facultyPermitFee)} (365 days, Staff Only)</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label class="check-label">
                                        <input type="checkbox" id="apFailCheck">
                                        Simulate declined payment (leaves permit in "Pending Payment")
                                    </label>
                                </div>
                                <button class="btn btn-primary" type="submit">Verify Eligibility &amp; Pay</button>
                                <p class="table-note">Hosted PCI-DSS checkout: zero card numbers are stored in SCPMS (C4 / NFR4).</p>
                            </form>
                        ` : '<p class="muted">You must have at least one approved vehicle before applying for a permit.</p>'}
                    </div>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">My Registered Vehicles (${myVehicles.length})</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>ID</th><th>Plate</th><th>Make &amp; Model</th><th>Type</th><th>Status</th><th>Notes</th><th>Actions</th></tr></thead>
                            <tbody>
                                ${myVehicles.map((v) => `
                                    <tr>
                                        <td class="mono">${this.#ui.esc(v.vehicleId)}</td>
                                        <td class="mono"><strong>${this.#ui.esc(this.#ui.formatPlate(v.plateNumber))}</strong></td>
                                        <td>${this.#ui.esc(v.makeModel)}</td>
                                        <td>${this.#ui.esc(v.vehicleType)}</td>
                                        <td>${this.#ui.statusPill(this.#ui.formatApprovalStatus(v.approvalStatus))}</td>
                                        <td class="small muted">${v.rejectionReason ? this.#ui.esc(v.rejectionReason) : "&mdash;"}</td>
                                        <td>
                                            <div class="btn-group">
                                                ${v.approvalStatus === "rejected" ? `<button class="btn btn-sm btn-warn" type="button" data-edit-veh="${v.vehicleId}" data-edit-mode="resubmit">Resubmit</button>` : ""}
                                                ${v.approvalStatus === "approved" ? `<button class="btn btn-sm btn-secondary" type="button" data-edit-veh="${v.vehicleId}" data-edit-mode="update">Update</button>` : ""}
                                            </div>
                                        </td>
                                    </tr>
                                `).join("") || '<tr><td colspan="7" class="muted">No vehicles registered.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">My Permit History (${myPermits.length})</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>Pass ID</th><th>Plate</th><th>Tier</th><th>Valid Dates</th><th>QR Token</th><th>Status</th><th>Actions</th></tr></thead>
                            <tbody>
                                ${myPermits.map((p) => `
                                    <tr>
                                        <td class="mono">${this.#ui.esc(p.passId)}</td>
                                        <td class="mono">${this.#ui.esc(this.#ui.formatPlate(p.plateNumber))}</td>
                                        <td>${this.#ui.esc(p.permitTier)}</td>
                                        <td class="mono">${this.#ui.esc(p.validFrom)} &ndash; ${this.#ui.esc(p.validUntil)}</td>
                                        <td class="mono small">${this.#ui.esc(p.qrCode || "—")}</td>
                                        <td>${this.#ui.statusPill(p.status)}</td>
                                        <td>
                                            <div class="btn-group">
                                                ${p.status === "pending payment" ? `<button class="btn btn-sm btn-primary" type="button" data-retry-p="${p.passId}">Retry Pay</button><button class="btn btn-sm btn-secondary" type="button" data-cancel-p="${p.passId}">Cancel</button>` : ""}
                                                ${(p.status === "expired" || p.status === "active") ? `<button class="btn btn-sm btn-secondary" type="button" data-renew-p="${p.passId}">Renew</button>` : ""}
                                            </div>
                                        </td>
                                    </tr>
                                `).join("") || '<tr><td colspan="7" class="muted">No permits yet.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            this.#ui.bindFillLinks(root);

            document.getElementById("regVehForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.#vehicleCtrl.registerVehicle(
                    member,
                    document.getElementById("rvPlate").value,
                    document.getElementById("rvType").value,
                    document.getElementById("rvModel").value
                );
                this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                this.#app.render();
            });

            const apForm = document.getElementById("applyPermitForm");
            if (apForm) {
                apForm.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#permitCtrl.applyForPermit(
                        member,
                        document.getElementById("apVehicle").value,
                        document.getElementById("apTier").value,
                        document.getElementById("apFailCheck").checked
                    );
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            }

            root.querySelectorAll("[data-retry-p]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#permitCtrl.retryPendingPermit(member, btn.dataset.retryP, false);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-cancel-p]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#permitCtrl.cancelPendingPermit(member, btn.dataset.cancelP);
                    this.#ui.showBanner(res.message, res.ok ? "info" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-renew-p]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#permitCtrl.renewPermit(member, btn.dataset.renewP, false);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-edit-veh]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const v = this.#store.findVehicleById(btn.dataset.editVeh);
                    const mode = btn.dataset.editMode;
                    if (!v) return;
                    this.#ui.openModal(mode === "resubmit" ? `Resubmit Rejected Vehicle (${v.vehicleId})` : `Update Approved Vehicle (${v.vehicleId})`, `
                        <form id="editVehModalForm">
                            <div class="form-group"><label class="form-label">License Plate</label><input class="form-control mono" id="evPlate" value="${this.#ui.esc(v.plateNumber)}" required></div>
                            <div class="form-group"><label class="form-label">Make &amp; Model</label><input class="form-control" id="evModel" value="${this.#ui.esc(v.makeModel)}"></div>
                            <div class="form-group">
                                <label class="form-label">Vehicle Type</label>
                                <select class="form-control" id="evType">
                                    <option value="Car" ${v.vehicleType === "Car" ? "selected" : ""}>Car</option>
                                    <option value="Motorcycle" ${v.vehicleType === "Motorcycle" ? "selected" : ""}>Motorcycle</option>
                                </select>
                            </div>
                            <button class="btn btn-primary btn-full" type="submit">Save &amp; Submit to Admin</button>
                        </form>
                    `, (body) => {
                        body.querySelector("#editVehModalForm").addEventListener("submit", (e) => {
                            e.preventDefault();
                            const res = mode === "resubmit"
                                ? this.#vehicleCtrl.resubmitVehicle(member, v.vehicleId, body.querySelector("#evPlate").value, body.querySelector("#evType").value, body.querySelector("#evModel").value)
                                : this.#vehicleCtrl.editVehicle(member, v.vehicleId, body.querySelector("#evPlate").value, body.querySelector("#evType").value, body.querySelector("#evModel").value);
                            this.#ui.closeModal();
                            this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                            this.#app.render();
                        });
                    });
                });
            });
        }

        /* 3. VISITOR PASSES */
        renderVisitorPasses(root, user) {
            const isStaff = user instanceof SCPMS.UniversityMember && user.memberType === "Staff";
            const isVisitor = user instanceof SCPMS.Visitor;
            const relevantPasses = isStaff
                ? this.#store.passes.filter((p) => p instanceof SCPMS.VisitorPass && p.hostMemberId === user.userId)
                : (isVisitor ? this.#store.passes.filter((p) => p instanceof SCPMS.VisitorPass && p.visitorId === user.userId) : []);

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Visitor Passes</h1>
                        <p class="page-subtitle">${isStaff ? "Pre-register and sponsor external guests for temporary campus parking (UC07)." : "Request a short-term paid visitor parking pass (UC06)."}</p>
                    </div>
                </div>

                <div class="two-col-grid">
                    <div class="card">
                        ${isStaff ? `
                            <h2 class="card-title" style="margin-bottom:14px;">Pre-Register &amp; Sponsor Visitor (UC07)</h2>
                            <form id="sponsorForm">
                                <div class="form-row">
                                    <div class="form-group"><label class="form-label">Visitor Full Name</label><input class="form-control" id="spName" placeholder="Eng. Karim Mostafa" required></div>
                                    <div class="form-group"><label class="form-label">Visitor Email</label><input class="form-control" id="spEmail" type="email" placeholder="guest@example.com" required></div>
                                </div>
                                <div class="form-row">
                                    <div class="form-group"><label class="form-label">Phone</label><input class="form-control mono" id="spPhone" placeholder="01000000099" required></div>
                                    <div class="form-group"><label class="form-label">Temporary Plate</label><input class="form-control mono" id="spPlate" placeholder="VIS-777" required></div>
                                </div>
                                <div class="form-group"><label class="form-label">Duration (Days)</label><input class="form-control mono" id="spDays" type="number" min="1" max="14" value="2" required></div>
                                <div class="sample-links" style="margin-bottom:12px;">
                                    <button type="button" class="text-link" id="fillSponsorBtn">Fill sample guest (VIS-777)</button>
                                </div>
                                <button class="btn btn-primary" type="submit">Approve &amp; Issue Visitor Pass</button>
                            </form>
                        ` : isVisitor ? `
                            <h2 class="card-title" style="margin-bottom:14px;">Request Temporary Visitor Pass (UC06)</h2>
                            <p class="small muted" style="margin-bottom:12px;">Daily entry fee: <strong class="mono">${this.#ui.money(this.#store.policies.visitorDailyFee)}</strong> (Lot F — Visitor Lot).</p>
                            <form id="selfVisitorForm">
                                <div class="form-group">
                                    <label class="form-label">Temporary License Plate</label>
                                    <input class="form-control mono" id="svPlate" placeholder="GST-200" required>
                                    <div class="sample-links">
                                        <span>Samples:</span>
                                        <button type="button" class="text-link" data-fill-id="svPlate" data-fill-val="GST-200">GST-200</button>
                                        <span>|</span>
                                        <button type="button" class="text-link" data-fill-id="svPlate" data-fill-val="VIS-505">VIS-505</button>
                                    </div>
                                </div>
                                <div class="form-group"><label class="form-label">Duration (Days)</label><input class="form-control mono" id="svDays" type="number" min="1" max="14" value="1" required></div>
                                <button class="btn btn-primary" type="submit">Pay Entry Fee &amp; Issue Pass</button>
                            </form>
                        ` : '<p class="muted">Visitor pass forms are available to Staff Hosts and Visitors.</p>'}
                    </div>

                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:12px;">${isStaff ? "Sponsored Visitor Passes" : "My Visitor Passes"} (${relevantPasses.length})</h2>
                        ${relevantPasses.length ? relevantPasses.map((vp) => `
                            <div class="card permit-card" style="margin-bottom:14px;">
                                <div class="permit-card-head">
                                    <span class="mono" style="font-weight:700;">${this.#ui.esc(vp.passId)}</span>
                                    ${this.#ui.statusPill(vp.status)}
                                </div>
                                <div class="permit-card-body">
                                    <div class="permit-grid">
                                        <table class="kv-table">
                                            <tr><td class="kv-key">Plate</td><td class="kv-val mono">${this.#ui.esc(this.#ui.formatPlate(vp.temporaryPlate))}</td></tr>
                                            <tr><td class="kv-key">Valid</td><td class="kv-val mono">${this.#ui.esc(vp.validFrom)} &ndash; ${this.#ui.esc(vp.validUntil)}</td></tr>
                                            <tr><td class="kv-key">QR Token</td><td class="kv-val mono small">${this.#ui.esc(vp.qrCode)}</td></tr>
                                        </table>
                                        <div class="qr-box">${this.#ui.renderQrSvg(vp.qrCode, 84)}</div>
                                    </div>
                                </div>
                            </div>
                        `).join("") : '<p class="muted">No visitor passes issued yet.</p>'}
                    </div>
                </div>
            `;

            this.#ui.bindFillLinks(root);

            const fillSp = document.getElementById("fillSponsorBtn");
            if (fillSp) {
                fillSp.addEventListener("click", () => {
                    document.getElementById("spName").value = "Eng. Karim Mostafa";
                    document.getElementById("spEmail").value = "karim.guest@example.com";
                    document.getElementById("spPhone").value = "01000000099";
                    document.getElementById("spPlate").value = "VIS-777";
                    document.getElementById("spDays").value = "2";
                });
            }

            const spForm = document.getElementById("sponsorForm");
            if (spForm) {
                spForm.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#permitCtrl.sponsorVisitorPass(
                        user,
                        document.getElementById("spName").value,
                        document.getElementById("spEmail").value,
                        document.getElementById("spPhone").value,
                        document.getElementById("spPlate").value,
                        document.getElementById("spDays").value
                    );
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            }

            const svForm = document.getElementById("selfVisitorForm");
            if (svForm) {
                svForm.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#permitCtrl.requestVisitorPass(
                        user,
                        document.getElementById("svPlate").value,
                        document.getElementById("svDays").value,
                        false
                    );
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            }
        }

        /* 4. CITATIONS & APPEALS */
        renderCitationsAppeals(root, user) {
            const plates = this.#citationCtrl.getUserPlates(user);
            const myCitations = this.#store.citations.filter((c) => plates.includes(c.citedPlate));
            const unpaidSum = myCitations.filter((c) => c.isPayable()).reduce((s, c) => s + c.fineAmount, 0);
            const myNotifs = this.#store.notifications.filter((n) => n.recipient === user.email || plates.some((p) => n.recipient.includes(p))).slice(0, 6);

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Citations &amp; Appeals</h1>
                        <p class="page-subtitle">View fines, pay balances via hosted checkout, or submit appeals (UC12–UC14). Duplicate appeals are blocked.</p>
                    </div>
                    <span class="pill ${unpaidSum > 0 ? "pill-err" : "pill-ok"} mono">Unpaid: ${this.#ui.money(unpaidSum)}</span>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">My Citations (${myCitations.length})</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Violation</th><th>Fine</th><th>Evidence</th><th>Status</th><th>Actions</th></tr></thead>
                            <tbody>
                                ${myCitations.map((c) => {
                                    const canPay = c.isPayable();
                                    const hasAppeal = Boolean(this.#store.findAppealByCitationId(c.citationId));
                                    const canAppeal = !hasAppeal && c.canAppeal(this.#store.getCurrentDate());
                                    return `
                                        <tr>
                                            <td class="mono">${this.#ui.esc(c.citationId)}</td>
                                            <td class="mono">${this.#ui.esc(c.issuedAt)}</td>
                                            <td class="mono"><strong>${this.#ui.esc(this.#ui.formatPlate(c.citedPlate))}</strong></td>
                                            <td>${this.#ui.esc(c.violationType)}</td>
                                            <td class="mono"><strong>${this.#ui.money(c.fineAmount)}</strong></td>
                                            <td class="small muted">${this.#ui.esc(c.evidenceNote)}</td>
                                            <td>${this.#ui.statusPill(c.status)}</td>
                                            <td>
                                                <div class="btn-group">
                                                    ${canPay ? `<button class="btn btn-sm btn-primary" type="button" data-pay-cit="${c.citationId}">Pay Fine</button>` : ""}
                                                    ${canAppeal ? `<button class="btn btn-sm btn-warn" type="button" data-appeal-cit="${c.citationId}">Submit Appeal</button>` : ""}
                                                    ${hasAppeal ? `<span class="small muted">Appealed</span>` : ""}
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join("") || '<tr><td colspan="8" class="muted">No citations recorded on your vehicles.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:10px;">My Notifications (X6 / UC18)</h2>
                    <ul class="log-list">
                        ${myNotifs.map((n) => `
                            <li><span class="mono muted">${this.#ui.esc(n.timestamp)}</span> &middot; <strong>${this.#ui.esc(n.eventType)}</strong>: ${this.#ui.esc(n.message)}</li>
                        `).join("") || '<li class="muted">No notifications yet.</li>'}
                    </ul>
                </div>
            `;

            root.querySelectorAll("[data-pay-cit]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#citationCtrl.payCitation(user, btn.dataset.payCit, false);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-appeal-cit]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const cid = btn.dataset.appealCit;
                    this.#ui.openModal(`Submit Appeal for ${cid} (UC13)`, `
                        <form id="appealModalForm">
                            <div class="form-group">
                                <label class="form-label" for="apReason">Reason &amp; Supporting Details</label>
                                <textarea class="form-control" id="apReason" rows="3" placeholder="Explain why this citation should be reviewed..." required></textarea>
                                <div class="sample-links">
                                    <button type="button" class="text-link" id="fillApBtn">Fill sample reason</button>
                                </div>
                            </div>
                            <button class="btn btn-warn btn-full" type="submit">Submit Appeal</button>
                        </form>
                    `, (body) => {
                        body.querySelector("#fillApBtn").addEventListener("click", () => {
                            body.querySelector("#apReason").value = "Entered Faculty lot briefly by mistake; first offense with an active student permit.";
                        });
                        body.querySelector("#appealModalForm").addEventListener("submit", (e) => {
                            e.preventDefault();
                            const res = this.#citationCtrl.submitAppeal(user, cid, body.querySelector("#apReason").value);
                            this.#ui.closeModal();
                            this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                            this.#app.render();
                        });
                    });
                });
            });
        }

        /* 5. ENFORCEMENT OFFICER & GATE GUARD */
        renderEnforcement(root, officer) {
            const flagged = this.#store.gateLogs.filter((l) => l.isFlagged());
            const lookup = this.#lastPlateLookup;

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Enforcement &amp; Guard Console</h1>
                        <p class="page-subtitle">Badge <span class="mono">${this.#ui.esc(officer.badgeNumber || officer.userId)}</span> &mdash; Plate checks, citations with mandatory photo evidence (UC11), and Guard overrides (UC09).</p>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Manual Gate Guard Review Queue (UC09)</h2>
                        <span class="pill ${flagged.length ? "pill-warn" : "pill-ok"}">${flagged.length} Pending</span>
                    </div>
                    ${flagged.length ? `
                        <div class="table-wrap">
                            <table class="ruled">
                                <thead><tr><th>Log ID</th><th>Time</th><th>Gate</th><th>Dir</th><th>Plate</th><th>Confidence</th><th>Actions</th></tr></thead>
                                <tbody>
                                    ${flagged.map((l) => `
                                        <tr>
                                            <td class="mono">${this.#ui.esc(l.logId)}</td>
                                            <td class="mono">${this.#ui.esc(l.timestamp)}</td>
                                            <td class="mono">${this.#ui.esc(l.gateId)}</td>
                                            <td>${this.#ui.esc(l.direction)}</td>
                                            <td class="mono"><strong>${this.#ui.esc(this.#ui.formatPlate(l.capturedPlate))}</strong></td>
                                            <td class="mono">${l.confidenceScore}%</td>
                                            <td>
                                                <div class="btn-group">
                                                    <button class="btn btn-sm btn-primary" type="button" data-ov-approve="${l.logId}">Approve &amp; Open</button>
                                                    <button class="btn btn-sm btn-danger" type="button" data-ov-deny="${l.logId}">Deny Entry</button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join("")}
                                </tbody>
                            </table>
                        </div>
                    ` : '<p class="muted">No low-confidence or offline gate reads waiting for manual verification.</p>'}
                </div>

                <div class="two-col-grid">
                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:14px;">License Plate Lookup (FR07)</h2>
                        <form id="lookupForm">
                            <div class="form-group">
                                <label class="form-label" for="lkPlate">Parked Vehicle Plate</label>
                                <input class="form-control mono" id="lkPlate" value="${lookup ? this.#ui.esc(lookup.plate) : ""}" placeholder="ABC123" required>
                                <div class="sample-links">
                                    <span>Samples:</span>
                                    <button type="button" class="text-link" data-fill-id="lkPlate" data-fill-val="ABC123">ABC123</button>
                                    <span>|</span>
                                    <button type="button" class="text-link" data-fill-id="lkPlate" data-fill-val="UNREG999">UNREG999</button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="lkZone">Parking Zone</label>
                                <select class="form-control" id="lkZone">
                                    ${this.#store.zones.map((z) => `<option value="${z.zoneId}">${this.#ui.esc(z.zoneName)}</option>`).join("")}
                                </select>
                            </div>
                            <button class="btn btn-primary" type="submit">Verify Permit</button>
                        </form>
                        ${lookup ? `
                            <div class="status-banner ${lookup.authorized ? "success" : "error"}" style="margin-top:14px; margin-bottom:0;">
                                <div class="status-banner-text">${this.#ui.esc(lookup.message)}</div>
                            </div>
                        ` : ""}
                    </div>

                    <div class="card">
                        <div class="card-header">
                            <h2 class="card-title">Issue Digital Citation (UC11)</h2>
                            <span class="pill pill-info mono">Fine: ${this.#ui.money(this.#store.policies.defaultFineRate)}</span>
                        </div>
                        <form id="citForm">
                            <div class="form-row">
                                <div class="form-group"><label class="form-label">Cited Plate</label><input class="form-control mono" id="ctPlate" value="${lookup ? this.#ui.esc(lookup.plate) : ""}" placeholder="UNREG999" required></div>
                                <div class="form-group">
                                    <label class="form-label">Zone</label>
                                    <select class="form-control" id="ctZone">
                                        ${this.#store.zones.map((z) => `<option value="${z.zoneId}">${this.#ui.esc(z.zoneName)}</option>`).join("")}
                                    </select>
                                </div>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Violation Type</label>
                                <select class="form-control" id="ctType">
                                    <option value="No Valid Permit">No Valid Permit</option>
                                    <option value="Unauthorized Zone">Unauthorized Zone (Faculty-Only)</option>
                                    <option value="Expired Permit">Expired Permit</option>
                                    <option value="Double Parked / Blocking Lane">Double Parked / Blocking Lane</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Photo Evidence Reference (Mandatory)</label>
                                <input class="form-control mono" id="ctPhoto" placeholder="e.g., photo_lot_b.jpg">
                                <div class="sample-links">
                                    <button type="button" class="text-link" data-fill-id="ctPhoto" data-fill-val="photo_violation_evidence.jpg">photo_violation_evidence.jpg</button>
                                </div>
                            </div>
                            <button class="btn btn-danger btn-full" type="submit">Issue Citation</button>
                        </form>
                    </div>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">Issued Citations Register (${this.#store.citations.length})</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Zone</th><th>Violation</th><th>Fine</th><th>Evidence</th><th>Status</th></tr></thead>
                            <tbody>
                                ${this.#store.citations.map((c) => `
                                    <tr>
                                        <td class="mono">${this.#ui.esc(c.citationId)}</td>
                                        <td class="mono">${this.#ui.esc(c.issuedAt)}</td>
                                        <td class="mono">${this.#ui.esc(this.#ui.formatPlate(c.citedPlate))}</td>
                                        <td class="mono">${this.#ui.esc(c.zoneId)}</td>
                                        <td>${this.#ui.esc(c.violationType)}</td>
                                        <td class="mono">${this.#ui.money(c.fineAmount)}</td>
                                        <td class="small muted">${this.#ui.esc(c.evidenceNote)}</td>
                                        <td>${this.#ui.statusPill(c.status)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            this.#ui.bindFillLinks(root);

            root.querySelectorAll("[data-ov-approve]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#gateCtrl.resolveManualGuardReview(officer, btn.dataset.ovApprove, true);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });
            root.querySelectorAll("[data-ov-deny]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#gateCtrl.resolveManualGuardReview(officer, btn.dataset.ovDeny, false);
                    this.#ui.showBanner(res.message, res.ok ? "info" : "error");
                    this.#app.render();
                });
            });

            document.getElementById("lookupForm").addEventListener("submit", (e) => {
                e.preventDefault();
                this.#lastPlateLookup = this.#citationCtrl.lookupPlateStatus(document.getElementById("lkPlate").value, document.getElementById("lkZone").value);
                this.#app.render();
            });

            document.getElementById("citForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.#citationCtrl.issueCitation(
                    officer,
                    document.getElementById("ctPlate").value,
                    document.getElementById("ctZone").value,
                    document.getElementById("ctType").value,
                    document.getElementById("ctPhoto").value
                );
                this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                this.#app.render();
            });
        }

        /* 6. SECURITY SUPERVISOR — APPEALS REVIEW */
        renderAppealsReview(root, supervisor) {
            const pending = this.#store.appeals.filter((a) => a.isPending());
            const resolved = this.#store.appeals.filter((a) => !a.isPending());

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Appeals Review</h1>
                        <p class="page-subtitle">Security Supervisor (${this.#ui.esc(supervisor.shift || "Morning")} Shift) &mdash; Adjudicate appeals with mandatory written justification (UC15).</p>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Pending Appeals Queue</h2>
                        <span class="pill ${pending.length ? "pill-warn" : "pill-ok"}">${pending.length} Pending</span>
                    </div>
                    ${pending.length ? pending.map((a) => {
                        const c = this.#store.findCitationById(a.citationId);
                        return `
                            <div style="border:1px solid var(--border); border-radius:8px; padding:16px; margin-bottom:14px; background:var(--surface-muted);">
                                <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                                    <div><strong class="mono">${this.#ui.esc(a.appealId)}</strong> &mdash; Citation <strong class="mono">${this.#ui.esc(a.citationId)}</strong> ${c ? `&middot; Plate <span class="mono">${this.#ui.esc(this.#ui.formatPlate(c.citedPlate))}</span> &middot; Fine <span class="mono"><strong>${this.#ui.money(c.fineAmount)}</strong></span>` : ""}</div>
                                    ${c ? (c.wasPaid ? '<span class="pill pill-info">Paid (Refund Eligible)</span>' : '<span class="pill pill-err">Unpaid</span>') : ""}
                                </div>
                                <p class="small" style="margin-bottom:12px;"><strong>Driver Reason:</strong> ${this.#ui.esc(a.reason)} ${c ? ` &middot; <span class="muted">Evidence: ${this.#ui.esc(c.evidenceNote)}</span>` : ""}</p>
                                <form class="adj-form" data-aid="${a.appealId}">
                                    <div class="form-row">
                                        <div class="form-group">
                                            <label class="form-label">Decision</label>
                                            <select class="form-control adj-dec">
                                                <option value="Uphold">Uphold Fine</option>
                                                <option value="Reduce">Reduce Fine</option>
                                                <option value="Waive">Waive Fine (0 EGP)</option>
                                            </select>
                                        </div>
                                        <div class="form-group">
                                            <label class="form-label">Reduced Amount (if Reduce)</label>
                                            <input class="form-control mono adj-amt" type="number" min="0" step="10" value="${c ? Math.floor(c.fineAmount / 2) : 0}">
                                        </div>
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Mandatory Justification</label>
                                        <input class="form-control adj-just" placeholder="Enter official adjudication justification..." required>
                                    </div>
                                    <button class="btn btn-primary btn-sm" type="submit">Record Adjudication</button>
                                </form>
                            </div>
                        `;
                    }).join("") : '<p class="muted">No pending appeals in queue. Sign in as a Student and appeal a citation to test.</p>'}
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">Resolved Appeals (${resolved.length})</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>Appeal ID</th><th>Citation</th><th>Decision</th><th>Justification</th><th>Citation Status</th></tr></thead>
                            <tbody>
                                ${resolved.map((a) => {
                                    const c = this.#store.findCitationById(a.citationId);
                                    return `
                                        <tr>
                                            <td class="mono">${this.#ui.esc(a.appealId)}</td>
                                            <td class="mono">${this.#ui.esc(a.citationId)}</td>
                                            <td>${this.#ui.statusPill(a.decision)}</td>
                                            <td>${this.#ui.esc(a.reviewerJustification)}</td>
                                            <td>${c ? this.#ui.statusPill(c.status) : "&mdash;"}</td>
                                        </tr>
                                    `;
                                }).join("") || '<tr><td colspan="5" class="muted">No resolved appeals yet.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            root.querySelectorAll(".adj-form").forEach((form) => {
                form.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#citationCtrl.adjudicateAppeal(
                        supervisor,
                        form.dataset.aid,
                        form.querySelector(".adj-dec").value,
                        form.querySelector(".adj-amt").value,
                        form.querySelector(".adj-just").value
                    );
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });
        }

        /* 7. PARKING ADMINISTRATOR — APPROVALS, POLICIES, CSV & JSON BACKUP */
        renderAdminPolicies(root, admin) {
            const pendingVeh = this.#store.vehicles.filter((v) => v.approvalStatus === "pending" || v.approvalStatus === "under review");
            const members = this.#store.users.filter((u) => u instanceof SCPMS.UniversityMember);
            const pol = this.#store.policies;
            const totalCap = this.#store.zones.reduce((s, z) => s + z.totalCapacity, 0);
            const totalOcc = this.#store.zones.reduce((s, z) => s + z.currentOccupancy, 0);

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Admin &amp; Policies</h1>
                        <p class="page-subtitle">Vehicle approvals (UC03), parking policies (UC19), SIS/HR status simulation (X5), CSV reports (UC20), and local JSON backup.</p>
                    </div>
                    <div class="btn-group">
                        <button class="btn btn-secondary" id="dlOccCsvBtn" type="button">Download CSV Report (Occupancy)</button>
                        <button class="btn btn-secondary" id="exportJsonBtn" type="button">Export Database JSON</button>
                        <button class="btn btn-secondary" id="importJsonBtn" type="button">Import Database JSON</button>
                        <input type="file" id="importJsonInput" accept="application/json,.json" class="hidden">
                    </div>
                </div>

                <div class="three-col-grid" style="margin-bottom:20px;">
                    <div class="kpi-card"><div class="kpi-label">Total Campus Capacity</div><div class="kpi-value">${totalCap}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Currently Occupied</div><div class="kpi-value">${totalOcc}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Utilization</div><div class="kpi-value">${totalCap ? ((totalOcc / totalCap) * 100).toFixed(1) : 0}%</div></div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Vehicle Registration Approvals (UC03)</h2>
                        <span class="pill ${pendingVeh.length ? "pill-warn" : "pill-ok"}">${pendingVeh.length} Pending</span>
                    </div>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>Vehicle ID</th><th>Plate</th><th>Make &amp; Model</th><th>Type</th><th>Owner</th><th>Status</th><th>Actions</th></tr></thead>
                            <tbody>
                                ${pendingVeh.map((v) => {
                                    const owner = this.#store.findUserById(v.ownerId);
                                    return `
                                        <tr>
                                            <td class="mono">${this.#ui.esc(v.vehicleId)}</td>
                                            <td class="mono"><strong>${this.#ui.esc(v.plateNumber)}</strong></td>
                                            <td>${this.#ui.esc(v.makeModel)}</td>
                                            <td>${this.#ui.esc(v.vehicleType)}</td>
                                            <td>${owner ? this.#ui.esc(owner.fullName) : this.#ui.esc(v.ownerId)}</td>
                                            <td>${this.#ui.statusPill(this.#ui.formatApprovalStatus(v.approvalStatus))}</td>
                                            <td>
                                                <div class="btn-group">
                                                    ${v.approvalStatus === "pending" ? `<button class="btn btn-sm btn-secondary" type="button" data-rev-veh="${v.vehicleId}">Open Review</button>` : ""}
                                                    <button class="btn btn-sm btn-primary" type="button" data-app-veh="${v.vehicleId}">Approve</button>
                                                    <button class="btn btn-sm btn-danger" type="button" data-rej-veh="${v.vehicleId}">Reject</button>
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join("") || '<tr><td colspan="7" class="muted">No pending vehicle registrations.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="two-col-grid">
                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:14px;">Configure Parking Policies (UC19)</h2>
                        <form id="polForm">
                            <div class="form-row">
                                <div class="form-group"><label class="form-label">Semester Fee (EGP)</label><input class="form-control mono" id="pSem" type="number" min="0" value="${pol.semesterPermitFee}" required></div>
                                <div class="form-group"><label class="form-label">Annual Fee (EGP)</label><input class="form-control mono" id="pAnn" type="number" min="0" value="${pol.annualPermitFee}" required></div>
                            </div>
                            <div class="form-row">
                                <div class="form-group"><label class="form-label">Faculty Fee (EGP)</label><input class="form-control mono" id="pFac" type="number" min="0" value="${pol.facultyPermitFee}" required></div>
                                <div class="form-group"><label class="form-label">Visitor Daily (EGP)</label><input class="form-control mono" id="pVis" type="number" min="0" value="${pol.visitorDailyFee}" required></div>
                            </div>
                            <div class="form-row">
                                <div class="form-group"><label class="form-label">Default Fine (EGP)</label><input class="form-control mono" id="pFine" type="number" min="0" value="${pol.defaultFineRate}" required></div>
                                <div class="form-group"><label class="form-label">ANPR Threshold (%)</label><input class="form-control mono" id="pThr" type="number" min="0" max="100" value="${pol.anprConfidenceThreshold}" required></div>
                            </div>
                            <button class="btn btn-primary" type="submit">Save Policy Changes</button>
                        </form>
                    </div>

                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:12px;">Zone Capacities &amp; Counter Status (UC10)</h2>
                        ${this.#store.zones.map((z) => `
                            <form class="zcap-form" data-zid="${z.zoneId}" style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                                <div class="small"><strong>${this.#ui.esc(z.zoneId)}</strong> ${this.#ui.esc(z.zoneName.split("—")[0].trim())} <span class="muted mono">(${z.currentOccupancy} occ)</span></div>
                                <div class="btn-group">
                                    <input class="form-control mono zcap-val" type="number" min="${z.currentOccupancy}" value="${z.totalCapacity}" style="width:82px; padding:5px 8px;">
                                    <button class="btn btn-sm btn-primary" type="submit">Set</button>
                                    <button class="btn btn-sm ${z.counterOnline ? "btn-secondary" : "btn-warn"}" type="button" data-cnt-toggle="${z.zoneId}">${z.counterOnline ? "Counter On" : "Estimated"}</button>
                                </div>
                            </form>
                        `).join("")}
                    </div>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">University SIS/HR Membership Simulator (X5)</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>SSO ID</th><th>Name</th><th>Role</th><th>Faculty</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                ${members.map((m) => `
                                    <tr>
                                        <td class="mono">${this.#ui.esc(m.ssoId)}</td>
                                        <td><strong>${this.#ui.esc(m.fullName)}</strong></td>
                                        <td>${this.#ui.esc(m.memberType)}</td>
                                        <td>${this.#ui.esc(m.faculty)}</td>
                                        <td>${m.isActiveMember() ? '<span class="pill pill-ok">Active</span>' : '<span class="pill pill-err">Inactive</span>'}</td>
                                        <td><button class="btn btn-sm ${m.isActiveMember() ? "btn-danger" : "btn-primary"}" type="button" data-sis-tog="${m.ssoId}">${m.isActiveMember() ? "Set Inactive" : "Reactivate"}</button></td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            document.getElementById("dlOccCsvBtn").addEventListener("click", () => {
                const rep = this.#adminFinanceCtrl.getOccupancyReport();
                this.#exporter.downloadCsv("scpms_occupancy_report.csv", rep.rows);
                this.#ui.showBanner("Downloaded scpms_occupancy_report.csv.", "success");
            });

            document.getElementById("exportJsonBtn").addEventListener("click", () => {
                const json = this.#storage.exportJson();
                this.#exporter.downloadJson("scpms_database_backup.json", json);
                this.#ui.showBanner("Exported local database to scpms_database_backup.json.", "success");
            });

            const importInput = document.getElementById("importJsonInput");
            document.getElementById("importJsonBtn").addEventListener("click", () => importInput.click());
            importInput.addEventListener("change", (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    const res = this.#storage.importJson(String(reader.result || ""));
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                };
                reader.readAsText(file);
                importInput.value = "";
            });

            root.querySelectorAll("[data-rev-veh]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#vehicleCtrl.startVehicleReview(btn.dataset.revVeh);
                    this.#ui.showBanner(res.message, res.ok ? "info" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-app-veh]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#vehicleCtrl.approveVehicle(admin, btn.dataset.appVeh);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-rej-veh]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const vid = btn.dataset.rejVeh;
                    this.#ui.openModal(`Reject Vehicle ${vid}`, `
                        <form id="rejForm">
                            <div class="form-group">
                                <label class="form-label">Rejection Reason</label>
                                <input class="form-control" id="rejReason" value="Unreadable registration document" required>
                            </div>
                            <button class="btn btn-danger btn-full" type="submit">Confirm Rejection</button>
                        </form>
                    `, (body) => {
                        body.querySelector("#rejForm").addEventListener("submit", (e) => {
                            e.preventDefault();
                            const res = this.#vehicleCtrl.rejectVehicle(admin, vid, body.querySelector("#rejReason").value);
                            this.#ui.closeModal();
                            this.#ui.showBanner(res.message, res.ok ? "warn" : "error");
                            this.#app.render();
                        });
                    });
                });
            });

            document.getElementById("polForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.#adminFinanceCtrl.updateSystemRates({
                    semesterPermitFee: document.getElementById("pSem").value,
                    annualPermitFee: document.getElementById("pAnn").value,
                    facultyPermitFee: document.getElementById("pFac").value,
                    visitorDailyFee: document.getElementById("pVis").value,
                    defaultFineRate: document.getElementById("pFine").value,
                    anprConfidenceThreshold: document.getElementById("pThr").value
                });
                this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                this.#app.render();
            });

            root.querySelectorAll(".zcap-form").forEach((form) => {
                form.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const res = this.#adminFinanceCtrl.updateZoneCapacity(admin, form.dataset.zid, form.querySelector(".zcap-val").value);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-cnt-toggle]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#gateCtrl.toggleZoneCounterOffline(btn.dataset.cntToggle);
                    this.#ui.showBanner(res.message, res.ok ? "info" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-sis-tog]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#authCtrl.toggleSisHrStatus(btn.dataset.sisTog);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });
        }

        /* 8. FINANCE STAFF — REFUNDS & REPORTS */
        renderFinanceRefunds(root) {
            const summary = this.#adminFinanceCtrl.getFinancialSummary();
            const pendingRefunds = this.#store.citations.filter((c) => c.wasPaid && (c.status === "reduced" || c.status === "waived"));

            root.innerHTML = `
                <div class="page-head">
                    <div>
                        <h1 class="page-title">Finance &amp; Refunds</h1>
                        <p class="page-subtitle">Actor S6 &mdash; Audit payment transactions, process refunds on appealed citations (UC17), and download CSV reports.</p>
                    </div>
                    <button class="btn btn-secondary" id="dlFinCsvBtn" type="button">Download CSV Report (Financial)</button>
                </div>

                <div class="four-col-grid" style="margin-bottom:20px;">
                    <div class="kpi-card"><div class="kpi-label">Gross Revenue</div><div class="kpi-value">${this.#ui.money(summary.totalRev)}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Total Refunds</div><div class="kpi-value" style="color:var(--err-text);">${this.#ui.money(summary.totalRef)}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Net Revenue</div><div class="kpi-value" style="color:var(--ok-text);">${this.#ui.money(summary.netRev)}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Paid Transactions</div><div class="kpi-value">${summary.paidCount}</div></div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Pending Refunds From Appealed Citations (UC17)</h2>
                        <span class="pill ${pendingRefunds.length ? "pill-warn" : "pill-ok"}">${pendingRefunds.length} Pending</span>
                    </div>
                    ${pendingRefunds.length ? pendingRefunds.map((c) => {
                        const tx = this.#store.findPaidTransactionByRef(c.citationId);
                        const amt = c.originalFineAmount - c.fineAmount;
                        return `
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 0; border-bottom:1px solid var(--border-light); flex-wrap:wrap;">
                                <div><strong class="mono">${this.#ui.esc(c.citationId)}</strong> (${this.#ui.esc(c.status)}) &middot; Suggested Refund: <strong class="mono">${this.#ui.money(amt)}</strong></div>
                                ${tx ? `<button class="btn btn-sm btn-primary" type="button" data-qref="${tx.transactionId}" data-qamt="${amt}">Process Refund</button>` : ""}
                            </div>
                        `;
                    }).join("") : '<p class="muted">No appealed paid citations currently awaiting refund.</p>'}
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">Transaction Audit Log (${this.#store.transactions.length})</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>Tx ID</th><th>Date</th><th>User</th><th>Type</th><th>Ref</th><th>Paid</th><th>Refunded</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                ${this.#store.transactions.map((t) => {
                                    const canRef = t.status === "Paid" || t.status === "Partially Refunded";
                                    return `
                                        <tr>
                                            <td class="mono">${this.#ui.esc(t.transactionId)}</td>
                                            <td class="mono">${this.#ui.esc(t.paidAt)}</td>
                                            <td class="mono">${this.#ui.esc(t.userId)}</td>
                                            <td>${this.#ui.esc(t.paymentType)}</td>
                                            <td class="mono">${this.#ui.esc(t.referenceId)}</td>
                                            <td class="mono">${this.#ui.money(t.amount)}</td>
                                            <td class="mono">${this.#ui.money(t.refundedAmount)}</td>
                                            <td>${this.#ui.statusPill(t.status)}</td>
                                            <td>${canRef ? `<button class="btn btn-sm btn-warn" type="button" data-open-ref="${t.transactionId}">Refund</button>` : "&mdash;"}</td>
                                        </tr>
                                    `;
                                }).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            document.getElementById("dlFinCsvBtn").addEventListener("click", () => {
                const rep = this.#adminFinanceCtrl.getFinancialReport();
                this.#exporter.downloadCsv("scpms_financial_report.csv", rep.rows);
                this.#ui.showBanner("Downloaded scpms_financial_report.csv.", "success");
            });

            root.querySelectorAll("[data-qref]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#adminFinanceCtrl.processRefund(btn.dataset.qref, btn.dataset.qamt);
                    this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                    this.#app.render();
                });
            });

            root.querySelectorAll("[data-open-ref]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const tx = this.#store.findTransactionById(btn.dataset.openRef);
                    if (!tx) return;
                    const rem = tx.amount - tx.refundedAmount;
                    this.#ui.openModal(`Refund Transaction ${tx.transactionId}`, `
                        <form id="refModalForm">
                            <div class="form-group"><label class="form-label">Refund Amount (Max ${this.#ui.money(rem)})</label><input class="form-control mono" id="refAmt" type="number" min="1" max="${rem}" step="0.5" value="${rem}" required></div>
                            <button class="btn btn-warn btn-full" type="submit">Confirm Refund</button>
                        </form>
                    `, (body) => {
                        body.querySelector("#refModalForm").addEventListener("submit", (e) => {
                            e.preventDefault();
                            const res = this.#adminFinanceCtrl.processRefund(tx.transactionId, body.querySelector("#refAmt").value);
                            this.#ui.closeModal();
                            this.#ui.showBanner(res.message, res.ok ? "success" : "error");
                            this.#app.render();
                        });
                    });
                });
            });
        }
    }

    SCPMS.RoleDashboardView = RoleDashboardView;
})(window.SCPMS = window.SCPMS || {});
