/* ============================================================
   Cairo University — SCPMS Institutional Portal View Layer
   Zero-Bloat: Pure DOM updates on user action (no setInterval)
   Covers Sign-In, Dynamic Account Creation, All 7 Role Portals,
   Gate Hardware Console, NFR & Security Monitor, and 18 Tests
   ============================================================ */

class WebView {
    constructor(store, permitController, gateController, testRunner) {
        this.store = store;
        this.permitCtrl = permitController;
        this.gateCtrl = gateController;
        this.testRunner = testRunner;

        this.currentUser = null;
        this.currentRole = null;
        this.activeView = "signin"; // "signin" | "overview" | "vehicles" | "visitors" | "citations" | "enforcement" | "appeals" | "admin" | "finance" | "gateConsole" | "nfr" | "tests"
        this.authTab = "sso";       // "sso" | "visitor"
        this.simMethod = "ANPR";    // "ANPR" | "QR"
        this.lastGateResult = null;
        this.lastPlateLookup = null;
        this.lastBenchmark = null;
        this.lastTestReport = null;
        this.lastRenderMs = 0;

        this.root = document.getElementById("appRoot");
        this.headerRight = document.getElementById("headerRight");
        this.topNavBar = document.getElementById("topNavBar");
        this.topNavLinks = document.getElementById("topNavLinks");
        this.banner = document.getElementById("statusBanner");
        this.bannerText = document.getElementById("statusBannerText");
        this.modalBackdrop = document.getElementById("modalBackdrop");
        this.modalTitle = document.getElementById("modalTitle");
        this.modalBody = document.getElementById("modalBody");

        this.bindGlobalChrome();
    }

    bindGlobalChrome() {
        document.getElementById("brandHomeBtn").addEventListener("click", () => {
            this.activeView = this.currentUser ? this.defaultViewForRole(this.currentRole) : "signin";
            this.render();
        });

        document.getElementById("statusBannerClose").addEventListener("click", () => {
            this.banner.classList.add("hidden");
        });

        document.getElementById("modalCloseBtn").addEventListener("click", () => this.closeModal());
        this.modalBackdrop.addEventListener("click", (e) => {
            if (e.target === this.modalBackdrop) this.closeModal();
        });
    }

    /* --- Helpers --- */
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

    plateText(plate) {
        return this.store.formatPlateForDisplay(plate);
    }

    userDisplayId(user) {
        if (!user) return "";
        return user.ssoId || user.badgeNumber || user.oneTimeToken || user.userId || user.accountId || "";
    }

    showBanner(message, kind = "info") {
        this.banner.className = `status-banner ${kind}`;
        this.bannerText.textContent = message;
        this.banner.classList.remove("hidden");
    }

    clearBanner() {
        this.banner.classList.add("hidden");
    }

    openModal(title, html, onBind) {
        this.modalTitle.textContent = title;
        this.modalBody.innerHTML = html;
        this.modalBackdrop.classList.remove("hidden");
        if (onBind) onBind(this.modalBody);
    }

    closeModal() {
        this.modalBackdrop.classList.add("hidden");
        this.modalBody.innerHTML = "";
    }

    downloadFile(filename, content, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    statusPill(status) {
        const s = String(status || "").toLowerCase();
        if (["open", "active", "active / verified", "approved", "paid", "manual override approved", "waived", "pass", "online", "exit granted"].includes(s)) {
            return `<span class="pill pill-ok">${this.esc(status)}</span>`;
        }
        if (["faculty only", "limited", "pending", "pending approval", "under review", "pending payment", "pending eligibility", "under appeal", "pending guard review", "partially refunded", "guard review", "estimated"].includes(s)) {
            return `<span class="pill pill-warn">${this.esc(status)}</span>`;
        }
        if (["staff only", "visitor", "visitors", "reduced", "refunded", "info"].includes(s)) {
            return `<span class="pill pill-info">${this.esc(status)}</span>`;
        }
        if (["full", "denied", "rejected", "expired", "failed", "issued (unpaid)", "unpaid", "ineligible", "manual override denied", "fail", "offline", "inactive", "cancelled", "deactivated"].includes(s)) {
            return `<span class="pill pill-err">${this.esc(status)}</span>`;
        }
        return `<span class="pill pill-neutral">${this.esc(status)}</span>`;
    }

    renderQrSvg(codeText, size = 98) {
        const dim = 21;
        const text = String(codeText || "SCPMS");
        let hash = 2166136261;
        for (let i = 0; i < text.length; i++) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }

        const isFinder = (r, c) => {
            const inCorner = (rr, cc) => rr >= 0 && rr < 7 && cc >= 0 && cc < 7;
            const draw = (rr, cc) => rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4);
            if (inCorner(r, c)) return draw(r, c);
            if (inCorner(r, c - (dim - 7))) return draw(r, c - (dim - 7));
            if (inCorner(r - (dim - 7), c)) return draw(r - (dim - 7), c);
            return null;
        };

        let rects = "";
        for (let r = 0; r < dim; r++) {
            for (let c = 0; c < dim; c++) {
                const finder = isFinder(r, c);
                const dark = finder !== null ? finder : (((Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 28) & 1) === 1);
                if (dark) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#1E2421"/>`;
            }
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" aria-label="QR Code ${this.esc(text)}"><rect width="${dim}" height="${dim}" fill="#FFFFFF"/>${rects}</svg>`;
    }

    renderBarrierSvg(outcome) {
        // Minimalist 2D line-art SVG barrier schematic with event-driven micro-animations
        if (outcome === "approved") {
            return `
                <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Barrier Open">
                    <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                    <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                    <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                    <circle cx="43" cy="76" r="4" fill="#10B981" stroke="#047857" stroke-width="1"/>
                    <g class="barrier-arm-group barrier-open-anim" style="transform-origin: 46px 76px;">
                        <rect x="46" y="72" width="76" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                        <rect x="58" y="72.5" width="10" height="7" fill="#10B981"/>
                        <rect x="78" y="72.5" width="10" height="7" fill="#10B981"/>
                        <rect x="98" y="72.5" width="10" height="7" fill="#10B981"/>
                    </g>
                    <g class="barrier-car-pass">
                        <rect x="118" y="88" width="42" height="14" rx="3" fill="#14452F" stroke="#0F3524" stroke-width="1"/>
                        <rect x="125" y="82" width="24" height="8" rx="2" fill="#14452F"/>
                        <circle cx="127" cy="103" r="3.5" fill="#1E2421"/>
                        <circle cx="151" cy="103" r="3.5" fill="#1E2421"/>
                    </g>
                    <path d="M188 92 L188 46 M183 52 L188 45 L193 52" fill="none" stroke="#047857" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            `;
        }
        if (outcome === "flagged") {
            return `
                <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Manual Guard Review">
                    <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                    <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                    <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                    <circle class="barrier-guard-lamp" cx="43" cy="76" r="4" fill="#D97706" stroke="#B45309" stroke-width="1" style="transform-origin: 43px 76px;"/>
                    <rect x="46" y="72" width="102" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                    <rect x="60" y="72.5" width="12" height="7" fill="#D97706"/>
                    <rect x="86" y="72.5" width="12" height="7" fill="#D97706"/>
                    <rect x="112" y="72.5" width="12" height="7" fill="#D97706"/>
                    <text x="158" y="80" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B45309">GUARD</text>
                </svg>
            `;
        }
        if (outcome === "denied") {
            return `
                <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Barrier Closed — Access Denied">
                    <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                    <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                    <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                    <circle cx="43" cy="76" r="4" fill="#DC2626" stroke="#B91C1C" stroke-width="1"/>
                    <g class="barrier-arm-group barrier-deny-anim" style="transform-origin: 46px 76px;">
                        <rect x="46" y="72" width="102" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                        <rect x="60" y="72.5" width="12" height="7" fill="#DC2626"/>
                        <rect x="86" y="72.5" width="12" height="7" fill="#DC2626"/>
                        <rect x="112" y="72.5" width="12" height="7" fill="#DC2626"/>
                    </g>
                    <text x="158" y="80" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B91C1C">LOCKED</text>
                </svg>
            `;
        }
        return `
            <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Barrier Standby">
                <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                <circle cx="43" cy="76" r="4" fill="#94A3B8" stroke="#475569" stroke-width="1"/>
                <rect x="46" y="72" width="102" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                <rect x="60" y="72.5" width="12" height="7" fill="#94A3B8"/>
                <rect x="86" y="72.5" width="12" height="7" fill="#94A3B8"/>
                <rect x="112" y="72.5" width="12" height="7" fill="#94A3B8"/>
            </svg>
        `;
    }

    defaultViewForRole(role) {
        if (role === "Student" || role === "Staff" || role === "Visitor") return "overview";
        if (role === "EnforcementOfficer") return "enforcement";
        if (role === "SecuritySupervisor") return "appeals";
        if (role === "ParkingAdministrator") return "admin";
        if (role === "FinanceStaff") return "finance";
        return "signin";
    }

    getNavItemsForCurrentRole() {
        const flaggedCount = this.store.gateLogs.filter((l) => l.isFlagged()).length;
        const pendingVehCount = this.store.vehicles.filter((v) => v.approvalStatus === "pending" || v.approvalStatus === "under review").length;
        const pendingAppealCount = this.store.appeals.filter((a) => a.isPending()).length;

        if (!this.currentUser) return [];

        const items = [];
        if (this.currentRole === "Student" || this.currentRole === "Staff") {
            items.push({ id: "overview", label: "Overview" });
            items.push({ id: "vehicles", label: "Vehicles & Permits" });
            if (this.currentRole === "Staff") items.push({ id: "visitors", label: "Visitor Passes" });
            items.push({ id: "citations", label: "Citations & Appeals" });
        } else if (this.currentRole === "Visitor") {
            items.push({ id: "overview", label: "Overview" });
            items.push({ id: "visitors", label: "Visitor Passes" });
            items.push({ id: "citations", label: "Citations & Appeals" });
        } else if (this.currentRole === "EnforcementOfficer") {
            items.push({ id: "enforcement", label: "Enforcement", badge: flaggedCount });
            items.push({ id: "overview", label: "Lot Availability" });
            items.push({ id: "gateConsole", label: "Gate Console", badge: 0 });
        } else if (this.currentRole === "SecuritySupervisor") {
            items.push({ id: "appeals", label: "Appeals Review", badge: pendingAppealCount });
            items.push({ id: "overview", label: "Lot Availability" });
        } else if (this.currentRole === "ParkingAdministrator") {
            items.push({ id: "admin", label: "Admin & Policies", badge: pendingVehCount });
            items.push({ id: "overview", label: "Lot Availability" });
            items.push({ id: "gateConsole", label: "Gate Console", badge: flaggedCount });
            items.push({ id: "nfr", label: "NFR & Security" });
            items.push({ id: "tests", label: "System Tests" });
        } else if (this.currentRole === "FinanceStaff") {
            items.push({ id: "finance", label: "Finance & Refunds" });
            items.push({ id: "overview", label: "Lot Availability" });
        }

        return items;
    }

    renderChrome() {
        if (!this.currentUser) {
            this.headerRight.innerHTML = `
                <button class="header-link-btn ${this.activeView === "gateConsole" ? "active" : ""}" id="hdrGateBtn" type="button">Gate Console</button>
                <button class="header-link-btn ${this.activeView === "nfr" ? "active" : ""}" id="hdrNfrBtn" type="button">NFR &amp; Security</button>
                <button class="header-link-btn ${this.activeView === "tests" ? "active" : ""}" id="hdrTestsBtn" type="button">System Tests</button>
                <button class="header-link-btn" id="hdrResetBtn" type="button">Reset Demo</button>
            `;
            document.getElementById("hdrGateBtn").addEventListener("click", () => { this.activeView = "gateConsole"; this.render(); });
            document.getElementById("hdrNfrBtn").addEventListener("click", () => { this.activeView = "nfr"; this.render(); });
            document.getElementById("hdrTestsBtn").addEventListener("click", () => { this.activeView = "tests"; this.render(); });
            document.getElementById("hdrResetBtn").addEventListener("click", () => this.resetAll());
            this.topNavBar.classList.add("hidden");
        } else {
            this.headerRight.innerHTML = `
                <span class="header-user-text">${this.esc(this.currentUser.fullName)} (<span class="mono">${this.esc(this.userDisplayId(this.currentUser))}</span>)</span>
                <span class="header-sep" aria-hidden="true">|</span>
                <button class="header-link-btn" id="hdrResetBtn" type="button">Reset Demo</button>
                <span class="header-sep" aria-hidden="true">|</span>
                <button class="header-link-btn" id="hdrSignOutBtn" type="button">Sign out</button>
            `;
            document.getElementById("hdrResetBtn").addEventListener("click", () => this.resetAll());
            document.getElementById("hdrSignOutBtn").addEventListener("click", () => {
                this.currentUser = null;
                this.currentRole = null;
                this.activeView = "signin";
                this.showBanner("Signed out of your Cairo University session.", "info");
                this.render();
            });

            const navItems = this.getNavItemsForCurrentRole();
            this.topNavLinks.innerHTML = navItems.map((item) => `
                <button class="subnav-btn ${this.activeView === item.id ? "active" : ""}" type="button" data-nav-view="${item.id}">
                    ${this.esc(item.label)}
                    ${item.badge ? `<span class="nav-count">${item.badge}</span>` : ""}
                </button>
            `).join("");
            this.topNavLinks.querySelectorAll("[data-nav-view]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    this.activeView = btn.dataset.navView;
                    this.clearBanner();
                    this.render();
                });
            });
            this.topNavBar.classList.remove("hidden");
        }
    }

    resetAll() {
        this.store.resetDemoData();
        this.currentUser = null;
        this.currentRole = null;
        this.activeView = "signin";
        this.lastGateResult = null;
        this.lastPlateLookup = null;
        this.lastBenchmark = null;
        this.showBanner("Demo data restored to default Phase 3 evaluation state.", "success");
        this.render();
    }

    render() {
        const t0 = performance.now();
        this.store.refreshPermitExpirations();
        this.renderChrome();

        switch (this.activeView) {
            case "signin": this.renderSignIn(); break;
            case "overview": this.renderOverview(); break;
            case "vehicles": this.renderVehiclesPermits(); break;
            case "visitors": this.renderVisitorPasses(); break;
            case "citations": this.renderCitationsAppeals(); break;
            case "enforcement": this.renderEnforcement(); break;
            case "appeals": this.renderAppealsReview(); break;
            case "admin": this.renderAdminPolicies(); break;
            case "finance": this.renderFinanceRefunds(); break;
            case "gateConsole": this.renderGateConsole(); break;
            case "nfr": this.renderNfrSecurity(); break;
            case "tests": this.renderSystemTests(); break;
            default: this.renderSignIn();
        }
        this.root.classList.remove("view-animate");
        void this.root.offsetWidth;
        this.root.classList.add("view-animate");
        this.lastRenderMs = Number((performance.now() - t0).toFixed(2));
    }

    /* --- Shared: Campus Parking Lots — Live Availability Table (Mockup 4) --- */
    renderParkingLotsCardHtml() {
        return `
            <div class="card">
                <div class="card-header">
                    <h2 class="card-title">Campus Parking Lots &mdash; Live Availability</h2>
                    <span class="pill pill-ok">Updated on event (&lt; 1s NFR3)</span>
                </div>
                <div class="table-wrap">
                    <table class="ruled">
                        <thead>
                            <tr>
                                <th>Lot</th>
                                <th>Access</th>
                                <th>Free / Capacity</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.store.zones.map((z) => {
                                const free = z.getAvailableSpaces();
                                const pct = z.totalCapacity > 0 ? Math.round((free / z.totalCapacity) * 100) : 0;
                                const fillClass = free === 0 ? "full" : (pct <= 25 ? "warn" : "");
                                let badge = "Open";
                                if (!z.counterOnline) badge = "Estimated";
                                else if (free === 0) badge = "Full";
                                else if (z.accessLabel === "Faculty Only") badge = "Faculty Only";
                                else if (z.accessLabel === "Staff Only") badge = "Staff Only";
                                else if (z.accessLabel === "Visitors") badge = "Visitor";
                                else if (pct <= 25) badge = "Limited";

                                return `
                                    <tr>
                                        <td><strong>${this.esc(z.zoneName)}</strong></td>
                                        <td>${this.esc(z.accessLabel)}</td>
                                        <td class="occ-cell">
                                            <div class="occ-num">${free} / ${z.totalCapacity}</div>
                                            <div class="occ-track"><div class="occ-fill ${fillClass}" style="width:${Math.min(100, pct)}%;"></div></div>
                                        </td>
                                        <td>
                                            ${this.statusPill(badge)}
                                            ${!z.counterOnline ? `<div class="small muted mono" style="margin-top:3px;">As of ${this.esc(z.lastUpdatedAt || "last sync")}</div>` : ""}
                                        </td>
                                    </tr>
                                `;
                            }).join("")}
                        </tbody>
                    </table>
                </div>
                <p class="table-note">Occupancy counts updated via gate entry-minus-exit counters. Last action refresh: <span class="mono">${this.esc(this.store.getCurrentTime())}</span>.</p>
            </div>
        `;
    }

    /* ============================================================
       1. SIGN-IN VIEW (Matches Reference Mockup 1)
       ============================================================ */
    renderSignIn() {
        const demoRows = [
            { role: "Student", id: "stu101", type: "sso", note: "Active" },
            { role: "Staff", id: "stf201", type: "sso", note: "Active" },
            { role: "Officer", id: "off301", type: "sso", note: "Active" },
            { role: "Supervisor", id: "sup401", type: "sso", note: "Active" },
            { role: "Admin", id: "adm501", type: "sso", note: "Active" },
            { role: "Finance", id: "fin601", type: "sso", note: "Active" },
            { role: "Inactive Student", id: "stu999", type: "sso", note: "AT-02" },
            { role: "Visitor Token", id: "VIS-TOKEN-01", type: "visitor", note: "One-Time" }
        ];

        this.root.innerHTML = `
            <div class="signin-wrapper">
                <div class="signin-grid">
                    <div class="card" style="margin-bottom:0; padding:26px 28px;">
                        <h1 class="page-title" style="font-size:26px; margin-bottom:14px;">Sign in to Campus Parking</h1>

                        <div class="underline-tabs">
                            <button class="underline-tab ${this.authTab === "sso" ? "active" : ""}" id="tabSso" type="button">University SSO</button>
                            <button class="underline-tab ${this.authTab === "visitor" ? "active" : ""}" id="tabVisitor" type="button">Visitor One-Time Link</button>
                        </div>

                        ${this.authTab === "sso" ? `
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
                                            <td>${this.esc(d.role)}</td>
                                            <td class="mono">${this.esc(d.id)}</td>
                                            <td>
                                                <button class="text-link" type="button" data-demo-fill="${this.esc(d.id)}" data-demo-type="${d.type}">Fill</button>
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

        document.getElementById("tabSso").addEventListener("click", () => { this.authTab = "sso"; this.render(); });
        document.getElementById("tabVisitor").addEventListener("click", () => { this.authTab = "visitor"; this.render(); });
        document.getElementById("openCreateAccountBtn").addEventListener("click", () => this.openCreateAccountModal());

        this.bindFillLinks();

        this.root.querySelectorAll("[data-demo-fill]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const targetTab = btn.dataset.demoType;
                const val = btn.dataset.demoFill;
                if (this.authTab !== targetTab) {
                    this.authTab = targetTab;
                    this.render();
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
                const res = this.permitCtrl.loginSso(document.getElementById("ssoIdInput").value);
                if (res.ok) {
                    this.currentUser = res.user;
                    this.currentRole = res.roleType;
                    this.activeView = this.defaultViewForRole(res.roleType);
                    this.showBanner(res.message, "success");
                    this.render();
                } else {
                    this.showBanner(res.message, "error");
                }
            });
        }

        const visForm = document.getElementById("visitorLoginForm");
        if (visForm) {
            visForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.loginVisitorToken(document.getElementById("visitorTokenInput").value, true);
                if (res.ok) {
                    this.currentUser = res.user;
                    this.currentRole = "Visitor";
                    this.activeView = "overview";
                    this.showBanner(res.message, "success");
                    this.render();
                } else {
                    this.showBanner(res.message, "error");
                }
            });
        }
    }

    openCreateAccountModal() {
        this.openModal("Create New Campus Account (UC01)", `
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
                deptGrp.classList.toggle("hidden", r !== "Student" && r !== "Staff");
            };
            roleSel.addEventListener("change", syncFields);
            syncFields();

            body.querySelector("#createAccountForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.createAccount({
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
                    this.showBanner(res.message, "error");
                    return;
                }
                this.closeModal();
                this.currentUser = res.user;
                this.currentRole = res.roleType;
                this.activeView = this.defaultViewForRole(res.roleType);
                this.showBanner(res.message, "success");
                this.render();
            });
        });
    }

    /* ============================================================
       2. PARKING OVERVIEW (Matches Reference Mockups 2 & 4)
       ============================================================ */
    renderOverview() {
        const user = this.currentUser;
        const isMember = user instanceof UniversityMember;
        const isVisitor = user instanceof Visitor;

        const myVehicles = isMember ? this.store.vehicles.filter((v) => v.ownerId === user.userId) : [];
        const myPasses = isMember
            ? this.store.passes.filter((p) => p instanceof ParkingPermit && p.ownerId === user.userId)
            : (isVisitor ? this.store.passes.filter((p) => p instanceof VisitorPass && p.visitorId === user.userId) : []);
        const activePass = myPasses.find((p) => p.status === "active") || null;

        const plates = this.gateCtrl.getUserPlates(user);
        const myCitations = (isMember || isVisitor) ? this.store.citations.filter((c) => plates.includes(c.citedPlate)) : [];
        const unpaidCits = myCitations.filter((c) => c.status === "issued (unpaid)" || (c.status === "reduced" && !c.wasPaid));
        const unpaidSum = unpaidCits.reduce((s, c) => s + c.fineAmount, 0);

        const recentLogs = (isMember || isVisitor)
            ? (plates.length ? this.store.gateLogs.filter((l) => plates.includes(l.capturedPlate)).slice(0, 4) : [])
            : this.store.gateLogs.slice(0, 5);

        const subtitle = isMember
            ? `${this.esc(user.memberType)} Account — ${this.esc(user.department)} | Status: ${user.isActive ? "Active" : "Inactive"}`
            : `${this.esc(this.currentRole)} Account | Email: ${this.esc(user.email)}`;

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Parking Overview</h1>
                    <p class="page-subtitle">${subtitle}</p>
                </div>
            </div>

            <div class="overview-grid">
                <!-- Left Column: Live Availability + Registered Vehicles -->
                <div>
                    ${this.renderParkingLotsCardHtml()}

                    ${isMember ? `
                        <div class="card">
                            <div class="card-header">
                                <h2 class="card-title">Registered Vehicles</h2>
                                <button class="btn btn-primary btn-sm" id="ovRegVehBtn" type="button">+ Register Vehicle</button>
                            </div>
                            <div class="table-wrap">
                                <table class="ruled">
                                    <thead>
                                        <tr>
                                            <th>Vehicle ID</th>
                                            <th>License Plate</th>
                                            <th>Make &amp; Model</th>
                                            <th>Type</th>
                                            <th>Approval Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${myVehicles.map((v) => `
                                            <tr>
                                                <td class="mono">${this.esc(v.vehicleId)}</td>
                                                <td class="mono"><strong>${this.esc(this.plateText(v.plateNumber))}</strong></td>
                                                <td>${this.esc(v.makeModel)}</td>
                                                <td>${this.esc(v.vehicleType)}</td>
                                                <td>${this.statusPill(v.approvalStatus === "pending" ? "Pending Approval" : v.approvalStatus === "approved" ? "Approved" : v.approvalStatus === "under review" ? "Under Review" : v.approvalStatus === "rejected" ? "Rejected" : v.approvalStatus)}</td>
                                            </tr>
                                        `).join("") || '<tr><td colspan="5" class="muted">No vehicles registered yet. Click "+ Register Vehicle" to add one.</td></tr>'}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ` : ""}
                </div>

                <!-- Right Rail: Active Permit, Fines & Violations, Recent Access Logs -->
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
                                            <tr><td class="kv-key">Permit ID</td><td class="kv-val mono">${this.esc(activePass.passId)}</td></tr>
                                            <tr><td class="kv-key">Plate Number</td><td class="kv-val mono">${this.esc(this.plateText(activePass.getAuthorizedPlate()))}</td></tr>
                                            <tr><td class="kv-key">Valid Dates</td><td class="kv-val mono">${this.esc(activePass.validFrom)} &ndash; ${this.esc(activePass.validUntil)}</td></tr>
                                            <tr><td class="kv-key">Category</td><td class="kv-val">${activePass instanceof ParkingPermit ? `${this.esc(activePass.permitTier)} &mdash; ${activePass.facultyZoneAccess ? "All Zones" : "General Lots"}` : "Temporary Visitor Pass"}</td></tr>
                                            <tr><td class="kv-key">Status</td><td class="kv-val">Active / Verified</td></tr>
                                        </table>
                                        <div class="qr-box">${this.renderQrSvg(activePass.qrCode, 96)}</div>
                                    </div>
                                    <div class="permit-links no-print">
                                        <button class="text-link" type="button" id="dlQrBtn">Download QR Code</button>
                                        <button class="text-link" type="button" id="printPermitBtn">Print Permit Copy</button>
                                        ${activePass instanceof ParkingPermit ? `<button class="text-link" type="button" id="ovRenewBtn">Renew permit</button>` : ""}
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
                                <strong class="mono" style="margin-left:8px; color:${unpaidCits.length ? "var(--err-text)" : "var(--text-main)"};">${this.money(unpaidSum)}</strong>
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
                                    <span class="mono">${this.esc(l.timestamp)}</span> &mdash;
                                    ${this.esc(l.direction)} ${this.esc(l.gateId)}
                                    (<span class="mono">${this.esc(this.plateText(l.capturedPlate))}</span>) &middot;
                                    ${this.statusPill(l.decision)}
                                </li>
                            `).join("") || '<li class="muted">No recent gate access events recorded.</li>'}
                        </ul>
                    </div>
                </div>
            </div>
        `;

        const regBtn = document.getElementById("ovRegVehBtn");
        if (regBtn) regBtn.addEventListener("click", () => { this.activeView = "vehicles"; this.render(); });

        const goPermits = document.getElementById("goPermitsBtn");
        if (goPermits) goPermits.addEventListener("click", () => { this.activeView = "vehicles"; this.render(); });

        const goVis = document.getElementById("goVisitorBtn");
        if (goVis) goVis.addEventListener("click", () => { this.activeView = "visitors"; this.render(); });

        const goCit = document.getElementById("ovGoCitationsBtn");
        if (goCit) goCit.addEventListener("click", () => { this.activeView = "citations"; this.render(); });

        const contactBtn = document.getElementById("ovContactBtn");
        if (contactBtn) contactBtn.addEventListener("click", () => this.openContactModal(user));

        const dlQrBtn = document.getElementById("dlQrBtn");
        if (dlQrBtn && activePass) {
            dlQrBtn.addEventListener("click", () => {
                const svg = this.renderQrSvg(activePass.qrCode, 280);
                this.downloadFile(`${activePass.passId}-QR.svg`, svg, "image/svg+xml");
                this.showBanner(`Downloaded QR code image (${activePass.passId}-QR.svg).`, "success");
            });
        }

        const printBtn = document.getElementById("printPermitBtn");
        if (printBtn) {
            printBtn.addEventListener("click", () => {
                window.print();
            });
        }

        const renewBtn = document.getElementById("ovRenewBtn");
        if (renewBtn && activePass && isMember) {
            renewBtn.addEventListener("click", () => {
                const res = this.permitCtrl.renewExpiredPermit(user, activePass.passId, false);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        }
    }

    openContactModal(user) {
        this.openModal("Update Contact Information", `
            <form id="contactForm">
                <div class="form-group">
                    <label class="form-label" for="ctEmail">Email Address</label>
                    <input class="form-control" id="ctEmail" type="email" value="${this.esc(user.email)}" required>
                </div>
                <div class="form-group">
                    <label class="form-label" for="ctPhone">Phone Number</label>
                    <input class="form-control mono" id="ctPhone" value="${this.esc(user.phoneNumber || "")}" required>
                </div>
                <button class="btn btn-primary btn-full" type="submit">Save Contact Info</button>
            </form>
        `, (body) => {
            body.querySelector("#contactForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.updateContactInfo(user, body.querySelector("#ctEmail").value, body.querySelector("#ctPhone").value);
                this.closeModal();
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });
    }

    /* ============================================================
       3. VEHICLES & PERMITS (UC02, UC04, UC05, UC16)
       ============================================================ */
    renderVehiclesPermits() {
        const member = this.currentUser;
        if (!(member instanceof UniversityMember)) {
            this.root.innerHTML = `<div class="card"><p class="muted">Sign in as a Student or Staff member to manage vehicles and permits.</p></div>`;
            return;
        }
        const myVehicles = this.store.vehicles.filter((v) => v.ownerId === member.userId);
        const approvedVehicles = myVehicles.filter((v) => v.approvalStatus === "approved");
        const myPermits = this.store.passes.filter((p) => p instanceof ParkingPermit && p.ownerId === member.userId);

        this.root.innerHTML = `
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
                                    ${approvedVehicles.map((v) => `<option value="${v.vehicleId}">${v.vehicleId} — ${this.esc(v.plateNumber)} (${this.esc(v.makeModel)})</option>`).join("")}
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="apTier">Permit Tier</label>
                                <select class="form-control" id="apTier">
                                    <option value="Semester">Semester — ${this.money(this.store.policies.semesterPermitFee)} (120 days)</option>
                                    <option value="Annual">Annual — ${this.money(this.store.policies.annualPermitFee)} (365 days)</option>
                                    <option value="Faculty">Faculty — ${this.money(this.store.policies.facultyPermitFee)} (365 days, Staff Only)</option>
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
                                    <td class="mono">${this.esc(v.vehicleId)}</td>
                                    <td class="mono"><strong>${this.esc(this.plateText(v.plateNumber))}</strong></td>
                                    <td>${this.esc(v.makeModel)}</td>
                                    <td>${this.esc(v.vehicleType)}</td>
                                    <td>${this.statusPill(v.approvalStatus)}</td>
                                    <td class="small muted">${v.rejectionReason ? this.esc(v.rejectionReason) : "&mdash;"}</td>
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
                                    <td class="mono">${this.esc(p.passId)}</td>
                                    <td class="mono">${this.esc(this.plateText(p.plateNumber))}</td>
                                    <td>${this.esc(p.permitTier)}</td>
                                    <td class="mono">${this.esc(p.validFrom)} &ndash; ${this.esc(p.validUntil)}</td>
                                    <td class="mono small">${this.esc(p.qrCode || "—")}</td>
                                    <td>${this.statusPill(p.status)}</td>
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

        this.bindFillLinks();

        document.getElementById("regVehForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const res = this.permitCtrl.registerVehicle(
                member,
                document.getElementById("rvPlate").value,
                document.getElementById("rvType").value,
                document.getElementById("rvModel").value
            );
            this.showBanner(res.message, res.ok ? "success" : "error");
            this.render();
        });

        const apForm = document.getElementById("applyPermitForm");
        if (apForm) {
            apForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.applyForPermit(
                    member,
                    document.getElementById("apVehicle").value,
                    document.getElementById("apTier").value,
                    document.getElementById("apFailCheck").checked
                );
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        }

        this.root.querySelectorAll("[data-retry-p]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.retryPendingPermit(member, btn.dataset.retryP, false);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-cancel-p]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.cancelPendingPermit(member, btn.dataset.cancelP);
                this.showBanner(res.message, res.ok ? "info" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-renew-p]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.renewExpiredPermit(member, btn.dataset.renewP, false);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-edit-veh]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const v = this.store.findVehicleById(btn.dataset.editVeh);
                const mode = btn.dataset.editMode;
                if (!v) return;
                this.openModal(mode === "resubmit" ? `Resubmit Rejected Vehicle (${v.vehicleId})` : `Update Approved Vehicle (${v.vehicleId})`, `
                    <form id="editVehModalForm">
                        <div class="form-group"><label class="form-label">License Plate</label><input class="form-control mono" id="evPlate" value="${this.esc(v.plateNumber)}" required></div>
                        <div class="form-group"><label class="form-label">Make &amp; Model</label><input class="form-control" id="evModel" value="${this.esc(v.makeModel)}"></div>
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
                            ? this.permitCtrl.resubmitRejectedVehicle(member, v.vehicleId, body.querySelector("#evPlate").value, body.querySelector("#evType").value, body.querySelector("#evModel").value)
                            : this.permitCtrl.updateApprovedVehicle(member, v.vehicleId, body.querySelector("#evPlate").value, body.querySelector("#evType").value, body.querySelector("#evModel").value);
                        this.closeModal();
                        this.showBanner(res.message, res.ok ? "success" : "error");
                        this.render();
                    });
                });
            });
        });
    }

    /* ============================================================
       4. VISITOR PASSES (UC06 & UC07)
       ============================================================ */
    renderVisitorPasses() {
        const user = this.currentUser;
        const isStaff = user instanceof UniversityMember && user.memberType === "Staff";
        const isVisitor = user instanceof Visitor;

        const relevantPasses = isStaff
            ? this.store.passes.filter((p) => p instanceof VisitorPass && p.sponsorHostId === user.userId)
            : (isVisitor ? this.store.passes.filter((p) => p instanceof VisitorPass && p.visitorId === user.userId) : []);

        this.root.innerHTML = `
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
                        <p class="small muted" style="margin-bottom:12px;">Daily entry fee: <strong class="mono">${this.money(this.store.policies.visitorDailyFee)}</strong> (Lot F — Visitor Lot).</p>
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
                                <span class="mono" style="font-weight:700;">${this.esc(vp.passId)}</span>
                                ${this.statusPill(vp.status)}
                            </div>
                            <div class="permit-card-body">
                                <div class="permit-grid">
                                    <table class="kv-table">
                                        <tr><td class="kv-key">Plate</td><td class="kv-val mono">${this.esc(this.plateText(vp.temporaryPlate))}</td></tr>
                                        <tr><td class="kv-key">Valid</td><td class="kv-val mono">${this.esc(vp.validFrom)} &ndash; ${this.esc(vp.validUntil)}</td></tr>
                                        <tr><td class="kv-key">QR Token</td><td class="kv-val mono small">${this.esc(vp.qrCode)}</td></tr>
                                    </table>
                                    <div class="qr-box">${this.renderQrSvg(vp.qrCode, 84)}</div>
                                </div>
                            </div>
                        </div>
                    `).join("") : '<p class="muted">No visitor passes issued yet.</p>'}
                </div>
            </div>
        `;

        this.bindFillLinks();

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
                const res = this.permitCtrl.sponsorVisitorPass(
                    user,
                    document.getElementById("spName").value,
                    document.getElementById("spEmail").value,
                    document.getElementById("spPhone").value,
                    document.getElementById("spPlate").value,
                    document.getElementById("spDays").value
                );
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        }

        const svForm = document.getElementById("selfVisitorForm");
        if (svForm) {
            svForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.requestVisitorPassSelfReg(
                    user,
                    document.getElementById("svPlate").value,
                    document.getElementById("svDays").value,
                    false
                );
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        }
    }

    /* ============================================================
       5. CITATIONS, APPEALS & NOTIFICATIONS (UC12–UC14, UC18)
       ============================================================ */
    renderCitationsAppeals() {
        const user = this.currentUser;
        const plates = this.gateCtrl.getUserPlates(user);
        const myCitations = this.store.citations.filter((c) => plates.includes(c.citedPlate));
        const unpaidSum = myCitations
            .filter((c) => c.status === "issued (unpaid)" || (c.status === "reduced" && !c.wasPaid))
            .reduce((s, c) => s + c.fineAmount, 0);
        const myNotifs = this.store.notifications.filter((n) => n.recipient === user.email || plates.some((p) => n.recipient.includes(p))).slice(0, 6);

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Citations &amp; Appeals</h1>
                    <p class="page-subtitle">View fines, pay balances via hosted checkout, or submit appeals (UC12–UC14). Duplicate appeals are blocked.</p>
                </div>
                <span class="pill ${unpaidSum > 0 ? "pill-err" : "pill-ok"} mono">Unpaid: ${this.money(unpaidSum)}</span>
            </div>

            <div class="card">
                <h2 class="card-title" style="margin-bottom:12px;">My Citations (${myCitations.length})</h2>
                <div class="table-wrap">
                    <table class="ruled">
                        <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Violation</th><th>Fine</th><th>Evidence</th><th>Status</th><th>Actions</th></tr></thead>
                        <tbody>
                            ${myCitations.map((c) => {
                                const canPay = c.status === "issued (unpaid)" || (c.status === "reduced" && !c.wasPaid);
                                const hasAppeal = Boolean(this.store.findAppealByCitationId(c.citationId));
                                const canAppeal = !hasAppeal && c.canAppeal(this.store.getCurrentDate());
                                return `
                                    <tr>
                                        <td class="mono">${this.esc(c.citationId)}</td>
                                        <td class="mono">${this.esc(c.issuedAt)}</td>
                                        <td class="mono"><strong>${this.esc(this.plateText(c.citedPlate))}</strong></td>
                                        <td>${this.esc(c.violationType)}</td>
                                        <td class="mono"><strong>${this.money(c.fineAmount)}</strong></td>
                                        <td class="small muted">${this.esc(c.evidenceNote)}</td>
                                        <td>${this.statusPill(c.status)}</td>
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
                        <li><span class="mono muted">${this.esc(n.timestamp)}</span> &middot; <strong>${this.esc(n.eventType)}</strong>: ${this.esc(n.message)}</li>
                    `).join("") || '<li class="muted">No notifications yet.</li>'}
                </ul>
            </div>
        `;

        this.root.querySelectorAll("[data-pay-cit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.gateCtrl.payCitation(user, btn.dataset.payCit, false);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-appeal-cit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const cid = btn.dataset.appealCit;
                this.openModal(`Submit Appeal for ${cid} (UC13)`, `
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
                        const res = this.gateCtrl.submitAppeal(user, cid, body.querySelector("#apReason").value);
                        this.closeModal();
                        this.showBanner(res.message, res.ok ? "success" : "error");
                        this.render();
                    });
                });
            });
        });
    }

    /* ============================================================
       6. ENFORCEMENT OFFICER & GATE GUARD (UC09, UC11)
       ============================================================ */
    renderEnforcement() {
        const officer = this.currentUser;
        const flagged = this.store.gateLogs.filter((l) => l.isFlagged());
        const lookup = this.lastPlateLookup;

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Enforcement &amp; Guard Console</h1>
                    <p class="page-subtitle">Badge <span class="mono">${this.esc(officer.badgeNumber || officer.userId)}</span> &mdash; Plate checks, citations with mandatory photo evidence (UC11), and Guard overrides (UC09).</p>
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
                                        <td class="mono">${this.esc(l.logId)}</td>
                                        <td class="mono">${this.esc(l.timestamp)}</td>
                                        <td class="mono">${this.esc(l.gateId)}</td>
                                        <td>${this.esc(l.direction)}</td>
                                        <td class="mono"><strong>${this.esc(this.plateText(l.capturedPlate))}</strong></td>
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
                            <input class="form-control mono" id="lkPlate" value="${lookup ? this.esc(lookup.plate) : ""}" placeholder="ABC123" required>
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
                                ${this.store.zones.map((z) => `<option value="${z.zoneId}">${this.esc(z.zoneName)}</option>`).join("")}
                            </select>
                        </div>
                        <button class="btn btn-primary" type="submit">Verify Permit</button>
                    </form>
                    ${lookup ? `
                        <div class="status-banner ${lookup.authorized ? "success" : "error"}" style="margin-top:14px; margin-bottom:0;">
                            <div class="status-banner-text">${this.esc(lookup.message)}</div>
                        </div>
                    ` : ""}
                </div>

                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Issue Digital Citation (UC11)</h2>
                        <span class="pill pill-info mono">Fine: ${this.money(this.store.policies.defaultFineRate)}</span>
                    </div>
                    <form id="citForm">
                        <div class="form-row">
                            <div class="form-group"><label class="form-label">Cited Plate</label><input class="form-control mono" id="ctPlate" value="${lookup ? this.esc(lookup.plate) : ""}" placeholder="UNREG999" required></div>
                            <div class="form-group">
                                <label class="form-label">Zone</label>
                                <select class="form-control" id="ctZone">
                                    ${this.store.zones.map((z) => `<option value="${z.zoneId}">${this.esc(z.zoneName)}</option>`).join("")}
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
                <h2 class="card-title" style="margin-bottom:12px;">Issued Citations Register (${this.store.citations.length})</h2>
                <div class="table-wrap">
                    <table class="ruled">
                        <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Zone</th><th>Violation</th><th>Fine</th><th>Evidence</th><th>Status</th></tr></thead>
                        <tbody>
                            ${this.store.citations.map((c) => `
                                <tr>
                                    <td class="mono">${this.esc(c.citationId)}</td>
                                    <td class="mono">${this.esc(c.issuedAt)}</td>
                                    <td class="mono">${this.esc(this.plateText(c.citedPlate))}</td>
                                    <td class="mono">${this.esc(c.zoneId)}</td>
                                    <td>${this.esc(c.violationType)}</td>
                                    <td class="mono">${this.money(c.fineAmount)}</td>
                                    <td class="small muted">${this.esc(c.evidenceNote)}</td>
                                    <td>${this.statusPill(c.status)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        this.bindFillLinks();

        this.root.querySelectorAll("[data-ov-approve]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.gateCtrl.reviewFlaggedGateLog(officer, btn.dataset.ovApprove, true);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });
        this.root.querySelectorAll("[data-ov-deny]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.gateCtrl.reviewFlaggedGateLog(officer, btn.dataset.ovDeny, false);
                this.showBanner(res.message, res.ok ? "info" : "error");
                this.render();
            });
        });

        document.getElementById("lookupForm").addEventListener("submit", (e) => {
            e.preventDefault();
            this.lastPlateLookup = this.gateCtrl.lookupPlateStatus(document.getElementById("lkPlate").value, document.getElementById("lkZone").value);
            this.render();
        });

        document.getElementById("citForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const res = this.gateCtrl.issueCitation(
                officer,
                document.getElementById("ctPlate").value,
                document.getElementById("ctZone").value,
                document.getElementById("ctType").value,
                document.getElementById("ctPhoto").value
            );
            this.showBanner(res.message, res.ok ? "success" : "error");
            this.render();
        });
    }

    /* ============================================================
       7. SECURITY SUPERVISOR — APPEALS REVIEW (UC15)
       ============================================================ */
    renderAppealsReview() {
        const supervisor = this.currentUser;
        const pending = this.store.appeals.filter((a) => a.isPending());
        const resolved = this.store.appeals.filter((a) => !a.isPending());

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Appeals Review</h1>
                    <p class="page-subtitle">Security Supervisor (${this.esc(supervisor.shift || "Morning")} Shift) &mdash; Adjudicate appeals with mandatory written justification (UC15).</p>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <h2 class="card-title">Pending Appeals Queue</h2>
                    <span class="pill ${pending.length ? "pill-warn" : "pill-ok"}">${pending.length} Pending</span>
                </div>
                ${pending.length ? pending.map((a) => {
                    const c = this.store.findCitationById(a.citationId);
                    return `
                        <div style="border:1px solid var(--border); border-radius:8px; padding:16px; margin-bottom:14px; background:var(--surface-muted);">
                            <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                                <div><strong class="mono">${this.esc(a.appealId)}</strong> &mdash; Citation <strong class="mono">${this.esc(a.citationId)}</strong> ${c ? `&middot; Plate <span class="mono">${this.esc(this.plateText(c.citedPlate))}</span> &middot; Fine <span class="mono"><strong>${this.money(c.fineAmount)}</strong></span>` : ""}</div>
                                ${c ? (c.wasPaid ? '<span class="pill pill-info">Paid (Refund Eligible)</span>' : '<span class="pill pill-err">Unpaid</span>') : ""}
                            </div>
                            <p class="small" style="margin-bottom:12px;"><strong>Driver Reason:</strong> ${this.esc(a.reason)} ${c ? ` &middot; <span class="muted">Evidence: ${this.esc(c.evidenceNote)}</span>` : ""}</p>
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
                                const c = this.store.findCitationById(a.citationId);
                                return `
                                    <tr>
                                        <td class="mono">${this.esc(a.appealId)}</td>
                                        <td class="mono">${this.esc(a.citationId)}</td>
                                        <td>${this.statusPill(a.decision)}</td>
                                        <td>${this.esc(a.reviewerJustification)}</td>
                                        <td>${c ? this.statusPill(c.status) : "&mdash;"}</td>
                                    </tr>
                                `;
                            }).join("") || '<tr><td colspan="5" class="muted">No resolved appeals yet.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        this.root.querySelectorAll(".adj-form").forEach((form) => {
            form.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.gateCtrl.adjudicateAppeal(
                    supervisor,
                    form.dataset.aid,
                    form.querySelector(".adj-dec").value,
                    form.querySelector(".adj-amt").value,
                    form.querySelector(".adj-just").value
                );
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });
    }

    /* ============================================================
       8. PARKING ADMINISTRATOR — APPROVALS, POLICIES & REPORTS
       ============================================================ */
    renderAdminPolicies() {
        const admin = this.currentUser;
        const pendingVeh = this.store.vehicles.filter((v) => v.approvalStatus === "pending" || v.approvalStatus === "under review");
        const members = this.store.users.filter((u) => u instanceof UniversityMember);
        const pol = this.store.policies;
        const totalCap = this.store.zones.reduce((s, z) => s + z.totalCapacity, 0);
        const totalOcc = this.store.zones.reduce((s, z) => s + z.currentOccupancy, 0);

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Admin &amp; Policies</h1>
                    <p class="page-subtitle">Vehicle approvals (UC03), parking policies (UC19), SIS/HR status simulation (X5), and CSV reports (UC20).</p>
                </div>
                <button class="btn btn-secondary" id="dlOccCsvBtn" type="button">Download CSV Report (Occupancy)</button>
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
                                const owner = this.store.findUserById(v.ownerId);
                                return `
                                    <tr>
                                        <td class="mono">${this.esc(v.vehicleId)}</td>
                                        <td class="mono"><strong>${this.esc(v.plateNumber)}</strong></td>
                                        <td>${this.esc(v.makeModel)}</td>
                                        <td>${this.esc(v.vehicleType)}</td>
                                        <td>${owner ? this.esc(owner.fullName) : this.esc(v.ownerId)}</td>
                                        <td>${this.statusPill(v.approvalStatus)}</td>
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
                    ${this.store.zones.map((z) => `
                        <form class="zcap-form" data-zid="${z.zoneId}" style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                            <div class="small"><strong>${this.esc(z.zoneId)}</strong> ${this.esc(z.zoneName.split("—")[0].trim())} <span class="muted mono">(${z.currentOccupancy} occ)</span></div>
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
                        <thead><tr><th>SSO ID</th><th>Name</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr></thead>
                        <tbody>
                            ${members.map((m) => `
                                <tr>
                                    <td class="mono">${this.esc(m.ssoId)}</td>
                                    <td><strong>${this.esc(m.fullName)}</strong></td>
                                    <td>${this.esc(m.memberType)}</td>
                                    <td>${this.esc(m.department)}</td>
                                    <td>${m.isActive ? '<span class="pill pill-ok">Active</span>' : '<span class="pill pill-err">Inactive</span>'}</td>
                                    <td><button class="btn btn-sm ${m.isActive ? "btn-danger" : "btn-primary"}" type="button" data-sis-tog="${m.ssoId}">${m.isActive ? "Set Inactive" : "Reactivate"}</button></td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        document.getElementById("dlOccCsvBtn").addEventListener("click", () => {
            this.downloadFile("scpms_occupancy_report.csv", this.permitCtrl.generateOccupancyCsv(), "text/csv;charset=utf-8");
            this.showBanner("Downloaded scpms_occupancy_report.csv.", "success");
        });

        this.root.querySelectorAll("[data-rev-veh]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.openVehicleForReview(btn.dataset.revVeh);
                this.showBanner(res.message, res.ok ? "info" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-app-veh]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.decideVehicleApproval(admin, btn.dataset.appVeh, true);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-rej-veh]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const vid = btn.dataset.rejVeh;
                this.openModal(`Reject Vehicle ${vid}`, `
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
                        const res = this.permitCtrl.decideVehicleApproval(admin, vid, false, body.querySelector("#rejReason").value);
                        this.closeModal();
                        this.showBanner(res.message, res.ok ? "warn" : "error");
                        this.render();
                    });
                });
            });
        });

        document.getElementById("polForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const res = this.permitCtrl.updatePolicies({
                semesterPermitFee: document.getElementById("pSem").value,
                annualPermitFee: document.getElementById("pAnn").value,
                facultyPermitFee: document.getElementById("pFac").value,
                visitorDailyFee: document.getElementById("pVis").value,
                defaultFineRate: document.getElementById("pFine").value,
                anprConfidenceThreshold: document.getElementById("pThr").value
            });
            this.showBanner(res.message, res.ok ? "success" : "error");
            this.render();
        });

        this.root.querySelectorAll(".zcap-form").forEach((form) => {
            form.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.updateZoneCapacity(admin, form.dataset.zid, form.querySelector(".zcap-val").value);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-cnt-toggle]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.toggleZoneCounterOnline(btn.dataset.cntToggle);
                this.showBanner(res.message, res.ok ? "info" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-sis-tog]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.toggleMemberSisStatus(btn.dataset.sisTog);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });
    }

    /* ============================================================
       9. FINANCE STAFF — REFUNDS & REPORTS (UC17, UC20)
       ============================================================ */
    renderFinanceRefunds() {
        const summary = this.gateCtrl.getFinancialSummary();
        const pendingRefunds = this.store.citations.filter((c) => c.wasPaid && (c.status === "reduced" || c.status === "waived"));

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Finance &amp; Refunds</h1>
                    <p class="page-subtitle">Actor S6 &mdash; Audit payment transactions, process refunds on appealed citations (UC17), and export CSV reports.</p>
                </div>
                <button class="btn btn-secondary" id="dlFinCsvBtn" type="button">Download CSV Report (Financial)</button>
            </div>

            <div class="four-col-grid" style="margin-bottom:20px;">
                <div class="kpi-card"><div class="kpi-label">Gross Revenue</div><div class="kpi-value">${this.money(summary.totalRev)}</div></div>
                <div class="kpi-card"><div class="kpi-label">Total Refunds</div><div class="kpi-value" style="color:var(--err-text);">${this.money(summary.totalRef)}</div></div>
                <div class="kpi-card"><div class="kpi-label">Net Revenue</div><div class="kpi-value" style="color:var(--ok-text);">${this.money(summary.netRev)}</div></div>
                <div class="kpi-card"><div class="kpi-label">Paid Transactions</div><div class="kpi-value">${summary.paidCount}</div></div>
            </div>

            <div class="card">
                <div class="card-header">
                    <h2 class="card-title">Pending Refunds From Appealed Citations (UC17)</h2>
                    <span class="pill ${pendingRefunds.length ? "pill-warn" : "pill-ok"}">${pendingRefunds.length} Pending</span>
                </div>
                ${pendingRefunds.length ? pendingRefunds.map((c) => {
                    const tx = this.store.findPaidTransactionByRef(c.citationId);
                    const amt = c.originalFineAmount - c.fineAmount;
                    return `
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 0; border-bottom:1px solid var(--border-light); flex-wrap:wrap;">
                            <div><strong class="mono">${this.esc(c.citationId)}</strong> (${this.esc(c.status)}) &middot; Suggested Refund: <strong class="mono">${this.money(amt)}</strong></div>
                            ${tx ? `<button class="btn btn-sm btn-primary" type="button" data-qref="${tx.transactionId}" data-qamt="${amt}">Process Refund</button>` : ""}
                        </div>
                    `;
                }).join("") : '<p class="muted">No appealed paid citations currently awaiting refund.</p>'}
            </div>

            <div class="card">
                <h2 class="card-title" style="margin-bottom:12px;">Transaction Audit Log (${this.store.transactions.length})</h2>
                <div class="table-wrap">
                    <table class="ruled">
                        <thead><tr><th>Tx ID</th><th>Date</th><th>User</th><th>Type</th><th>Ref</th><th>Paid</th><th>Refunded</th><th>Status</th><th>Action</th></tr></thead>
                        <tbody>
                            ${this.store.transactions.map((t) => {
                                const canRef = t.status === "Paid" || t.status === "Partially Refunded";
                                return `
                                    <tr>
                                        <td class="mono">${this.esc(t.transactionId)}</td>
                                        <td class="mono">${this.esc(t.paidAt)}</td>
                                        <td class="mono">${this.esc(t.userId)}</td>
                                        <td>${this.esc(t.paymentType)}</td>
                                        <td class="mono">${this.esc(t.referenceId)}</td>
                                        <td class="mono">${this.money(t.amount)}</td>
                                        <td class="mono">${this.money(t.refundedAmount)}</td>
                                        <td>${this.statusPill(t.status)}</td>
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
            this.downloadFile("scpms_financial_report.csv", this.permitCtrl.generateFinancialCsv(), "text/csv;charset=utf-8");
            this.showBanner("Downloaded scpms_financial_report.csv.", "success");
        });

        this.root.querySelectorAll("[data-qref]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.gateCtrl.processRefund(btn.dataset.qref, btn.dataset.qamt);
                this.showBanner(res.message, res.ok ? "success" : "error");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-open-ref]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const tx = this.store.findTransactionById(btn.dataset.openRef);
                if (!tx) return;
                const rem = tx.amount - tx.refundedAmount;
                this.openModal(`Refund Transaction ${tx.transactionId}`, `
                    <form id="refModalForm">
                        <div class="form-group"><label class="form-label">Refund Amount (Max ${this.money(rem)})</label><input class="form-control mono" id="refAmt" type="number" min="1" max="${rem}" step="0.5" value="${rem}" required></div>
                        <button class="btn btn-warn btn-full" type="submit">Confirm Refund</button>
                    </form>
                `, (body) => {
                    body.querySelector("#refModalForm").addEventListener("submit", (e) => {
                        e.preventDefault();
                        const res = this.gateCtrl.processRefund(tx.transactionId, body.querySelector("#refAmt").value);
                        this.closeModal();
                        this.showBanner(res.message, res.ok ? "success" : "error");
                        this.render();
                    });
                });
            });
        });
    }

    /* ============================================================
       10. GATE HARDWARE CONSOLE (Matches Reference Mockup 3)
       ============================================================ */
    renderGateConsole() {
        const res = this.lastGateResult;
        const thresh = this.store.policies.anprConfidenceThreshold;
        const stripClass = res ? res.outcome : "";
        const stripText = res
            ? (res.outcome === "approved"
                ? (res.direction === "Exit" ? "EXIT GRANTED — BARRIER OPEN" : "ACCESS GRANTED — BARRIER OPEN")
                : (res.outcome === "flagged" ? "LOW CONFIDENCE / OFFLINE — MANUAL GUARD REVIEW" : "DENIED — NO PERMIT"))
            : "STANDBY — READY FOR GATE CHECK";

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">Gate Hardware Console</h1>
                    <p class="page-subtitle">ANPR plate recognition, QR pass verification, manual guard fallback (UC09), and offline mode (C5) across all 6 gates.</p>
                </div>
            </div>

            <div class="two-col-grid">
                <div class="card">
                    <h2 class="card-title" style="margin-bottom:16px;">Simulate Gate Event</h2>
                    <form id="gateForm">
                        <div class="form-group">
                            <label class="form-label" for="gcGate">Gate</label>
                            <select class="form-control" id="gcGate">
                                ${this.store.gates.map((g) => `<option value="${g.gateId}">${this.esc(g.gateId)} — ${this.esc(g.locationName)}${g.isOnline ? "" : " [OFFLINE]"}</option>`).join("")}
                            </select>
                        </div>

                        <div class="form-group">
                            <label class="form-label" for="gcDir">Direction</label>
                            <select class="form-control" id="gcDir">
                                <option value="Entry">Entry</option>
                                <option value="Exit">Exit</option>
                            </select>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Detection Mode</label>
                            <div class="radio-row">
                                <label class="radio-label"><input type="radio" name="gcMode" value="ANPR" ${this.simMethod === "ANPR" ? "checked" : ""}> ANPR Plate</label>
                                <label class="radio-label"><input type="radio" name="gcMode" value="QR" ${this.simMethod === "QR" ? "checked" : ""}> QR Code</label>
                            </div>
                        </div>

                        <div id="gcAnprWrap" class="${this.simMethod === "ANPR" ? "" : "hidden"}">
                            <div class="form-group">
                                <label class="form-label" for="gcPlate">License Plate</label>
                                <input class="form-control mono" id="gcPlate" value="ABC123" placeholder="e.g., ABC123">
                                <div class="sample-links">
                                    <span>Sample plates:</span>
                                    <button type="button" class="text-link" data-fill-id="gcPlate" data-fill-val="ABC123">ABC123 (Approved)</button>
                                    <span>|</span>
                                    <button type="button" class="text-link" data-fill-id="gcPlate" data-fill-val="CAI909">CAI909 (Pending)</button>
                                    <span>|</span>
                                    <button type="button" class="text-link" data-fill-id="gcPlate" data-fill-val="UNREG999">UNREG999</button>
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label" for="gcConf">ANPR Confidence</label>
                                <input class="range-input" type="range" id="gcConf" min="0" max="100" value="95">
                                <div class="sample-links">
                                    <span class="mono"><strong id="gcConfVal">95%</strong> &mdash; Threshold: ${thresh}%</span>
                                    <span>|</span>
                                    <button type="button" class="text-link" data-set-conf="95">95%</button>
                                    <button type="button" class="text-link" data-set-conf="60">60% (Guard)</button>
                                </div>
                            </div>
                        </div>

                        <div id="gcQrWrap" class="${this.simMethod === "QR" ? "" : "hidden"}">
                            <div class="form-group">
                                <label class="form-label" for="gcQr">QR Code Token</label>
                                <input class="form-control mono" id="gcQr" value="QR-P1-ACTIVE" placeholder="QR-P1-ACTIVE">
                                <div class="sample-links">
                                    <span>Samples:</span>
                                    <button type="button" class="text-link" data-fill-id="gcQr" data-fill-val="QR-P1-ACTIVE">QR-P1-ACTIVE</button>
                                    <span>|</span>
                                    <button type="button" class="text-link" data-fill-id="gcQr" data-fill-val="QR-INVALID-000">QR-INVALID-000</button>
                                </div>
                            </div>
                        </div>

                        <button class="btn btn-primary" type="submit" style="margin-bottom:14px;">Process Gate Check</button>

                        <div class="form-group" style="margin-bottom:6px;">
                            <label class="check-label">
                                <input type="checkbox" id="gcOffline">
                                Simulate Gate Offline (Manual Guard Mode &mdash; Constraint C5)
                            </label>
                        </div>
                        <p class="small muted">Gate events trigger real-time occupancy updates and write to the hardware access log.</p>
                    </form>
                </div>

                <div>
                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:12px;">Last Gate Decision</h2>
                        <div class="decision-strip ${stripClass}">${this.esc(stripText)}</div>
                        <p class="small muted" style="margin-bottom:8px;">
                            ${res
                                ? `Gate: <strong class="mono">${this.esc(res.gateId)}</strong> &mdash; ${this.esc(res.direction)} | Plate: <strong class="mono">${this.esc(this.plateText(res.plate || "—"))}</strong> | Mode: <strong>${this.esc(res.mode)}</strong>`
                                : "Select a gate and press Process Gate Check to verify access."}
                        </p>
                        <div class="barrier-schematic">${this.renderBarrierSvg(res ? res.outcome : "standby")}</div>
                        <div class="latency-bar">
                            <span>${res ? `${res.latencyMs} ms (&lt; 1500 ms NFR1)` : "Ready (&lt; 1500 ms target — NFR1)"}</span>
                            <span class="muted">${res ? (res.latencyMs < 1500 ? "SLA PASS" : "SLA SLOW") : "Peak: 500 tx / 15m"}</span>
                        </div>
                    </div>

                    <div class="card">
                        <h2 class="card-title" style="margin-bottom:10px;">Recent Gate Logs</h2>
                        <div class="table-wrap">
                            <table class="ruled">
                                <thead><tr><th>Time</th><th>Gate</th><th>Plate</th><th>Conf</th><th>Decision</th></tr></thead>
                                <tbody>
                                    ${this.store.gateLogs.slice(0, 7).map((l, idx) => `
                                        <tr class="${res && idx === 0 ? "row-fresh" : ""}">
                                            <td class="mono small">${this.esc(l.timestamp)}</td>
                                            <td class="mono small">${this.esc(l.gateId)} &mdash; ${this.esc(l.direction)}</td>
                                            <td class="mono"><strong>${this.esc(this.plateText(l.capturedPlate))}</strong></td>
                                            <td class="mono">${Number(l.confidenceScore).toFixed(0)}%</td>
                                            <td>${this.statusPill(l.decision)}</td>
                                        </tr>
                                    `).join("")}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const gcGate = document.getElementById("gcGate");
        const gcDir = document.getElementById("gcDir");
        gcGate.addEventListener("change", () => {
            const g = this.store.findGateById(gcGate.value);
            if (g) gcDir.value = g.direction;
        });

        this.root.querySelectorAll('input[name="gcMode"]').forEach((r) => {
            r.addEventListener("change", () => {
                this.simMethod = r.value;
                document.getElementById("gcAnprWrap").classList.toggle("hidden", this.simMethod !== "ANPR");
                document.getElementById("gcQrWrap").classList.toggle("hidden", this.simMethod !== "QR");
            });
        });

        const confSlider = document.getElementById("gcConf");
        const confVal = document.getElementById("gcConfVal");
        confSlider.addEventListener("input", () => { confVal.textContent = `${confSlider.value}%`; });
        this.root.querySelectorAll("[data-set-conf]").forEach((btn) => {
            btn.addEventListener("click", () => {
                confSlider.value = btn.dataset.setConf;
                confVal.textContent = `${btn.dataset.setConf}%`;
            });
        });

        this.bindFillLinks();

        document.getElementById("gateForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const res = this.gateCtrl.simulateGateEvent({
                gateId: gcGate.value,
                directionOverride: gcDir.value,
                method: this.simMethod,
                plateInput: document.getElementById("gcPlate").value,
                qrInput: document.getElementById("gcQr").value,
                confidence: confSlider.value,
                offlineOverride: document.getElementById("gcOffline").checked
            });
            this.lastGateResult = res;
            this.showBanner(res.message, res.outcome === "approved" ? "success" : (res.outcome === "flagged" ? "warn" : "error"));
            this.render();
        });
    }

    /* ============================================================
       11. NFR & SECURITY MONITOR (NFR1–NFR6 + UC18 Log)
       ============================================================ */
    renderNfrSecurity() {
        const bm = this.lastBenchmark;
        const offlineGates = this.store.gates.filter((g) => !g.isOnline).length;
        const visitorCount = this.store.users.filter((u) => u instanceof Visitor).length;
        const hasCardFields = /cardNumber|cvv|pan/i.test(JSON.stringify(this.store.transactions));

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">NFR &amp; Security Monitor</h1>
                    <p class="page-subtitle">Live verification of Non-Functional Requirements NFR1–NFR6, Egyptian PDPL compliance, and X6 notifications log.</p>
                </div>
            </div>

            <div class="nfr-card">
                <div class="nfr-head">
                    <h2 class="nfr-title">NFR1 &mdash; Performance &amp; Peak Load (500 Gate Tx / 15 min)</h2>
                    <button class="btn btn-primary btn-sm" id="runBenchBtn" type="button">Run Peak Load Benchmark (500 Gate Tx)</button>
                </div>
                <p class="small muted">Target: Gate validation &le; 1500 ms (p99), Web portal render &lt; 2000 ms. Last view render: <strong class="mono">${this.lastRenderMs} ms</strong>.</p>
                ${bm ? `
                    <div class="latency-bar" style="margin-top:10px;">
                        <span>Processed: <strong>${bm.totalTx} tx</strong> in <strong>${bm.totalMs} ms</strong></span>
                        <span>Avg: <strong>${bm.avgMs} ms</strong> | p99: <strong>${bm.p99Ms} ms</strong> | Max: <strong>${bm.maxMs} ms</strong></span>
                        <span class="pill ${bm.passed ? "pill-ok" : "pill-err"}">${bm.passed ? "PASS (<1500ms)" : "FAIL"}</span>
                    </div>
                ` : ""}
            </div>

            <div class="two-col-grid">
                <div class="nfr-card">
                    <div class="nfr-head">
                        <h2 class="nfr-title">NFR2 &mdash; Availability &amp; Offline Continuity</h2>
                        <span class="pill pill-ok">99.8% (07:30&ndash;17:00)</span>
                    </div>
                    <p class="small muted" style="margin-bottom:10px;">Portal operates 24/7 (99.5% monthly). Gates offline: <strong class="mono">${offlineGates} / ${this.store.gates.length}</strong>. Toggle any gate to test manual guard fallback (C5):</p>
                    <div class="btn-group">
                        ${this.store.gates.map((g) => `<button class="btn btn-sm ${g.isOnline ? "btn-secondary" : "btn-danger"}" type="button" data-nfr-gate="${g.gateId}">${g.gateId}: ${g.isOnline ? "Online" : "Offline"}</button>`).join("")}
                    </div>
                </div>

                <div class="nfr-card">
                    <div class="nfr-head">
                        <h2 class="nfr-title">NFR3 &mdash; Real-Time Occupancy Sync</h2>
                        <span class="pill pill-ok">&lt; 1s Event Sync</span>
                    </div>
                    <p class="small muted">Entry-minus-exit counts update lot availability immediately on every gate action with zero background polling loops. Offline counters label lots <strong>Estimated</strong> with last sync timestamp (UC10).</p>
                </div>

                <div class="nfr-card">
                    <div class="nfr-head">
                        <h2 class="nfr-title">NFR4 &amp; NFR5 &mdash; RBAC, PCI-DSS &amp; SSO</h2>
                        <span class="pill ${!hasCardFields ? "pill-ok" : "pill-err"}">${!hasCardFields ? "Zero Card Data" : "Review Needed"}</span>
                    </div>
                    <p class="small muted">Role-Based Access Control enforced across all 7 actor types. Zero local passwords stored (SAML 2.0 / OpenID Connect SSO + single-use Visitor tokens). PCI-DSS hosted checkout stores zero card numbers or CVVs (C4).</p>
                </div>

                <div class="nfr-card">
                    <div class="nfr-head">
                        <h2 class="nfr-title">NFR6 &mdash; Egyptian PDPL (Law No. 151 of 2020)</h2>
                        <span class="pill pill-info">Visitors: ${visitorCount}</span>
                    </div>
                    <p class="small muted" style="margin-bottom:10px;">Personal license plate privacy masking and retention cleanup for closed visitor records (no active tokens, passes, or open citations).</p>
                    <div class="btn-group">
                        <button class="btn btn-sm btn-secondary" id="toggleMaskBtn" type="button">${this.store.privacyMaskPlates ? "Unmask License Plates" : "Mask License Plates"}</button>
                        <button class="btn btn-sm btn-warn" id="purgeVisitorsBtn" type="button">Purge Closed Visitor Records</button>
                    </div>
                </div>
            </div>

            <div class="card">
                <h2 class="card-title" style="margin-bottom:12px;">Automated Notifications Log (X6 / UC18) &mdash; ${this.store.notifications.length} entries</h2>
                <div class="table-wrap">
                    <table class="ruled">
                        <thead><tr><th>ID</th><th>Time</th><th>Event</th><th>Recipient</th><th>Message</th></tr></thead>
                        <tbody>
                            ${this.store.notifications.slice(0, 15).map((n) => `
                                <tr>
                                    <td class="mono">${this.esc(n.id)}</td>
                                    <td class="mono small">${this.esc(n.timestamp)}</td>
                                    <td><span class="pill pill-info">${this.esc(n.eventType)}</span></td>
                                    <td class="small">${this.esc(n.recipient)}</td>
                                    <td class="small">${this.esc(n.message)}</td>
                                </tr>
                            `).join("") || '<tr><td colspan="5" class="muted">No notifications logged yet.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        document.getElementById("runBenchBtn").addEventListener("click", () => {
            this.lastBenchmark = this.gateCtrl.runPeakLoadBenchmark(500);
            this.showBanner(`Peak Load Benchmark complete: 500 gate tx in ${this.lastBenchmark.totalMs} ms (p99: ${this.lastBenchmark.p99Ms} ms < 1500 ms NFR1).`, this.lastBenchmark.passed ? "success" : "error");
            this.render();
        });

        this.root.querySelectorAll("[data-nfr-gate]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = this.permitCtrl.toggleGateOnline(btn.dataset.nfrGate);
                this.showBanner(res.message, res.ok ? "info" : "error");
                this.render();
            });
        });

        document.getElementById("toggleMaskBtn").addEventListener("click", () => {
            this.store.privacyMaskPlates = !this.store.privacyMaskPlates;
            this.store.saveAll();
            this.showBanner(`PDPL plate privacy masking turned ${this.store.privacyMaskPlates ? "ON" : "OFF"}.`, "info");
            this.render();
        });

        document.getElementById("purgeVisitorsBtn").addEventListener("click", () => {
            const res = this.permitCtrl.purgeClosedVisitorRecords();
            this.showBanner(res.message, res.purgedCount > 0 ? "success" : "info");
            this.render();
        });
    }

    /* ============================================================
       12. SYSTEM TESTS — ALL 18 SECTION 10 ACCEPTANCE TESTS
       ============================================================ */
    renderSystemTests() {
        const rep = this.lastTestReport;

        this.root.innerHTML = `
            <div class="page-head">
                <div>
                    <h1 class="page-title">System Tests &mdash; Acceptance Suite</h1>
                    <p class="page-subtitle">Executes all 18 Section 10 Acceptance Tests (AT-01 to AT-18) in an isolated sandbox without altering your demo data.</p>
                </div>
                <button class="btn btn-primary" id="runAll18Btn" type="button">Run All 18 Acceptance Tests</button>
            </div>

            <div class="four-col-grid" style="margin-bottom:20px;">
                <div class="kpi-card"><div class="kpi-label">Total Tests</div><div class="kpi-value">${rep ? rep.total : 18}</div></div>
                <div class="kpi-card"><div class="kpi-label">Passed</div><div class="kpi-value" style="color:var(--ok-text);">${rep ? rep.passed : "&mdash;"}</div></div>
                <div class="kpi-card"><div class="kpi-label">Failed</div><div class="kpi-value" style="color:${rep && rep.failed > 0 ? "var(--err-text)" : "var(--text-main)"};">${rep ? rep.failed : "&mdash;"}</div></div>
                <div class="kpi-card"><div class="kpi-label">Duration</div><div class="kpi-value">${rep ? `${rep.durationMs} ms` : "&mdash;"}</div></div>
            </div>

            <div class="card">
                <div class="card-header">
                    <h2 class="card-title">Acceptance Test Results (AT-01 &ndash; AT-18)</h2>
                    ${rep ? `<span class="pill ${rep.failed === 0 ? "pill-ok" : "pill-err"}">${rep.passed} / ${rep.total} PASS</span>` : '<span class="pill pill-neutral">Ready</span>'}
                </div>
                ${rep ? `
                    <div class="test-progress-wrap">
                        <div class="test-progress-meta">
                            <span>Pass Rate Progress</span>
                            <span class="mono"><strong>${Math.round((rep.passed / rep.total) * 100)}%</strong> (${rep.passed}/${rep.total})</span>
                        </div>
                        <div class="test-progress-track">
                            <div class="test-progress-fill ${rep.failed > 0 ? "has-fail" : ""}" style="width:${Math.round((rep.passed / rep.total) * 100)}%;"></div>
                        </div>
                    </div>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead>
                                <tr>
                                    <th>Test ID</th>
                                    <th>FR</th>
                                    <th>Description</th>
                                    <th>Actual Result</th>
                                    <th>Time</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rep.results.map((r) => `
                                    <tr>
                                        <td class="mono"><strong>${this.esc(r.id)}</strong></td>
                                        <td class="mono small">${this.esc(r.fr)}</td>
                                        <td><strong>${this.esc(r.title)}</strong></td>
                                        <td class="small muted">${this.esc(r.actual)}</td>
                                        <td class="mono small">${r.durationMs} ms</td>
                                        <td>${r.passed ? '<span class="pill pill-ok">PASS</span>' : '<span class="pill pill-err">FAIL</span>'}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                ` : '<p class="muted">Click <strong>Run All 18 Acceptance Tests</strong> to verify FR01–FR12, including dynamic account creation, gate SLA (&lt;1500ms), citations, appeals, refunds, CSV exports, and X6 notifications.</p>'}
            </div>
        `;

        document.getElementById("runAll18Btn").addEventListener("click", () => {
            this.lastTestReport = this.testRunner.runAll();
            const ok = this.lastTestReport.failed === 0;
            this.showBanner(`Acceptance Suite complete: ${this.lastTestReport.passed}/${this.lastTestReport.total} tests passed in ${this.lastTestReport.durationMs} ms. Live data preserved.`, ok ? "success" : "error");
            this.render();
        });
    }

    bindFillLinks() {
        this.root.querySelectorAll("[data-fill-id]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const el = document.getElementById(btn.dataset.fillId);
                if (el) {
                    el.value = btn.dataset.fillVal;
                    el.focus();
                }
            });
        });
    }
}

/* ============================================================
   Bootstrap (Dependency Injection Wiring)
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
    const storageAdapter = new LocalStorageAdapter("scpms_web_state_v3");
    const store = new DataStore(storageAdapter);
    store.loadAll();

    const paymentMethod = new CardPayment();
    const gateController = new GateEnforcementController(store, paymentMethod);
    const permitController = new PermitController(store, gateController);
    const testRunner = new AcceptanceTestRunner("scpms_web_state_v3");

    const view = new WebView(store, permitController, gateController, testRunner);
    view.render();
});
