/* ============================================================
   SCPMS Modern SaaS View Layer (WebView)
   Left Sidebar • Pill Sub-Tabs • 1-Click Sample Pills
   Digital Wallet QR Cards • Animated Gate Barrier • Tests Tab
   ============================================================ */

class WebView {
    constructor(store, permitController, gateController, testRunner) {
        this.store = store;
        this.permitCtrl = permitController;
        this.gateCtrl = gateController;
        this.testRunner = testRunner;

        this.currentUser = null;
        this.currentRole = null;
        this.activeScreen = "login"; // "login" | "portal" | "gateSim" | "tests"
        this.activeTab = "overview";
        this.lastGateResult = null;
        this.lastPlateLookup = null;
        this.lastTestReport = null;

        this.root = document.getElementById("appRoot");
        this.sidebar = document.getElementById("sidebar");
        this.toastContainer = document.getElementById("toastContainer");
        this.modalBackdrop = document.getElementById("modalBackdrop");
        this.modalTitle = document.getElementById("modalTitle");
        this.modalBody = document.getElementById("modalBody");

        this.bindGlobalNav();
    }

    bindGlobalNav() {
        const closeMobileDrawer = () => this.sidebar.classList.remove("open");

        document.getElementById("mobileMenuBtn").addEventListener("click", () => {
            this.sidebar.classList.toggle("open");
        });

        document.getElementById("brandHomeBtn").addEventListener("click", () => {
            this.activeScreen = this.currentUser ? "portal" : "login";
            closeMobileDrawer();
            this.render();
        });

        document.getElementById("navPortalBtn").addEventListener("click", () => {
            this.activeScreen = this.currentUser ? "portal" : "login";
            closeMobileDrawer();
            this.render();
        });

        document.getElementById("navGateSimBtn").addEventListener("click", () => {
            this.activeScreen = "gateSim";
            closeMobileDrawer();
            this.render();
        });

        document.getElementById("navTestsBtn").addEventListener("click", () => {
            this.activeScreen = "tests";
            closeMobileDrawer();
            this.render();
        });

        document.getElementById("navLogoutBtn").addEventListener("click", () => {
            this.currentUser = null;
            this.currentRole = null;
            this.activeScreen = "login";
            closeMobileDrawer();
            this.showToast("Signed Out", "Returned to the Role Switcher screen.", "success");
            this.render();
        });

        document.getElementById("navResetBtn").addEventListener("click", () => {
            this.store.resetDemoData();
            this.currentUser = null;
            this.currentRole = null;
            this.activeScreen = "login";
            this.lastGateResult = null;
            this.lastPlateLookup = null;
            closeMobileDrawer();
            this.showToast("Demo Data Reset", "Zones, permits, vehicles, citations, and logs restored to clean defaults.", "success");
            this.render();
        });

        document.getElementById("modalCloseBtn").addEventListener("click", () => this.closeModal());
        this.modalBackdrop.addEventListener("click", (e) => {
            if (e.target === this.modalBackdrop) this.closeModal();
        });
    }

    /* --- Formatting & UI Helpers --- */
    esc(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    money(val) {
        return `${Number(val || 0).toFixed(2)} EGP`;
    }

    zoneLabel(z) {
        return `${z.zoneName} (${z.getAvailableSpaces()} / ${z.totalCapacity} free)`;
    }

    badgeFor(status) {
        const s = String(status || "").toLowerCase();
        if (["active", "approved", "paid", "manual override approved", "waived", "pass"].includes(s)) {
            return `<span class="badge badge-emerald">${this.esc(status)}</span>`;
        }
        if (["pending", "under review", "pending payment", "pending eligibility", "under appeal", "pending guard review", "partially refunded"].includes(s)) {
            return `<span class="badge badge-amber">${this.esc(status)}</span>`;
        }
        if (["rejected", "expired", "denied", "failed", "issued (unpaid)", "ineligible", "manual override denied", "fail"].includes(s)) {
            return `<span class="badge badge-rose">${this.esc(status)}</span>`;
        }
        if (["reduced", "refunded"].includes(s)) {
            return `<span class="badge badge-violet">${this.esc(status)}</span>`;
        }
        return `<span class="badge badge-slate">${this.esc(status)}</span>`;
    }

    renderQrSvg(codeText, size = 104) {
        const dim = 21;
        let hash = 2166136261;
        for (let i = 0; i < codeText.length; i++) {
            hash ^= codeText.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }

        const isFinder = (r, c) => {
            const inCorner = (rr, cc) => rr >= 0 && rr < 7 && cc >= 0 && cc < 7;
            const drawCorner = (rr, cc) => (
                rr === 0 || rr === 6 || cc === 0 || cc === 6 ||
                (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4)
            );
            if (inCorner(r, c)) return drawCorner(r, c);
            if (inCorner(r, c - (dim - 7))) return drawCorner(r, c - (dim - 7));
            if (inCorner(r - (dim - 7), c)) return drawCorner(r - (dim - 7), c);
            return null;
        };

        let rects = "";
        for (let r = 0; r < dim; r++) {
            for (let c = 0; c < dim; c++) {
                const finder = isFinder(r, c);
                let dark = false;
                if (finder !== null) dark = finder;
                else dark = ((Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 28) & 1) === 1;
                if (dark) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#0f172a"/>`;
            }
        }
        return `<svg viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" aria-label="QR ${this.esc(codeText)}"><rect width="${dim}" height="${dim}" fill="#ffffff"/>${rects}</svg>`;
    }

    showToast(title, message, kind = "success") {
        const el = document.createElement("div");
        el.className = `toast ${kind}`;
        el.innerHTML = `<div class="toast-title">${this.esc(title)}</div><div>${this.esc(message)}</div>`;
        this.toastContainer.appendChild(el);
        setTimeout(() => el.remove(), 4600);
    }

    handleResult(res, successTitle = "Success") {
        if (res.ok) this.showToast(successTitle, res.message, "success");
        else this.showToast("Action Blocked", res.message, "error");
        if (res.notification) {
            this.showToast(`Simulated Email/SMS → ${res.notification.recipient}`, res.notification.text, "notify");
        }
    }

    openModal(title, htmlContent, onBind) {
        this.modalTitle.textContent = title;
        this.modalBody.innerHTML = htmlContent;
        this.modalBackdrop.classList.remove("hidden");
        if (onBind) onBind(this.modalBody);
    }

    closeModal() {
        this.modalBackdrop.classList.add("hidden");
        this.modalBody.innerHTML = "";
    }

    updateSidebar() {
        const portalBtn = document.getElementById("navPortalBtn");
        const gateBtn = document.getElementById("navGateSimBtn");
        const testsBtn = document.getElementById("navTestsBtn");
        const portalLabel = document.getElementById("navPortalLabel");

        portalBtn.classList.toggle("active", this.activeScreen === "login" || this.activeScreen === "portal");
        gateBtn.classList.toggle("active", this.activeScreen === "gateSim");
        testsBtn.classList.toggle("active", this.activeScreen === "tests");

        const flaggedCount = this.store.gateLogs.filter((l) => l.isFlagged()).length;
        const flaggedPill = document.getElementById("navFlaggedPill");
        flaggedPill.textContent = String(flaggedCount);
        flaggedPill.classList.toggle("hidden", flaggedCount === 0);

        const userCard = document.getElementById("sidebarUserCard");
        const logoutBtn = document.getElementById("navLogoutBtn");
        if (this.currentUser) {
            portalLabel.textContent = "My Dashboard";
            userCard.classList.remove("hidden");
            logoutBtn.classList.remove("hidden");
            document.getElementById("sidebarUserName").textContent = this.currentUser.fullName;
            document.getElementById("sidebarUserRole").textContent = this.currentRole;
            const initials = this.currentUser.fullName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
            document.getElementById("sidebarUserInitials").textContent = initials;
        } else {
            portalLabel.textContent = "Role Switcher";
            userCard.classList.add("hidden");
            logoutBtn.classList.add("hidden");
        }
    }

    render() {
        this.store.refreshPermitExpirations();
        this.updateSidebar();

        if (this.activeScreen === "gateSim") this.renderGateSimulator();
        else if (this.activeScreen === "tests") this.renderAutomatedTestsTab();
        else if (!this.currentUser || this.activeScreen === "login") this.renderLoginScreen();
        else this.renderRolePortal();
    }

    renderZonesGridHtml() {
        return `
            <div class="grid-3" style="margin-bottom:20px;">
                ${this.store.zones.map((z) => {
                    const free = z.getAvailableSpaces();
                    const pct = z.totalCapacity > 0 ? Math.round((z.currentOccupancy / z.totalCapacity) * 100) : 0;
                    const fillClass = free === 0 ? "full" : (pct >= 80 ? "warn" : "");
                    return `
                        <div class="zone-card">
                            <div class="zone-head">
                                <div>
                                    <div class="zone-name">${this.esc(z.zoneName)}</div>
                                    <div style="margin-top:5px; display:flex; gap:6px; flex-wrap:wrap;">
                                        <span class="badge badge-slate">${this.esc(z.zoneId)}</span>
                                        ${z.isFacultyOnly ? '<span class="badge badge-violet">Faculty-Only</span>' : '<span class="badge badge-blue">General Access</span>'}
                                        ${free === 0 ? '<span class="badge badge-rose">Full</span>' : ""}
                                    </div>
                                </div>
                                <div class="zone-free-num">${free} <span>/ ${z.totalCapacity} free</span></div>
                            </div>
                            <div class="progress-track">
                                <div class="progress-fill ${fillClass}" style="width:${Math.min(100, pct)}%;"></div>
                            </div>
                            <div style="display:flex; justify-content:space-between; font-size:0.76rem; color:#64748b;">
                                <span>Occupied: ${z.currentOccupancy}</span>
                                <span>${pct}% full</span>
                            </div>
                        </div>
                    `;
                }).join("")}
            </div>
        `;
    }

    renderWalletCardHtml(pass, subtitleLabel, accessBadge) {
        const plate = pass.getAuthorizedPlate();
        return `
            <div class="wallet-card">
                <div class="wallet-top">
                    <div>
                        <div class="wallet-top-title">${this.esc(subtitleLabel)} • ${this.esc(pass.passId)}</div>
                        <div class="wallet-top-sub">Cairo University Digital Parking Pass</div>
                    </div>
                    ${this.badgeFor(pass.status)}
                </div>
                <div class="wallet-body">
                    <div class="wallet-qr">${this.renderQrSvg(pass.qrCode, 100)}</div>
                    <div class="wallet-info">
                        <div class="wallet-plate">${this.esc(plate)}</div>
                        <div>${accessBadge}</div>
                        <div style="font-size:0.82rem; color:#475569;">Valid: <strong>${this.esc(pass.validFrom)}</strong> to <strong>${this.esc(pass.validUntil)}</strong></div>
                        <div class="wallet-qr-token">Token: ${this.esc(pass.qrCode)}</div>
                    </div>
                </div>
            </div>
        `;
    }

    /* ============================================================
       1. LOGIN & ROLE SWITCHER SCREEN
       ============================================================ */
    renderLoginScreen() {
        const roles = [
            {
                badge: "Student • S1",
                name: "Ahmed Ali",
                desc: "Register personal vehicles, apply for semester/annual permits, view digital QR passes, and manage fines or appeals.",
                cred: "stu101",
                btnLabel: "Sign In as Student",
                btnClass: "btn-primary",
                iconClass: "role-icon-blue",
                actionAttr: `data-sso-login="stu101"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>`
            },
            {
                badge: "Staff / Host • S2 & S8",
                name: "Dr. Mona Hassan",
                desc: "Access faculty-only parking permits, renew expired passes, update vehicle records, and pre-register official campus visitors.",
                cred: "stf201",
                btnLabel: "Sign In as Staff",
                btnClass: "btn-primary",
                iconClass: "role-icon-blue",
                actionAttr: `data-sso-login="stf201"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>`
            },
            {
                badge: "Visitor • S3",
                name: "Khaled Guest",
                desc: "Enter the temporary Guest Portal with a one-time link token to pay for a short-term pass and receive an instant QR code.",
                cred: "VIS-TOKEN-01",
                btnLabel: "Sign In as Visitor",
                btnClass: "btn-dark",
                iconClass: "role-icon-violet",
                actionAttr: `data-visitor-login="VIS-TOKEN-01"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
            },
            {
                badge: "Officer / Guard • S4",
                name: "Officer Tarek",
                desc: "Look up parked plates, issue digital citations with photographic evidence, and approve flagged low-confidence gate reads.",
                cred: "off301",
                btnLabel: "Sign In as Officer",
                btnClass: "btn-warning",
                iconClass: "role-icon-amber",
                actionAttr: `data-sso-login="off301"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
            },
            {
                badge: "Supervisor • S7",
                name: "Supervisor Hany",
                desc: "Review driver violation appeals and uphold, reduce, or waive fines with mandatory written justification.",
                cred: "sup401",
                btnLabel: "Sign In as Supervisor",
                btnClass: "btn-success",
                iconClass: "role-icon-emerald",
                actionAttr: `data-sso-login="sup401"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l7 4v5c0 5-3.5 7.5-7 9-3.5-1.5-7-4-7-9V7l7-4z"/><path d="M9 12l2 2 4-4"/></svg>`
            },
            {
                badge: "Administrator • S5",
                name: "Admin Sara",
                desc: "Approve vehicle registrations, configure zone capacities, fees, fine rates, ANPR threshold, and view occupancy reports.",
                cred: "adm501",
                btnLabel: "Sign In as Admin",
                btnClass: "btn-dark",
                iconClass: "role-icon-slate",
                actionAttr: `data-sso-login="adm501"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
            },
            {
                badge: "Finance Staff • S6",
                name: "Nadia Finance",
                desc: "Audit payment transaction logs, process full or partial refunds on appealed citations, and view revenue summaries.",
                cred: "fin601",
                btnLabel: "Sign In as Finance Staff",
                btnClass: "btn-success",
                iconClass: "role-icon-emerald",
                actionAttr: `data-sso-login="fin601"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`
            },
            {
                badge: "Inactive Demo • AT-02",
                name: "Omar Graduated",
                desc: "Graduated student marked inactive in SIS/HR—click to test automated FR01 / AT-02 access denial.",
                cred: "stu999",
                btnLabel: "Test Inactive Denial",
                btnClass: "btn-danger",
                iconClass: "role-icon-rose",
                actionAttr: `data-sso-login="stu999"`,
                icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`
            }
        ];

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Campus Parking &amp; Permit Portal</h1>
                    <p class="page-subtitle">Choose a role below to explore its dashboard, launch the ANPR Gate Simulator, or run the 7 automated acceptance tests.</p>
                </div>
                <div class="btn-group">
                    <button class="btn btn-secondary" id="quickGateBtn" type="button">Open Gate Simulator</button>
                    <button class="btn btn-primary" id="quickTestsBtn" type="button">Run Automated Tests</button>
                </div>
            </div>

            ${this.renderZonesGridHtml()}

            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">Quick Role Switcher (Demo Accounts)</div>
                        <div class="card-desc">Pre-seeded accounts synchronized with the C++ console prototype</div>
                    </div>
                </div>
                <div class="grid-4">
                    ${roles.map((r) => `
                        <div class="role-card">
                            <div>
                                <div class="role-icon-box ${r.iconClass}">${r.icon}</div>
                                <div style="margin-bottom:6px;"><span class="badge badge-slate">${r.badge}</span></div>
                                <h3>${r.name}</h3>
                                <p>${r.desc}</p>
                            </div>
                            <div>
                                <div style="margin-bottom:10px;"><span class="code-chip">${r.cred}</span></div>
                                <button class="btn ${r.btnClass}" style="width:100%;" type="button" ${r.actionAttr}>${r.btnLabel}</button>
                            </div>
                        </div>
                    `).join("")}
                </div>
            </div>

            <div class="grid-2">
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">University SSO Sign-In (FR01 / UC01)</div>
                            <div class="card-desc">Authenticate active students, faculty, and campus operations staff</div>
                        </div>
                    </div>
                    <form id="manualSsoForm">
                        <div class="form-group">
                            <label for="ssoInput">University SSO ID</label>
                            <input class="form-control" id="ssoInput" placeholder="Enter SSO ID (e.g., stu101)" required>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" data-fill-target="ssoInput" data-fill-val="stu101">Student: stu101</button>
                                <button type="button" class="sample-pill" data-fill-target="ssoInput" data-fill-val="stf201">Staff: stf201</button>
                                <button type="button" class="sample-pill pill-rose" data-fill-target="ssoInput" data-fill-val="stu999">Inactive: stu999</button>
                            </div>
                        </div>
                        <button class="btn btn-primary" type="submit">Authenticate via SSO</button>
                    </form>
                </div>

                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Visitor One-Time Link Access (FR01 / AT-03)</div>
                            <div class="card-desc">External visitors access the guest portal with an SMS/Email token</div>
                        </div>
                    </div>
                    <form id="manualVisitorForm">
                        <div class="form-group">
                            <label for="visitorTokenInput">One-Time Token</label>
                            <input class="form-control" id="visitorTokenInput" placeholder="Enter one-time token" required>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" data-fill-target="visitorTokenInput" data-fill-val="VIS-TOKEN-01">Valid: VIS-TOKEN-01</button>
                                <button type="button" class="sample-pill pill-rose" data-fill-target="visitorTokenInput" data-fill-val="EXPIRED-999">Invalid: EXPIRED-999</button>
                            </div>
                        </div>
                        <button class="btn btn-dark" type="submit">Verify Visitor Token</button>
                    </form>
                </div>
            </div>
        `;

        document.getElementById("quickGateBtn").addEventListener("click", () => { this.activeScreen = "gateSim"; this.render(); });
        document.getElementById("quickTestsBtn").addEventListener("click", () => { this.activeScreen = "tests"; this.render(); });

        this.root.querySelectorAll("[data-sso-login]").forEach((btn) => {
            btn.addEventListener("click", () => this.performSsoLogin(btn.dataset.ssoLogin));
        });
        this.root.querySelectorAll("[data-visitor-login]").forEach((btn) => {
            btn.addEventListener("click", () => this.performVisitorLogin(btn.dataset.visitorLogin));
        });
        this.bindSampleFillPills();

        document.getElementById("manualSsoForm").addEventListener("submit", (e) => {
            e.preventDefault();
            this.performSsoLogin(document.getElementById("ssoInput").value);
        });
        document.getElementById("manualVisitorForm").addEventListener("submit", (e) => {
            e.preventDefault();
            this.performVisitorLogin(document.getElementById("visitorTokenInput").value);
        });
    }

    performSsoLogin(ssoId) {
        const res = this.permitCtrl.loginSso(ssoId);
        this.handleResult(res, "SSO Login");
        if (res.ok) {
            this.currentUser = res.user;
            this.currentRole = res.roleType;
            this.activeScreen = "portal";
            this.activeTab = this.defaultTabForRole(res.roleType);
            this.render();
        }
    }

    performVisitorLogin(token) {
        const res = this.permitCtrl.loginVisitorToken(token);
        this.handleResult(res, "Visitor Access");
        if (res.ok) {
            this.currentUser = res.user;
            this.currentRole = "Visitor";
            this.activeScreen = "portal";
            this.activeTab = "overview";
            this.render();
        }
    }

    defaultTabForRole(role) {
        if (role === "ParkingAdministrator") return "approvals";
        if (role === "EnforcementOfficer") return "lookup";
        if (role === "SecuritySupervisor") return "pending";
        if (role === "FinanceStaff") return "refunds";
        return "overview";
    }

    /* ============================================================
       2. INTERACTIVE ANPR & QR GATE SIMULATOR (UC08 / UC09)
       ============================================================ */
    renderGateSimulator() {
        const res = this.lastGateResult;
        const sceneClass = res ? (res.outcome === "approved" ? "open" : res.outcome === "flagged" ? "flagged" : "") : "";
        const bannerClass = res ? res.outcome : "";
        const bannerText = res ? res.message : "Select a gate, enter a plate or QR code, adjust ANPR confidence, and trigger the barrier.";
        const carPlate = res && res.plate ? res.plate : "WAITING";
        const thresh = this.store.policies.anprConfidenceThreshold;

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">ANPR &amp; QR Gate Hardware Simulator</h1>
                    <p class="page-subtitle">Simulate vehicle entry/exit (UC08) and low-confidence Gate Guard routing (UC09) with real-time zone occupancy updates.</p>
                </div>
                <span class="badge badge-blue">ANPR Confidence Threshold: ${thresh}%</span>
            </div>

            <div class="grid-2" style="align-items:start;">
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Gate Scanner Controls</div>
                            <div class="card-desc">Test valid permits, unregistered plates, or low-confidence OCR reads</div>
                        </div>
                    </div>
                    <form id="gateSimForm">
                        <div class="form-row">
                            <div class="form-group">
                                <label for="simGateId">Campus Gate &amp; Zone</label>
                                <select class="form-control" id="simGateId">
                                    ${this.store.gates.map((g) => {
                                        const z = this.store.findZoneById(g.zoneId);
                                        const label = z ? `${g.gateId} — ${z.zoneName} (${g.direction})` : g.gateId;
                                        return `<option value="${g.gateId}">${this.esc(label)}${g.isOnline ? "" : " [OFFLINE]"}</option>`;
                                    }).join("")}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="simDirection">Gate Direction</label>
                                <select class="form-control" id="simDirection">
                                    <option value="Entry">Entry (-1 free space)</option>
                                    <option value="Exit">Exit (+1 free space)</option>
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="simMethod">Verification Method</label>
                            <select class="form-control" id="simMethod">
                                <option value="ANPR">ANPR Camera Plate Recognition (X2)</option>
                                <option value="QR">Digital Permit / Visitor QR Scan</option>
                            </select>
                        </div>

                        <div id="anprControls">
                            <div class="form-group">
                                <label for="simPlate">Vehicle License Plate</label>
                                <input class="form-control" id="simPlate" value="ABC123" placeholder="Enter plate (e.g., ABC123)">
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="simPlate" data-fill-val="ABC123">Valid: ABC123</button>
                                    <button type="button" class="sample-pill pill-rose" data-fill-target="simPlate" data-fill-val="UNREG999">Unregistered: UNREG999</button>
                                    <button type="button" class="sample-pill pill-amber" data-fill-target="simPlate" data-fill-val="STF456">Expired: STF456</button>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="simConfidence">ANPR Confidence Score: <strong id="confValText">95%</strong></label>
                                <input type="range" min="0" max="100" value="95" class="confidence-slider" id="simConfidence">
                                <div class="sample-row">
                                    <span class="sample-label">Presets:</span>
                                    <button type="button" class="sample-pill" data-set-conf="95">High Confidence (95%)</button>
                                    <button type="button" class="sample-pill pill-amber" data-set-conf="60">Low Confidence (60% → Flag Guard)</button>
                                </div>
                            </div>
                        </div>

                        <div id="qrControls" class="hidden">
                            <div class="form-group">
                                <label for="simQr">Digital Permit / Visitor QR Code</label>
                                <input class="form-control" id="simQr" value="QR-P1-ACTIVE" placeholder="Enter QR code">
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="simQr" data-fill-val="QR-P1-ACTIVE">QR: QR-P1-ACTIVE</button>
                                    <button type="button" class="sample-pill pill-rose" data-fill-target="simQr" data-fill-val="QR-INVALID-000">Invalid QR</button>
                                </div>
                            </div>
                        </div>

                        <button class="btn btn-primary" style="width:100%; margin-top:6px;" type="submit">Trigger Gate Verification</button>
                    </form>
                </div>

                <div>
                    <div class="card">
                        <div class="card-header">
                            <div class="card-title">Live Barrier Gate Hardware (X1)</div>
                            <span class="badge ${sceneClass === "open" ? "badge-emerald" : sceneClass === "flagged" ? "badge-amber" : "badge-rose"}">
                                ${sceneClass === "open" ? "Barrier Open (-75°)" : sceneClass === "flagged" ? "Manual Guard Review" : "Barrier Locked"}
                            </span>
                        </div>
                        <div class="gate-stage">
                            <div class="gate-banner ${bannerClass}">${this.esc(bannerText)}</div>
                            <div class="barrier-scene ${sceneClass}">
                                <div class="barrier-pillar"><div class="signal-lamp"></div></div>
                                <div class="barrier-arm"></div>
                                <div class="car-plate-chip">${this.esc(carPlate)}</div>
                            </div>
                            <div style="display:flex; justify-content:space-between; font-size:0.76rem; color:#94a3b8;">
                                <span>Live Gate Counter (X3) Sync</span>
                                <span>Total Gate Logs: ${this.store.gateLogs.length}</span>
                            </div>
                        </div>
                    </div>

                    <div class="card" style="padding:14px 18px;">
                        <div style="font-size:0.8rem; font-weight:700; color:#64748b; text-transform:uppercase; margin-bottom:10px;">Live Zone Space Counters</div>
                        ${this.store.zones.map((z) => `
                            <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid #f1f5f9; font-size:0.86rem;">
                                <span><strong>${this.esc(z.zoneName)}</strong></span>
                                <span class="badge ${z.getAvailableSpaces() === 0 ? "badge-rose" : "badge-emerald"}">${z.getAvailableSpaces()} / ${z.totalCapacity} free</span>
                            </div>
                        `).join("")}
                    </div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div class="card-title">Recent Gate Access Logs</div>
                    <span class="badge badge-slate">${this.store.gateLogs.length} events</span>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Log ID</th><th>Time</th><th>Gate</th><th>Dir</th><th>Zone</th><th>Plate</th><th>Confidence</th><th>Decision</th></tr></thead>
                        <tbody>
                            ${this.store.gateLogs.slice(0, 10).map((l) => `
                                <tr>
                                    <td><strong>${this.esc(l.logId)}</strong></td>
                                    <td>${this.esc(l.timestamp)}</td>
                                    <td>${this.esc(l.gateId)}</td>
                                    <td>${this.esc(l.direction)}</td>
                                    <td>${this.esc(l.zoneId)}</td>
                                    <td><span class="code-chip">${this.esc(l.capturedPlate)}</span></td>
                                    <td>${Number(l.confidenceScore).toFixed(0)}%</td>
                                    <td>${this.badgeFor(l.decision)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        const gateSelect = document.getElementById("simGateId");
        const dirSelect = document.getElementById("simDirection");
        const methodSelect = document.getElementById("simMethod");
        const confSlider = document.getElementById("simConfidence");
        const confValText = document.getElementById("confValText");

        gateSelect.addEventListener("change", () => {
            const g = this.store.findGateById(gateSelect.value);
            if (g) dirSelect.value = g.direction;
        });

        methodSelect.addEventListener("change", () => {
            const isAnpr = methodSelect.value === "ANPR";
            document.getElementById("anprControls").classList.toggle("hidden", !isAnpr);
            document.getElementById("qrControls").classList.toggle("hidden", isAnpr);
        });

        confSlider.addEventListener("input", () => { confValText.textContent = `${confSlider.value}%`; });

        this.bindSampleFillPills();
        this.root.querySelectorAll("[data-set-conf]").forEach((btn) => {
            btn.addEventListener("click", () => {
                confSlider.value = btn.dataset.setConf;
                confValText.textContent = `${btn.dataset.setConf}%`;
            });
        });

        document.getElementById("gateSimForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const result = this.gateCtrl.simulateGateEvent({
                gateId: gateSelect.value,
                directionOverride: dirSelect.value,
                method: methodSelect.value,
                plateInput: document.getElementById("simPlate").value,
                qrInput: document.getElementById("simQr").value,
                confidence: confSlider.value
            });
            this.lastGateResult = result;
            this.handleResult(result, "Gate Simulator");
            this.render();
        });
    }

    /* ============================================================
       3. IN-BROWSER AUTOMATED ACCEPTANCE TESTS TAB (tests.js)
       ============================================================ */
    renderAutomatedTestsTab() {
        const rep = this.lastTestReport;
        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Automated Acceptance Tests (Section 10)</h1>
                    <p class="page-subtitle">Run 7 live acceptance tests in an isolated sandbox—your active demo data in localStorage is automatically snapshotted and restored.</p>
                </div>
                <button class="btn btn-primary" id="runAllTestsBtn" type="button">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                    Run All Acceptance Tests
                </button>
            </div>

            <div class="grid-4" style="margin-bottom:20px;">
                <div class="kpi-card">
                    <div class="kpi-label">Total Tests</div>
                    <div class="kpi-value">${rep ? rep.total : 7}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Passed</div>
                    <div class="kpi-value" style="color:#059669;">${rep ? rep.passed : "—"}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Failed</div>
                    <div class="kpi-value" style="color:${rep && rep.failed > 0 ? "#e11d48" : "#64748b"};">${rep ? rep.failed : "—"}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Duration</div>
                    <div class="kpi-value">${rep ? `${rep.durationMs} ms` : "—"}</div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">Acceptance Test Results</div>
                        <div class="card-desc">${rep ? `Executed ${rep.total} tests in ${rep.durationMs} ms — live session state preserved.` : 'Click "Run All Acceptance Tests" above to verify AT-01 through AT-13.'}</div>
                    </div>
                    ${rep ? (rep.failed === 0 ? '<span class="badge badge-emerald">ALL PASSED</span>' : '<span class="badge badge-rose">FAILURES DETECTED</span>') : '<span class="badge badge-slate">Not Run Yet</span>'}
                </div>

                ${rep ? rep.results.map((r) => `
                    <div class="test-card ${r.passed ? "pass" : "fail"}">
                        <div class="test-card-head">
                            <div>
                                <span class="code-chip">${this.esc(r.id)}</span>
                                <span class="badge badge-blue" style="margin-left:6px;">${this.esc(r.fr)}</span>
                                <strong style="margin-left:8px;">${this.esc(r.title)}</strong>
                            </div>
                            <div style="display:flex; align-items:center; gap:8px;">
                                <span style="font-size:0.76rem; color:#64748b;">${r.durationMs} ms</span>
                                ${r.passed ? '<span class="badge badge-emerald">PASS</span>' : '<span class="badge badge-rose">FAIL</span>'}
                            </div>
                        </div>
                        <div class="test-meta-grid">
                            <div><strong style="color:#475569;">Expected:</strong> ${this.esc(r.expected)}</div>
                            <div><strong style="color:#0f172a;">Actual:</strong> ${this.esc(r.actual)}</div>
                        </div>
                    </div>
                `).join("") : `
                    <div style="padding:26px; text-align:center; color:#64748b;">
                        <p style="margin-bottom:14px;">Covers <strong>AT-01</strong> (Active SSO), <strong>AT-02</strong> (Inactive Denial), <strong>AT-07</strong> (Live Occupancy Entry/Exit), <strong>AT-08</strong> (Valid Gate Entry), <strong>AT-09</strong> (Unauthorized Denial), <strong>AT-10</strong> (Low-Confidence Guard Fallback), and <strong>AT-12 &amp; AT-13</strong> (Appeal &amp; Supervisor Reduction).</p>
                    </div>
                `}
            </div>
        `;

        document.getElementById("runAllTestsBtn").addEventListener("click", () => {
            this.lastTestReport = this.testRunner.runAll();
            const ok = this.lastTestReport.failed === 0;
            this.showToast(
                ok ? "Acceptance Suite Passed" : "Acceptance Suite Completed",
                `${this.lastTestReport.passed}/${this.lastTestReport.total} tests passed in ${this.lastTestReport.durationMs} ms (demo state preserved).`,
                ok ? "success" : "error"
            );
            this.render();
        });
    }

    /* ============================================================
       4. ROLE PORTALS ROUTER & VIEWS (Clean Pill Sub-Tabs)
       ============================================================ */
    renderRolePortal() {
        if (this.currentRole === "Student" || this.currentRole === "Staff") this.renderMemberPortal(this.currentUser);
        else if (this.currentRole === "Visitor") this.renderVisitorPortal(this.currentUser);
        else if (this.currentRole === "EnforcementOfficer") this.renderOfficerPortal(this.currentUser);
        else if (this.currentRole === "SecuritySupervisor") this.renderSupervisorPortal(this.currentUser);
        else if (this.currentRole === "ParkingAdministrator") this.renderAdminPortal(this.currentUser);
        else if (this.currentRole === "FinanceStaff") this.renderFinancePortal(this.currentUser);
    }

    renderMemberPortal(member) {
        const isStaff = member.memberType === "Staff";
        const myVehicles = this.store.vehicles.filter((v) => v.ownerId === member.userId);
        const approvedVehicles = myVehicles.filter((v) => v.approvalStatus === "approved");
        const myPermits = this.store.passes.filter((p) => p instanceof ParkingPermit && p.ownerId === member.userId);
        const activePermits = myPermits.filter((p) => p.status === "active");
        const plates = this.gateCtrl.getUserPlates(member);
        const myCitations = this.store.citations.filter((c) => plates.includes(c.citedPlate));
        const unpaidBalance = myCitations
            .filter((c) => c.status === "issued (unpaid)" || (c.status === "reduced" && !c.wasPaid))
            .reduce((sum, c) => sum + c.fineAmount, 0);
        const sponsored = this.store.passes.filter((p) => p instanceof VisitorPass && p.sponsorHostId === member.userId);

        let bodyHtml = "";

        if (this.activeTab === "overview") {
            bodyHtml = `
                ${this.renderZonesGridHtml()}

                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">My Digital Wallet QR Passes</div>
                            <div class="card-desc">Scan these active passes at campus barrier gates (UC08)</div>
                        </div>
                        <span class="badge badge-emerald">${activePermits.length} Active</span>
                    </div>
                    ${activePermits.length ? `
                        <div class="grid-2">
                            ${activePermits.map((p) => this.renderWalletCardHtml(
                                p,
                                `${p.permitTier} Permit`,
                                p.facultyZoneAccess
                                    ? '<span class="badge badge-violet">Includes Faculty-Only Zones</span>'
                                    : '<span class="badge badge-blue">General Campus Zones</span>'
                            )).join("")}
                        </div>
                    ` : '<p style="color:#64748b;">No active digital permits right now. Switch to the <strong>Vehicles &amp; Permits</strong> tab to apply or renew.</p>'}
                </div>
            `;
        } else if (this.activeTab === "vehicles") {
            bodyHtml = `
                <div class="grid-2">
                    <div class="card">
                        <div class="card-header"><div class="card-title">Register a New Vehicle (UC02)</div></div>
                        <form id="regVehicleForm">
                            <div class="form-group">
                                <label for="regPlate">License Plate Number</label>
                                <input class="form-control" id="regPlate" placeholder="e.g., CAI-450" required>
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="regPlate" data-fill-val="CAI-450">Car: CAI-450</button>
                                    <button type="button" class="sample-pill" data-fill-target="regPlate" data-fill-val="MOTO-77">Moto: MOTO-77</button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="regType">Vehicle Type</label>
                                <select class="form-control" id="regType">
                                    <option value="Car">Car</option>
                                    <option value="Motorcycle">Motorcycle</option>
                                </select>
                            </div>
                            <button class="btn btn-primary" type="submit">Submit for Admin Approval</button>
                        </form>
                    </div>

                    <div class="card">
                        <div class="card-header"><div class="card-title">Apply for Parking Permit (FR02 / UC04)</div></div>
                        ${approvedVehicles.length ? `
                            <form id="applyPermitForm">
                                <div class="form-group">
                                    <label for="permitVehicleSelect">Approved Vehicle</label>
                                    <select class="form-control" id="permitVehicleSelect">
                                        ${approvedVehicles.map((v) => `<option value="${v.vehicleId}">${v.vehicleId} — ${this.esc(v.plateNumber)} (${this.esc(v.vehicleType)})</option>`).join("")}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="permitTierSelect">Permit Tier</label>
                                    <select class="form-control" id="permitTierSelect">
                                        <option value="Semester">Semester — ${this.money(this.store.policies.semesterPermitFee)} (120 days)</option>
                                        <option value="Annual">Annual — ${this.money(this.store.policies.annualPermitFee)} (365 days)</option>
                                        <option value="Faculty">Faculty — ${this.money(this.store.policies.facultyPermitFee)} (365 days, Staff only)</option>
                                    </select>
                                </div>
                                <div class="form-group" style="flex-direction:row; align-items:center; gap:8px;">
                                    <input type="checkbox" id="simPermitFail">
                                    <label for="simPermitFail" style="margin:0; font-weight:500;">Simulate declined payment (tests retry flow)</label>
                                </div>
                                <button class="btn btn-primary" type="submit">Verify Eligibility &amp; Pay</button>
                            </form>
                        ` : '<p style="color:#be123c;">You need at least one approved vehicle before applying for a permit.</p>'}
                    </div>
                </div>

                <div class="grid-2">
                    <div class="card">
                        <div class="card-header"><div class="card-title">My Vehicles (${myVehicles.length})</div></div>
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>ID</th><th>Plate</th><th>Type</th><th>Status</th><th>Action</th></tr></thead>
                                <tbody>
                                    ${myVehicles.map((v) => `
                                        <tr>
                                            <td><strong>${this.esc(v.vehicleId)}</strong></td>
                                            <td><span class="code-chip">${this.esc(v.plateNumber)}</span></td>
                                            <td>${this.esc(v.vehicleType)}</td>
                                            <td>${this.badgeFor(v.approvalStatus)}</td>
                                            <td>
                                                ${v.approvalStatus === "rejected" ? `<button class="btn btn-sm btn-warning" data-resubmit-vehicle="${v.vehicleId}">Resubmit</button>` : ""}
                                                ${isStaff && v.approvalStatus === "approved" ? `<button class="btn btn-sm btn-secondary" data-staff-update-vehicle="${v.vehicleId}">Update</button>` : ""}
                                            </td>
                                        </tr>
                                    `).join("") || '<tr><td colspan="5">No vehicles registered.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="card">
                        <div class="card-header"><div class="card-title">My Permits (${myPermits.length})</div></div>
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>ID</th><th>Plate</th><th>Tier</th><th>Until</th><th>Status</th><th>Action</th></tr></thead>
                                <tbody>
                                    ${myPermits.map((p) => `
                                        <tr>
                                            <td><strong>${this.esc(p.passId)}</strong></td>
                                            <td>${this.esc(p.plateNumber)}</td>
                                            <td>${this.esc(p.permitTier)}</td>
                                            <td>${this.esc(p.validUntil)}</td>
                                            <td>${this.badgeFor(p.status)}</td>
                                            <td>
                                                ${p.status === "pending payment" ? `<button class="btn btn-sm btn-primary" data-retry-permit="${p.passId}">Retry Pay</button>` : ""}
                                                ${p.status === "expired" ? `<button class="btn btn-sm btn-success" data-renew-permit="${p.passId}">Renew</button>` : ""}
                                            </td>
                                        </tr>
                                    `).join("") || '<tr><td colspan="6">No permits yet.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
        } else if (this.activeTab === "fines") {
            bodyHtml = this.renderCitationsSectionHtml(myCitations, unpaidBalance);
        } else if (this.activeTab === "sponsor" && isStaff) {
            bodyHtml = `
                <div class="grid-2">
                    <div class="card">
                        <div class="card-header">
                            <div>
                                <div class="card-title">Pre-Register &amp; Sponsor Visitor (Host • FR03)</div>
                                <div class="card-desc">Issue an approved temporary QR pass for official university guests</div>
                            </div>
                        </div>
                        <form id="sponsorVisitorForm">
                            <div class="form-row">
                                <div class="form-group">
                                    <label for="spName">Visitor Full Name</label>
                                    <input class="form-control" id="spName" placeholder="e.g., Eng. Karim Mostafa" required>
                                </div>
                                <div class="form-group">
                                    <label for="spEmail">Visitor Email</label>
                                    <input class="form-control" id="spEmail" type="email" placeholder="guest@example.com" required>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label for="spPlate">Temporary Plate</label>
                                    <input class="form-control" id="spPlate" placeholder="e.g., VIS-777" required>
                                </div>
                                <div class="form-group">
                                    <label for="spDays">Duration (Days)</label>
                                    <input class="form-control" id="spDays" type="number" min="1" value="1" required>
                                </div>
                            </div>
                            <div class="sample-row" style="margin-bottom:12px;">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" id="fillSponsorSampleBtn">Fill Sample Guest (VIS-777)</button>
                            </div>
                            <button class="btn btn-success" type="submit">Approve &amp; Issue QR Pass</button>
                        </form>
                    </div>

                    <div class="card">
                        <div class="card-header"><div class="card-title">Sponsored Visitor Passes (${sponsored.length})</div></div>
                        ${sponsored.length ? sponsored.map((vp) => `
                            <div style="margin-bottom:14px;">
                                ${this.renderWalletCardHtml(vp, "Sponsored Visitor Pass", '<span class="badge badge-violet">Host Approved</span>')}
                            </div>
                        `).join("") : '<p style="color:#64748b;">No sponsored visitor passes issued yet.</p>'}
                    </div>
                </div>
            `;
        }

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">${this.esc(member.getRole())} Dashboard — ${this.esc(member.fullName)}</h1>
                    <p class="page-subtitle">${this.esc(member.department)} • Check live lot availability, manage vehicles &amp; QR permits, and settle citations.</p>
                </div>
                <span class="badge ${unpaidBalance > 0 ? "badge-rose" : "badge-emerald"}">Unpaid Fines: ${this.money(unpaidBalance)}</span>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview">
                    Overview &amp; My QR Pass <span class="tab-count">${activePermits.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "vehicles" ? "active" : ""}" data-tab="vehicles">
                    Vehicles &amp; Permits <span class="tab-count">${myVehicles.length + myPermits.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "fines" ? "active" : ""}" data-tab="fines">
                    Fines &amp; Appeals <span class="tab-count">${myCitations.length}</span>
                </button>
                ${isStaff ? `
                    <button class="sub-tab-btn ${this.activeTab === "sponsor" ? "active" : ""}" data-tab="sponsor">
                        Sponsor Visitor <span class="tab-count">${sponsored.length}</span>
                    </button>
                ` : ""}
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindSampleFillPills();
        this.bindMemberEvents(member);
        this.bindCitationActions(member);
    }

    bindMemberEvents(member) {
        const regForm = document.getElementById("regVehicleForm");
        if (regForm) {
            regForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.registerVehicle(member, document.getElementById("regPlate").value, document.getElementById("regType").value);
                this.handleResult(res, "Vehicle Registered");
                this.render();
            });
        }

        const applyForm = document.getElementById("applyPermitForm");
        if (applyForm) {
            applyForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.applyForPermit(
                    member,
                    document.getElementById("permitVehicleSelect").value,
                    document.getElementById("permitTierSelect").value,
                    document.getElementById("simPermitFail").checked
                );
                this.handleResult(res, "Permit Application");
                this.render();
            });
        }

        this.root.querySelectorAll("[data-retry-permit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.permitCtrl.retryPendingPermit(member, btn.dataset.retryPermit, false), "Payment Confirmed");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-renew-permit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.permitCtrl.renewExpiredPermit(member, btn.dataset.renewPermit, false), "Permit Renewed");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-resubmit-vehicle]").forEach((btn) => {
            btn.addEventListener("click", () => this.openVehicleEditModal(member, btn.dataset.resubmitVehicle, false));
        });

        this.root.querySelectorAll("[data-staff-update-vehicle]").forEach((btn) => {
            btn.addEventListener("click", () => this.openVehicleEditModal(member, btn.dataset.staffUpdateVehicle, true));
        });

        const fillSp = document.getElementById("fillSponsorSampleBtn");
        if (fillSp) {
            fillSp.addEventListener("click", () => {
                document.getElementById("spName").value = "Eng. Karim Mostafa";
                document.getElementById("spEmail").value = "karim.guest@example.com";
                document.getElementById("spPlate").value = "VIS-777";
                document.getElementById("spDays").value = "2";
            });
        }

        const spForm = document.getElementById("sponsorVisitorForm");
        if (spForm) {
            spForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.sponsorVisitorPass(
                    member,
                    document.getElementById("spName").value,
                    document.getElementById("spEmail").value,
                    "01000000099",
                    document.getElementById("spPlate").value,
                    document.getElementById("spDays").value
                );
                this.handleResult(res, "Visitor Pass Sponsored");
                this.render();
            });
        }
    }

    openVehicleEditModal(member, vehicleId, isStaffUpdate) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v) return;
        this.openModal(isStaffUpdate ? `Update Approved Vehicle (${v.vehicleId})` : `Resubmit Rejected Vehicle (${v.vehicleId})`, `
            <form id="modalVehicleForm">
                <div class="form-group">
                    <label>License Plate</label>
                    <input class="form-control" id="mvPlate" value="${this.esc(v.plateNumber)}" required>
                </div>
                <div class="form-group">
                    <label>Vehicle Type</label>
                    <select class="form-control" id="mvType">
                        <option value="Car" ${v.vehicleType === "Car" ? "selected" : ""}>Car</option>
                        <option value="Motorcycle" ${v.vehicleType === "Motorcycle" ? "selected" : ""}>Motorcycle</option>
                    </select>
                </div>
                <button class="btn btn-primary" type="submit">Save &amp; Submit for Review</button>
            </form>
        `, (body) => {
            body.querySelector("#modalVehicleForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const plate = body.querySelector("#mvPlate").value;
                const type = body.querySelector("#mvType").value;
                const res = isStaffUpdate
                    ? this.permitCtrl.updateApprovedVehicleStaff(member, vehicleId, plate, type)
                    : this.permitCtrl.resubmitRejectedVehicle(member, vehicleId, plate, type);
                this.closeModal();
                this.handleResult(res, "Vehicle Updated");
                this.render();
            });
        });
    }

    /* --- Visitor Portal --- */
    renderVisitorPortal(visitor) {
        const myPasses = this.store.passes.filter((p) => p instanceof VisitorPass && p.visitorId === visitor.userId);
        const plates = this.gateCtrl.getUserPlates(visitor);
        const myCitations = this.store.citations.filter((c) => plates.includes(c.citedPlate));
        const unpaidBalance = myCitations
            .filter((c) => c.status === "issued (unpaid)" || (c.status === "reduced" && !c.wasPaid))
            .reduce((sum, c) => sum + c.fineAmount, 0);

        let bodyHtml = "";
        if (this.activeTab === "overview") {
            bodyHtml = `
                ${this.renderZonesGridHtml()}
                <div class="card">
                    <div class="card-header">
                        <div class="card-title">My Digital Visitor Passes</div>
                        <span class="badge badge-violet">${myPasses.length} Pass(es)</span>
                    </div>
                    ${myPasses.length ? `
                        <div class="grid-2">
                            ${myPasses.map((vp) => this.renderWalletCardHtml(
                                vp,
                                "Temporary Visitor Pass",
                                vp.isHostSponsored ? '<span class="badge badge-violet">Host Sponsored</span>' : '<span class="badge badge-blue">Self-Registered Paid</span>'
                            )).join("")}
                        </div>
                    ` : '<p style="color:#64748b;">You have no temporary visitor pass yet. Open the <strong>Request New Pass</strong> tab to purchase one.</p>'}
                </div>
            `;
        } else if (this.activeTab === "request") {
            bodyHtml = `
                <div class="card" style="max-width:560px;">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Request Temporary Visitor Pass (FR03 / UC06)</div>
                            <div class="card-desc">Daily entry rate: ${this.money(this.store.policies.visitorDailyFee)} • Instant QR delivery</div>
                        </div>
                    </div>
                    <form id="visitorPassForm">
                        <div class="form-group">
                            <label for="vpPlate">Temporary License Plate</label>
                            <input class="form-control" id="vpPlate" placeholder="e.g., GST-200" required>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" data-fill-target="vpPlate" data-fill-val="GST-200">Guest Car: GST-200</button>
                                <button type="button" class="sample-pill" data-fill-target="vpPlate" data-fill-val="VIS-505">Guest Car: VIS-505</button>
                            </div>
                        </div>
                        <div class="form-group">
                            <label for="vpDays">Duration (Days)</label>
                            <input class="form-control" id="vpDays" type="number" min="1" max="14" value="1" required>
                        </div>
                        <button class="btn btn-primary" type="submit">Pay Entry Fee &amp; Generate QR Pass</button>
                    </form>
                </div>
            `;
        } else {
            bodyHtml = this.renderCitationsSectionHtml(myCitations, unpaidBalance);
        }

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Visitor Guest Portal — ${this.esc(visitor.fullName)}</h1>
                    <p class="page-subtitle">Authenticated via one-time token ${this.esc(visitor.oneTimeToken)} • Request short-term parking passes and view digital QR codes.</p>
                </div>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview">
                    Overview &amp; Digital Pass <span class="tab-count">${myPasses.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "request" ? "active" : ""}" data-tab="request">
                    Request New Pass
                </button>
                <button class="sub-tab-btn ${this.activeTab === "fines" ? "active" : ""}" data-tab="fines">
                    Fines &amp; Appeals <span class="tab-count">${myCitations.length}</span>
                </button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindSampleFillPills();
        this.bindCitationActions(visitor);

        const vpForm = document.getElementById("visitorPassForm");
        if (vpForm) {
            vpForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.requestVisitorPassSelfReg(
                    visitor,
                    document.getElementById("vpPlate").value,
                    document.getElementById("vpDays").value,
                    false
                );
                this.handleResult(res, "Visitor Pass Active");
                if (res.ok) this.activeTab = "overview";
                this.render();
            });
        }
    }

    /* --- Shared Citations & Appeals Table --- */
    renderCitationsSectionHtml(citations, unpaidBalance) {
        return `
            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">Citations &amp; Appeals (FR08 / UC12–UC14)</div>
                        <div class="card-desc">Pay unpaid citations or submit an online appeal (both unpaid and paid citations are appealable)</div>
                    </div>
                    <span class="badge ${unpaidBalance > 0 ? "badge-rose" : "badge-emerald"}">Unpaid: ${this.money(unpaidBalance)}</span>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Violation</th><th>Fine</th><th>Status</th><th>Evidence</th><th>Actions</th></tr></thead>
                        <tbody>
                            ${citations.map((c) => {
                                const canPay = c.status === "issued (unpaid)" || (c.status === "reduced" && !c.wasPaid);
                                const hasAppeal = Boolean(this.store.findAppealByCitationId(c.citationId));
                                const canApp = !hasAppeal && c.canAppeal(this.store.getCurrentDate());
                                return `
                                    <tr>
                                        <td><strong>${this.esc(c.citationId)}</strong></td>
                                        <td>${this.esc(c.issuedAt)}</td>
                                        <td><span class="code-chip">${this.esc(c.citedPlate)}</span></td>
                                        <td>${this.esc(c.violationType)}</td>
                                        <td><strong>${this.money(c.fineAmount)}</strong></td>
                                        <td>${this.badgeFor(c.status)}</td>
                                        <td style="color:#64748b; font-size:0.8rem;">${this.esc(c.evidenceNote)}</td>
                                        <td>
                                            <div class="btn-group">
                                                ${canPay ? `<button class="btn btn-sm btn-success" data-pay-cit="${c.citationId}">Pay Fine</button>` : ""}
                                                ${canApp ? `<button class="btn btn-sm btn-warning" data-appeal-cit="${c.citationId}">Submit Appeal</button>` : ""}
                                                ${hasAppeal ? '<span style="font-size:0.75rem; color:#64748b;">Appealed</span>' : ""}
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join("") || '<tr><td colspan="8">No citations recorded for your account.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    bindCitationActions(user) {
        this.root.querySelectorAll("[data-pay-cit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.gateCtrl.payCitation(user, btn.dataset.payCit, false), "Fine Paid");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-appeal-cit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const citId = btn.dataset.appealCit;
                this.openModal(`Submit Violation Appeal (${citId})`, `
                    <form id="modalAppealForm">
                        <div class="form-group">
                            <label>Appeal Reason &amp; Supporting Details</label>
                            <textarea class="form-control" id="appealReasonInput" rows="3" placeholder="Explain why this fine should be reviewed..." required></textarea>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" id="fillAppealSampleBtn">Entered Zone B by mistake (first offense)</button>
                            </div>
                        </div>
                        <button class="btn btn-warning" type="submit">Submit Appeal</button>
                    </form>
                `, (body) => {
                    body.querySelector("#fillAppealSampleBtn").addEventListener("click", () => {
                        body.querySelector("#appealReasonInput").value = "Entered Zone B briefly by mistake; first offense with an active student permit.";
                    });
                    body.querySelector("#modalAppealForm").addEventListener("submit", (e) => {
                        e.preventDefault();
                        const res = this.gateCtrl.submitAppeal(user, citId, body.querySelector("#appealReasonInput").value);
                        this.closeModal();
                        this.handleResult(res, "Appeal Submitted");
                        this.render();
                    });
                });
            });
        });
    }

    /* --- Enforcement Officer / Gate Guard Portal --- */
    renderOfficerPortal(officer) {
        const flagged = this.store.gateLogs.filter((l) => l.isFlagged());
        const lookup = this.lastPlateLookup;

        let bodyHtml = "";
        if (this.activeTab === "lookup") {
            bodyHtml = `
                <div class="grid-2">
                    <div class="card">
                        <div class="card-header">
                            <div>
                                <div class="card-title">Quick Plate Validity Check (FR07)</div>
                                <div class="card-desc">Scan or type a parked vehicle plate to verify permit authorization</div>
                            </div>
                        </div>
                        <form id="plateLookupForm">
                            <div class="form-group">
                                <label for="offPlate">License Plate Number</label>
                                <input class="form-control" id="offPlate" value="${lookup ? this.esc(lookup.plate) : ""}" placeholder="e.g., ABC123" required>
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="offPlate" data-fill-val="ABC123">Valid: ABC123</button>
                                    <button type="button" class="sample-pill pill-rose" data-fill-target="offPlate" data-fill-val="UNREG999">Unregistered: UNREG999</button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="offZone">Parking Zone Checked</label>
                                <select class="form-control" id="offZone">
                                    ${this.store.zones.map((z) => `<option value="${z.zoneId}" ${z.zoneId === officer.assignedZone ? "selected" : ""}>${this.esc(this.zoneLabel(z))}</option>`).join("")}
                                </select>
                            </div>
                            <button class="btn btn-dark" type="submit">Check Permit Status</button>
                        </form>
                        ${lookup ? `
                            <div style="margin-top:14px; padding:12px 14px; border-radius:10px; font-weight:600; font-size:0.86rem; background:${lookup.authorized ? "#d1fae5" : "#ffe4e6"}; color:${lookup.authorized ? "#065f46" : "#9f1239"};">
                                ${this.esc(lookup.message)}
                            </div>
                        ` : ""}
                    </div>

                    <div class="card">
                        <div class="card-header">
                            <div>
                                <div class="card-title">Issue Digital Citation (UC11)</div>
                                <div class="card-desc">Auto-applies configured fine rate: ${this.money(this.store.policies.defaultFineRate)}</div>
                            </div>
                        </div>
                        <form id="issueCitationForm">
                            <div class="form-row">
                                <div class="form-group">
                                    <label for="citPlate">Cited Plate</label>
                                    <input class="form-control" id="citPlate" value="${lookup ? this.esc(lookup.plate) : ""}" placeholder="e.g., UNREG999" required>
                                </div>
                                <div class="form-group">
                                    <label for="citZone">Zone</label>
                                    <select class="form-control" id="citZone">
                                        ${this.store.zones.map((z) => `<option value="${z.zoneId}">${this.esc(z.zoneName)}</option>`).join("")}
                                    </select>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="citViolation">Violation Type</label>
                                <select class="form-control" id="citViolation">
                                    <option value="No Valid Permit">No Valid Permit</option>
                                    <option value="Unauthorized Zone">Unauthorized Zone (Faculty-Only)</option>
                                    <option value="Expired Permit">Expired Permit</option>
                                    <option value="Blocking Lane / Double Parked">Blocking Lane / Double Parked</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="citEvidence">Photographic Evidence Reference (Mandatory)</label>
                                <input class="form-control" id="citEvidence" placeholder="e.g., photo_plate_zone2.jpg" required>
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="citEvidence" data-fill-val="photo_violation_evidence.jpg">photo_violation_evidence.jpg</button>
                                </div>
                            </div>
                            <button class="btn btn-danger" style="width:100%;" type="submit">Issue Citation (${this.money(this.store.policies.defaultFineRate)})</button>
                        </form>
                    </div>
                </div>
            `;
        } else if (this.activeTab === "guard") {
            bodyHtml = `
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Manual Gate Guard Verification Queue (FR06 / UC09)</div>
                            <div class="card-desc">Low-confidence ANPR reads and offline gate events routed here for manual confirmation</div>
                        </div>
                        <span class="badge ${flagged.length ? "badge-amber" : "badge-emerald"}">${flagged.length} Flagged</span>
                    </div>
                    ${flagged.length ? flagged.map((l) => `
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:14px; border:1px solid #fcd34d; background:#fffbeb; border-radius:10px; margin-bottom:10px; flex-wrap:wrap;">
                            <div>
                                <strong>${this.esc(l.logId)}</strong> • Gate <strong>${this.esc(l.gateId)}</strong> (${this.esc(l.direction)}, ${this.esc(l.zoneId)})<br>
                                <span style="font-size:0.84rem;">Plate: <span class="code-chip">${this.esc(l.capturedPlate)}</span> • ANPR Confidence: <strong>${l.confidenceScore}%</strong></span>
                            </div>
                            <div class="btn-group">
                                <button class="btn btn-sm btn-success" data-guard-approve="${l.logId}">Approve &amp; Open Barrier</button>
                                <button class="btn btn-sm btn-danger" data-guard-deny="${l.logId}">Deny Entry</button>
                            </div>
                        </div>
                    `).join("") : '<p style="color:#64748b;">No flagged reads waiting. Tip: Open <strong>Gate Simulator</strong> in the left sidebar and test 60% confidence to route a read here.</p>'}
                </div>
            `;
        } else {
            bodyHtml = `
                <div class="card">
                    <div class="card-header"><div class="card-title">Issued Citations Log (${this.store.citations.length})</div></div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Zone</th><th>Violation</th><th>Fine</th><th>Status</th></tr></thead>
                            <tbody>
                                ${this.store.citations.map((c) => `
                                    <tr>
                                        <td><strong>${this.esc(c.citationId)}</strong></td>
                                        <td>${this.esc(c.issuedAt)}</td>
                                        <td><span class="code-chip">${this.esc(c.citedPlate)}</span></td>
                                        <td>${this.esc(c.zoneId)}</td>
                                        <td>${this.esc(c.violationType)}</td>
                                        <td>${this.money(c.fineAmount)}</td>
                                        <td>${this.badgeFor(c.status)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Enforcement Officer &amp; Gate Guard — ${this.esc(officer.fullName)}</h1>
                    <p class="page-subtitle">Badge ${this.esc(officer.badgeNumber)} • Verify parked plates, issue digital citations, and approve flagged gate reads.</p>
                </div>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "lookup" ? "active" : ""}" data-tab="lookup">
                    Plate Check &amp; Citation
                </button>
                <button class="sub-tab-btn ${this.activeTab === "guard" ? "active" : ""}" data-tab="guard">
                    Guard Review Queue <span class="tab-count">${flagged.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "recent" ? "active" : ""}" data-tab="recent">
                    Recent Citations <span class="tab-count">${this.store.citations.length}</span>
                </button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindSampleFillPills();

        const lookupForm = document.getElementById("plateLookupForm");
        if (lookupForm) {
            lookupForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.gateCtrl.lookupPlateStatus(document.getElementById("offPlate").value, document.getElementById("offZone").value);
                this.lastPlateLookup = res.ok ? res : null;
                this.render();
            });
        }

        const citForm = document.getElementById("issueCitationForm");
        if (citForm) {
            citForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.gateCtrl.issueCitation(
                    officer,
                    document.getElementById("citPlate").value,
                    document.getElementById("citZone").value,
                    document.getElementById("citViolation").value,
                    document.getElementById("citEvidence").value
                );
                this.handleResult(res, "Citation Issued");
                this.render();
            });
        }

        this.root.querySelectorAll("[data-guard-approve]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.gateCtrl.reviewFlaggedGateLog(officer, btn.dataset.guardApprove, true), "Manual Override Approved");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-guard-deny]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.gateCtrl.reviewFlaggedGateLog(officer, btn.dataset.guardDeny, false), "Manual Override Denied");
                this.render();
            });
        });
    }

    /* --- Security Supervisor Portal --- */
    renderSupervisorPortal(supervisor) {
        const pending = this.store.appeals.filter((a) => a.isPending());
        const resolved = this.store.appeals.filter((a) => !a.isPending());

        const bodyHtml = this.activeTab === "pending" ? `
            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">Pending Appeals Queue (FR09 / UC15)</div>
                        <div class="card-desc">Uphold, Reduce, or Waive appealed fines with a mandatory written justification</div>
                    </div>
                    <span class="badge ${pending.length ? "badge-amber" : "badge-emerald"}">${pending.length} Pending</span>
                </div>
                ${pending.length ? pending.map((a) => {
                    const c = this.store.findCitationById(a.citationId);
                    return `
                        <div style="border:1px solid #e2e8f0; border-radius:12px; padding:16px; margin-bottom:14px; background:#f8fafc;">
                            <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                                <div>
                                    <strong>${this.esc(a.appealId)}</strong> — Citation <strong>${this.esc(a.citationId)}</strong>
                                    ${c ? `• Plate <span class="code-chip">${this.esc(c.citedPlate)}</span> • Fine: <strong>${this.money(c.fineAmount)}</strong>` : ""}
                                </div>
                                ${c ? (c.wasPaid ? '<span class="badge badge-violet">Already Paid (Refundable)</span>' : '<span class="badge badge-rose">Unpaid</span>') : ""}
                            </div>
                            <p style="font-size:0.86rem; margin-bottom:12px;">
                                <strong>Driver Reason:</strong> ${this.esc(a.reason)}<br>
                                ${c ? `<span style="color:#64748b;">Violation: ${this.esc(c.violationType)} • Evidence: ${this.esc(c.evidenceNote)}</span>` : ""}
                            </p>
                            <form class="adjudicate-form" data-appeal-id="${a.appealId}">
                                <div class="form-row">
                                    <div class="form-group">
                                        <label>Decision</label>
                                        <select class="form-control adj-decision">
                                            <option value="Uphold">Uphold Fine</option>
                                            <option value="Reduce">Reduce Fine</option>
                                            <option value="Waive">Waive Fine (0 EGP)</option>
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label>Reduced Amount (if Reduce)</label>
                                        <input class="form-control adj-amount" type="number" min="0" step="10" value="${c ? Math.floor(c.fineAmount / 2) : 0}">
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label>Mandatory Reviewer Justification</label>
                                    <input class="form-control adj-just" placeholder="Enter reason for adjudication decision..." required>
                                </div>
                                <button class="btn btn-primary" type="submit">Confirm Decision</button>
                            </form>
                        </div>
                    `;
                }).join("") : '<p style="color:#64748b;">No pending appeals right now. (Sign in as Student <strong>stu101</strong> and appeal Citation CIT1 to test.)</p>'}
            </div>
        ` : `
            <div class="card">
                <div class="card-header"><div class="card-title">Resolved Appeals Audit History (${resolved.length})</div></div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Appeal ID</th><th>Citation</th><th>Decision</th><th>Justification</th><th>Citation Status</th></tr></thead>
                        <tbody>
                            ${resolved.map((a) => {
                                const c = this.store.findCitationById(a.citationId);
                                return `
                                    <tr>
                                        <td><strong>${this.esc(a.appealId)}</strong></td>
                                        <td>${this.esc(a.citationId)}</td>
                                        <td>${this.badgeFor(a.decision)}</td>
                                        <td>${this.esc(a.reviewerJustification)}</td>
                                        <td>${c ? this.badgeFor(c.status) : "-"}</td>
                                    </tr>
                                `;
                            }).join("") || '<tr><td colspan="5">No resolved appeals yet.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Security Supervisor — ${this.esc(supervisor.fullName)}</h1>
                    <p class="page-subtitle">Shift: ${this.esc(supervisor.shift)} • Review driver violation appeals fairly and record mandatory audit justifications.</p>
                </div>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "pending" ? "active" : ""}" data-tab="pending">
                    Pending Appeals <span class="tab-count">${pending.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "resolved" ? "active" : ""}" data-tab="resolved">
                    Resolved History <span class="tab-count">${resolved.length}</span>
                </button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.root.querySelectorAll(".adjudicate-form").forEach((form) => {
            form.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.gateCtrl.adjudicateAppeal(
                    supervisor,
                    form.dataset.appealId,
                    form.querySelector(".adj-decision").value,
                    form.querySelector(".adj-amount").value,
                    form.querySelector(".adj-just").value
                );
                this.handleResult(res, "Appeal Resolved");
                this.render();
            });
        });
    }

    /* --- Parking Administrator Portal --- */
    renderAdminPortal(admin) {
        const pendingVehicles = this.store.vehicles.filter((v) => v.approvalStatus === "pending" || v.approvalStatus === "under review");
        const pol = this.store.policies;
        const totalCap = this.store.zones.reduce((s, z) => s + z.totalCapacity, 0);
        const totalOcc = this.store.zones.reduce((s, z) => s + z.currentOccupancy, 0);
        const members = this.store.users.filter((u) => u instanceof UniversityMember);

        let bodyHtml = "";
        if (this.activeTab === "approvals") {
            bodyHtml = `
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Vehicle Registration Approvals (UC03)</div>
                            <div class="card-desc">Open pending vehicle submissions for review and approve or reject them</div>
                        </div>
                        <span class="badge badge-amber">${pendingVehicles.length} Pending</span>
                    </div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Vehicle ID</th><th>Plate</th><th>Type</th><th>Owner</th><th>Status</th><th>Actions</th></tr></thead>
                            <tbody>
                                ${pendingVehicles.map((v) => {
                                    const owner = this.store.findUserById(v.ownerId);
                                    return `
                                        <tr>
                                            <td><strong>${this.esc(v.vehicleId)}</strong></td>
                                            <td><span class="code-chip">${this.esc(v.plateNumber)}</span></td>
                                            <td>${this.esc(v.vehicleType)}</td>
                                            <td>${owner ? this.esc(owner.fullName) : this.esc(v.ownerId)}</td>
                                            <td>${this.badgeFor(v.approvalStatus)}</td>
                                            <td>
                                                <div class="btn-group">
                                                    ${v.approvalStatus === "pending" ? `<button class="btn btn-sm btn-secondary" data-open-veh="${v.vehicleId}">Open Review</button>` : ""}
                                                    <button class="btn btn-sm btn-success" data-approve-veh="${v.vehicleId}">Approve</button>
                                                    <button class="btn btn-sm btn-danger" data-reject-veh="${v.vehicleId}">Reject</button>
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join("") || '<tr><td colspan="6">No pending vehicle registrations.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else if (this.activeTab === "policies") {
            bodyHtml = `
                <div class="grid-2">
                    <div class="card">
                        <div class="card-header"><div class="card-title">Permit Fees, Fine Rates &amp; ANPR Threshold (FR11)</div></div>
                        <form id="policyForm">
                            <div class="form-row">
                                <div class="form-group"><label>Semester Fee (EGP)</label><input class="form-control" id="pSem" type="number" min="0" value="${pol.semesterPermitFee}" required></div>
                                <div class="form-group"><label>Annual Fee (EGP)</label><input class="form-control" id="pAnn" type="number" min="0" value="${pol.annualPermitFee}" required></div>
                            </div>
                            <div class="form-row">
                                <div class="form-group"><label>Faculty Fee (EGP)</label><input class="form-control" id="pFac" type="number" min="0" value="${pol.facultyPermitFee}" required></div>
                                <div class="form-group"><label>Visitor Daily Fee (EGP)</label><input class="form-control" id="pVis" type="number" min="0" value="${pol.visitorDailyFee}" required></div>
                            </div>
                            <div class="form-row">
                                <div class="form-group"><label>Default Fine Rate (EGP)</label><input class="form-control" id="pFine" type="number" min="0" value="${pol.defaultFineRate}" required></div>
                                <div class="form-group"><label>ANPR Threshold (%)</label><input class="form-control" id="pThresh" type="number" min="0" max="100" value="${pol.anprConfidenceThreshold}" required></div>
                            </div>
                            <button class="btn btn-primary" type="submit">Save Policy Changes</button>
                        </form>
                    </div>

                    <div class="card">
                        <div class="card-header"><div class="card-title">Zone Capacities &amp; Gate Online Status</div></div>
                        ${this.store.zones.map((z) => `
                            <form class="zone-cap-form" data-zone-id="${z.zoneId}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
                                <span style="font-weight:600; font-size:0.84rem;">${this.esc(z.zoneName)} (${z.currentOccupancy} occ)</span>
                                <div style="display:flex; gap:8px;">
                                    <input class="form-control zone-cap-input" type="number" min="${z.currentOccupancy}" value="${z.totalCapacity}" style="width:92px;">
                                    <button class="btn btn-sm btn-dark" type="submit">Save</button>
                                </div>
                            </form>
                        `).join("")}

                        <div style="border-top:1px solid #f1f5f9; margin-top:14px; padding-top:12px;">
                            <div style="font-size:0.8rem; font-weight:700; color:#64748b; margin-bottom:8px;">Barrier Gate Status (Offline → Manual Guard Fallback)</div>
                            <div class="btn-group">
                                ${this.store.gates.map((g) => `
                                    <button class="btn btn-sm ${g.isOnline ? "btn-success" : "btn-danger"}" data-toggle-gate="${g.gateId}">
                                        ${g.gateId}: ${g.isOnline ? "ONLINE" : "OFFLINE"}
                                    </button>
                                `).join("")}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        } else if (this.activeTab === "reports") {
            bodyHtml = `
                <div class="grid-3" style="margin-bottom:18px;">
                    <div class="kpi-card"><div class="kpi-label">Total Campus Capacity</div><div class="kpi-value">${totalCap}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Currently Occupied</div><div class="kpi-value">${totalOcc}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Overall Utilization</div><div class="kpi-value">${totalCap ? ((totalOcc / totalCap) * 100).toFixed(1) : 0}%</div></div>
                </div>

                <div class="card">
                    <div class="card-header"><div class="card-title">Consolidated Zone Occupancy Report (UC20)</div></div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Zone</th><th>Capacity</th><th>Occupied</th><th>Free</th><th>Utilization</th><th>Entries</th><th>Exits</th></tr></thead>
                            <tbody>
                                ${this.store.zones.map((z) => {
                                    const entries = this.store.gateLogs.filter((l) => l.zoneId === z.zoneId && l.direction === "Entry" && (l.decision === "Approved" || l.decision === "Manual Override Approved")).length;
                                    const exits = this.store.gateLogs.filter((l) => l.zoneId === z.zoneId && l.direction === "Exit" && (l.decision === "Approved" || l.decision === "Manual Override Approved")).length;
                                    return `
                                        <tr>
                                            <td><strong>${this.esc(z.zoneName)}</strong></td>
                                            <td>${z.totalCapacity}</td>
                                            <td>${z.currentOccupancy}</td>
                                            <td><strong>${z.getAvailableSpaces()}</strong></td>
                                            <td>${z.totalCapacity ? ((z.currentOccupancy / z.totalCapacity) * 100).toFixed(1) : 0}%</td>
                                            <td>${entries}</td>
                                            <td>${exits}</td>
                                        </tr>
                                    `;
                                }).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header"><div class="card-title">GateLog Audit Table (${this.store.gateLogs.length})</div></div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Log ID</th><th>Time</th><th>Gate</th><th>Dir</th><th>Zone</th><th>Plate</th><th>Confidence</th><th>Decision</th></tr></thead>
                            <tbody>
                                ${this.store.gateLogs.map((l) => `
                                    <tr>
                                        <td><strong>${this.esc(l.logId)}</strong></td>
                                        <td>${this.esc(l.timestamp)}</td>
                                        <td>${this.esc(l.gateId)}</td>
                                        <td>${this.esc(l.direction)}</td>
                                        <td>${this.esc(l.zoneId)}</td>
                                        <td><span class="code-chip">${this.esc(l.capturedPlate)}</span></td>
                                        <td>${l.confidenceScore}%</td>
                                        <td>${this.badgeFor(l.decision)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else {
            bodyHtml = `
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Simulated SIS/HR Active Membership Control (X5)</div>
                            <div class="card-desc">Deactivating a member immediately revokes their active parking permits</div>
                        </div>
                    </div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>SSO ID</th><th>Name</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                ${members.map((m) => `
                                    <tr>
                                        <td><span class="code-chip">${this.esc(m.ssoId)}</span></td>
                                        <td><strong>${this.esc(m.fullName)}</strong></td>
                                        <td>${this.esc(m.memberType)}</td>
                                        <td>${this.esc(m.department)}</td>
                                        <td>${m.isActive ? '<span class="badge badge-emerald">Active</span>' : '<span class="badge badge-rose">Inactive</span>'}</td>
                                        <td>
                                            <button class="btn btn-sm ${m.isActive ? "btn-danger" : "btn-success"}" data-toggle-sis="${m.ssoId}">
                                                ${m.isActive ? "Mark Inactive" : "Reactivate"}
                                            </button>
                                        </td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Parking Administrator — ${this.esc(admin.fullName)}</h1>
                    <p class="page-subtitle">Approve vehicles, configure campus parking policies &amp; ANPR thresholds, and monitor consolidated occupancy.</p>
                </div>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "approvals" ? "active" : ""}" data-tab="approvals">
                    Vehicle Approvals <span class="tab-count">${pendingVehicles.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "policies" ? "active" : ""}" data-tab="policies">
                    Policies &amp; Gates
                </button>
                <button class="sub-tab-btn ${this.activeTab === "reports" ? "active" : ""}" data-tab="reports">
                    Occupancy &amp; GateLogs <span class="tab-count">${this.store.gateLogs.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "sishr" ? "active" : ""}" data-tab="sishr">
                    SIS/HR Status
                </button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.root.querySelectorAll("[data-open-veh]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.permitCtrl.openVehicleForReview(btn.dataset.openVeh), "Under Review"); this.render(); });
        });
        this.root.querySelectorAll("[data-approve-veh]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.permitCtrl.decideVehicleApproval(admin, btn.dataset.approveVeh, true), "Vehicle Approved"); this.render(); });
        });
        this.root.querySelectorAll("[data-reject-veh]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.permitCtrl.decideVehicleApproval(admin, btn.dataset.rejectVeh, false), "Vehicle Rejected"); this.render(); });
        });

        const policyForm = document.getElementById("policyForm");
        if (policyForm) {
            policyForm.addEventListener("submit", (e) => {
                e.preventDefault();
                this.handleResult(this.permitCtrl.updatePolicies({
                    semesterPermitFee: document.getElementById("pSem").value,
                    annualPermitFee: document.getElementById("pAnn").value,
                    facultyPermitFee: document.getElementById("pFac").value,
                    visitorDailyFee: document.getElementById("pVis").value,
                    defaultFineRate: document.getElementById("pFine").value,
                    anprConfidenceThreshold: document.getElementById("pThresh").value
                }), "Policies Saved");
                this.render();
            });
        }

        this.root.querySelectorAll(".zone-cap-form").forEach((form) => {
            form.addEventListener("submit", (e) => {
                e.preventDefault();
                this.handleResult(this.permitCtrl.updateZoneCapacity(admin, form.dataset.zoneId, form.querySelector(".zone-cap-input").value), "Capacity Updated");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-toggle-gate]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.permitCtrl.toggleGateOnline(btn.dataset.toggleGate), "Gate Updated"); this.render(); });
        });

        this.root.querySelectorAll("[data-toggle-sis]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.permitCtrl.toggleMemberSisStatus(btn.dataset.toggleSis), "SIS/HR Updated"); this.render(); });
        });
    }

    /* --- Finance Staff Portal (S6) --- */
    renderFinancePortal(financeUser) {
        const summary = this.gateCtrl.getFinancialSummary();
        const pendingRefunds = this.store.citations.filter((c) => c.wasPaid && (c.status === "reduced" || c.status === "waived"));

        let bodyHtml = "";
        if (this.activeTab === "refunds") {
            bodyHtml = `
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">Appealed Paid Citations Awaiting Refund (UC17)</div>
                            <div class="card-desc">Process partial or full refunds via Payment Gateway for reduced/waived paid citations</div>
                        </div>
                        <span class="badge ${pendingRefunds.length ? "badge-violet" : "badge-emerald"}">${pendingRefunds.length} Pending</span>
                    </div>
                    ${pendingRefunds.length ? pendingRefunds.map((c) => {
                        const tx = this.store.findPaidTransactionByRef(c.citationId);
                        const suggested = c.originalFineAmount - c.fineAmount;
                        return `
                            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 0; border-bottom:1px solid #f1f5f9;">
                                <div><strong>${this.esc(c.citationId)}</strong> (${this.esc(c.status)}) • Suggested Refund: <strong>${this.money(suggested)}</strong></div>
                                ${tx ? `<button class="btn btn-sm btn-primary" data-quick-refund="${tx.transactionId}" data-refund-amt="${suggested}">Refund ${this.money(suggested)}</button>` : ""}
                            </div>
                        `;
                    }).join("") : '<p style="color:#64748b;">No appealed paid citations awaiting refund right now.</p>'}
                </div>
            `;
        } else if (this.activeTab === "logs") {
            bodyHtml = `
                <div class="card">
                    <div class="card-header"><div class="card-title">Payment &amp; Refund Transaction Logs (${this.store.transactions.length})</div></div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Tx ID</th><th>Date</th><th>User</th><th>Type</th><th>Ref</th><th>Paid</th><th>Refunded</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                ${this.store.transactions.map((t) => {
                                    const canRef = t.status === "Paid" || t.status === "Partially Refunded";
                                    return `
                                        <tr>
                                            <td><strong>${this.esc(t.transactionId)}</strong></td>
                                            <td>${this.esc(t.paidAt)}</td>
                                            <td>${this.esc(t.userId)}</td>
                                            <td>${this.esc(t.paymentType)}</td>
                                            <td>${this.esc(t.referenceId)}</td>
                                            <td>${this.money(t.amount)}</td>
                                            <td>${this.money(t.refundedAmount)}</td>
                                            <td>${this.badgeFor(t.status)}</td>
                                            <td>${canRef ? `<button class="btn btn-sm btn-warning" data-open-refund="${t.transactionId}">Refund</button>` : "-"}</td>
                                        </tr>
                                    `;
                                }).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else {
            bodyHtml = `
                <div class="grid-3">
                    <div class="kpi-card"><div class="kpi-label">Permits Revenue</div><div class="kpi-value">${this.money(summary.permitRev)}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Visitor Passes Revenue</div><div class="kpi-value">${this.money(summary.visitorRev)}</div></div>
                    <div class="kpi-card"><div class="kpi-label">Fines Revenue</div><div class="kpi-value">${this.money(summary.fineRev)}</div></div>
                </div>
            `;
        }

        this.root.innerHTML = `
            <div class="page-header">
                <div>
                    <h1 class="page-title">Finance Staff — ${this.esc(financeUser.fullName)} (S6)</h1>
                    <p class="page-subtitle">Audit campus parking transactions, process gateway refunds (UC17), and track net parking revenue (FR10).</p>
                </div>
            </div>

            <div class="grid-3" style="margin-bottom:20px;">
                <div class="kpi-card"><div class="kpi-label">Gross Revenue</div><div class="kpi-value">${this.money(summary.totalRev)}</div></div>
                <div class="kpi-card"><div class="kpi-label">Total Refunds (${summary.refundCount})</div><div class="kpi-value" style="color:#e11d48;">${this.money(summary.totalRef)}</div></div>
                <div class="kpi-card"><div class="kpi-label">Net Revenue</div><div class="kpi-value" style="color:#059669;">${this.money(summary.netRev)}</div></div>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "refunds" ? "active" : ""}" data-tab="refunds">
                    Refund Queue <span class="tab-count">${pendingRefunds.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "logs" ? "active" : ""}" data-tab="logs">
                    Transaction Logs <span class="tab-count">${this.store.transactions.length}</span>
                </button>
                <button class="sub-tab-btn ${this.activeTab === "summary" ? "active" : ""}" data-tab="summary">
                    Revenue Breakdown
                </button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.root.querySelectorAll("[data-quick-refund]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.gateCtrl.processRefund(btn.dataset.quickRefund, btn.dataset.refundAmt), "Refund Processed");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-open-refund]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const tx = this.store.findTransactionById(btn.dataset.openRefund);
                if (!tx) return;
                const remaining = tx.amount - tx.refundedAmount;
                this.openModal(`Process Refund (${tx.transactionId})`, `
                    <form id="modalRefundForm">
                        <div class="form-group">
                            <label>Refund Amount (Max ${this.money(remaining)})</label>
                            <input class="form-control" id="refAmtInput" type="number" min="1" max="${remaining}" step="0.5" value="${remaining}" required>
                        </div>
                        <button class="btn btn-warning" type="submit">Confirm Refund</button>
                    </form>
                `, (body) => {
                    body.querySelector("#modalRefundForm").addEventListener("submit", (e) => {
                        e.preventDefault();
                        const res = this.gateCtrl.processRefund(tx.transactionId, body.querySelector("#refAmtInput").value);
                        this.closeModal();
                        this.handleResult(res, "Refund Processed");
                        this.render();
                    });
                });
            });
        });
    }

    bindSubTabs() {
        this.root.querySelectorAll("[data-tab]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.activeTab = btn.dataset.tab;
                this.render();
            });
        });
    }

    bindSampleFillPills() {
        this.root.querySelectorAll("[data-fill-target]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = document.getElementById(btn.dataset.fillTarget);
                if (target) {
                    target.value = btn.dataset.fillVal;
                    target.focus();
                }
            });
        });
    }
}

/* ============================================================
   Bootstrap (DIP Wiring)
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
    const storageAdapter = new LocalStorageAdapter("scpms_web_state_v2");
    const store = new DataStore(storageAdapter);
    store.loadAll();

    const paymentMethod = new CardPayment();
    const gateController = new GateEnforcementController(store, paymentMethod);
    const permitController = new PermitController(store, gateController);
    const testRunner = new AcceptanceTestRunner("scpms_web_state_v2");

    const view = new WebView(store, permitController, gateController, testRunner);
    view.render();
});
