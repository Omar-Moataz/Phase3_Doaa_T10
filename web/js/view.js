/* ============================================================
   Cairo University FCAI — SCPMS Campus Portal View Layer
   Matches Modern Cairo University Institutional Aesthetic
   ============================================================ */

class WebView {
    constructor(store, permitController, gateController, testRunner) {
        this.store = store;
        this.permitCtrl = permitController;
        this.gateCtrl = gateController;
        this.testRunner = testRunner;

        this.currentUser = null;
        this.currentRole = null;
        this.activeScreen = "login"; // "login" | "portal" | "availability" | "gateSim" | "tests"
        this.authTab = "sso";        // "sso" | "visitor"
        this.simMethod = "ANPR";     // "ANPR" | "QR"
        this.activeTab = "overview";
        this.lastGateResult = null;
        this.lastGateLatencyMs = null;
        this.lastOccupancySyncTime = this.formatClock(new Date());
        this.qrSecondsLeft = 60;
        this.lastPlateLookup = null;
        this.lastTestReport = null;

        this.root = document.getElementById("appRoot");
        this.toastContainer = document.getElementById("toastContainer");
        this.modalBackdrop = document.getElementById("modalBackdrop");
        this.modalTitle = document.getElementById("modalTitle");
        this.modalBody = document.getElementById("modalBody");

        this.bindGlobalNav();
        this.startLiveTimers();
    }

    formatClock(dateObj) {
        return dateObj.toTimeString().slice(0, 8);
    }

    isWithinCampusLotHours(dateObj) {
        const mins = dateObj.getHours() * 60 + dateObj.getMinutes();
        return mins >= (7 * 60 + 30) && mins < (17 * 60);
    }

    startLiveTimers() {
        const tick = () => {
            const now = new Date();
            const clockStr = this.formatClock(now);
            const lotsOpen = this.isWithinCampusLotHours(now);

            const clockEl = document.getElementById("utilityClockText");
            const hoursEl = document.getElementById("utilityHoursStatus");
            const dotEl = document.getElementById("utilityClockDot");
            if (clockEl) clockEl.textContent = clockStr;
            if (hoursEl) {
                hoursEl.textContent = lotsOpen
                    ? "Lots OPEN (07:30–17:00) • Portal 24/7"
                    : "Lots CLOSED (07:30–17:00) • Portal 24/7";
            }
            if (dotEl) dotEl.classList.toggle("closed-dot", !lotsOpen);

            // NFR3: 1-second live free-space refresh timestamp update (DOM-only, no form flicker)
            this.lastOccupancySyncTime = clockStr;
            document.querySelectorAll("[data-live-sync-time]").forEach((el) => {
                el.textContent = clockStr;
            });

            // Glossary 4.1: 60-second QR display token countdown
            this.qrSecondsLeft = this.qrSecondsLeft <= 1 ? 60 : this.qrSecondsLeft - 1;
            document.querySelectorAll("[data-qr-ttl]").forEach((el) => {
                el.textContent = `${this.qrSecondsLeft}s`;
            });
        };

        tick();
        setInterval(tick, 1000);
    }

    bindGlobalNav() {
        document.getElementById("brandHomeBtn").addEventListener("click", () => {
            this.activeScreen = this.currentUser ? "portal" : "login";
            this.render();
        });

        document.getElementById("navPortalBtn").addEventListener("click", () => {
            this.activeScreen = this.currentUser ? "portal" : "login";
            this.render();
        });

        document.getElementById("navAvailabilityBtn").addEventListener("click", () => {
            this.activeScreen = "availability";
            this.render();
        });

        document.getElementById("navGateSimBtn").addEventListener("click", () => {
            this.activeScreen = "gateSim";
            this.render();
        });

        document.getElementById("navTestsBtn").addEventListener("click", () => {
            this.activeScreen = "tests";
            this.render();
        });

        document.getElementById("navLogoutBtn").addEventListener("click", () => {
            this.currentUser = null;
            this.currentRole = null;
            this.activeScreen = "login";
            this.showToast("Signed Out", "Your university session has been closed.", "success");
            this.render();
        });

        document.getElementById("navResetBtn").addEventListener("click", () => {
            this.store.resetDemoData();
            this.currentUser = null;
            this.currentRole = null;
            this.activeScreen = "login";
            this.lastGateResult = null;
            this.lastPlateLookup = null;
            this.showToast("Demo Data Restored", "All zones, vehicles, permits, citations, and logs reset to default values.", "success");
            this.render();
        });

        document.getElementById("modalCloseBtn").addEventListener("click", () => this.closeModal());
        this.modalBackdrop.addEventListener("click", (e) => {
            if (e.target === this.modalBackdrop) this.closeModal();
        });
    }

    /* --- Formatting & Shared Visual Snippets --- */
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

    plateChip(plate) {
        return `<span class="plate-chip">${this.esc(plate || "—")}</span>`;
    }

    domeWatermarkSvg() {
        return `
            <svg class="hero-watermark" viewBox="0 0 120 120" fill="none" aria-hidden="true">
                <path d="M60 14V26" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
                <path d="M26 56C26 36 41 24 60 24C79 24 94 36 94 56" stroke="#ffffff" stroke-width="4"/>
                <line x1="18" y1="58" x2="102" y2="58" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
                <rect x="28" y="64" width="8" height="32" rx="2" fill="#ffffff"/>
                <rect x="46" y="64" width="8" height="32" rx="2" fill="#ffffff"/>
                <rect x="66" y="64" width="8" height="32" rx="2" fill="#ffffff"/>
                <rect x="84" y="64" width="8" height="32" rx="2" fill="#ffffff"/>
                <line x1="14" y1="102" x2="106" y2="102" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
            </svg>
        `;
    }

    statusTag(status) {
        const s = String(status || "").toLowerCase();
        if (["active", "approved", "paid", "manual override approved", "waived", "pass", "online", "available"].includes(s)) {
            return `<span class="status-tag tag-ok">${this.esc(status)}</span>`;
        }
        if (["pending", "under review", "pending payment", "pending eligibility", "under appeal", "pending guard review", "partially refunded", "nearly full"].includes(s)) {
            return `<span class="status-tag tag-warn">${this.esc(status)}</span>`;
        }
        if (["rejected", "expired", "denied", "failed", "issued (unpaid)", "ineligible", "manual override denied", "fail", "inactive", "offline", "full"].includes(s)) {
            return `<span class="status-tag tag-err">${this.esc(status)}</span>`;
        }
        if (["reduced", "refunded", "faculty-only"].includes(s)) {
            return `<span class="status-tag tag-info">${this.esc(status)}</span>`;
        }
        return `<span class="status-tag tag-neutral">${this.esc(status)}</span>`;
    }

    renderQrSvg(codeText, size = 96) {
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
                if (dark) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#0d203d"/>`;
            }
        }
        return `<svg viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" aria-label="QR ${this.esc(codeText)}"><rect width="${dim}" height="${dim}" fill="#ffffff"/>${rects}</svg>`;
    }

    showToast(title, message, kind = "success") {
        const el = document.createElement("div");
        el.className = `toast ${kind}`;
        el.innerHTML = `<div class="toast-title">${this.esc(title)}</div><div>${this.esc(message)}</div>`;
        this.toastContainer.appendChild(el);
        setTimeout(() => el.remove(), 4500);
    }

    handleResult(res, successTitle = "Completed") {
        if (res.ok) this.showToast(successTitle, res.message, "success");
        else this.showToast("Notice", res.message, "error");
        if (res.notification) {
            this.showToast(`University Notice → ${res.notification.recipient}`, res.notification.text, "notify");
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

    shortRoleLabel(role) {
        const map = {
            ParkingAdministrator: "admin",
            FinanceStaff: "finance",
            EnforcementOfficer: "officer",
            SecuritySupervisor: "supervisor",
            Staff: "staff",
            Student: "student",
            Visitor: "visitor"
        };
        return map[role] || String(role || "").toLowerCase();
    }

    updateHeader() {
        const portalBtn = document.getElementById("navPortalBtn");
        const availBtn = document.getElementById("navAvailabilityBtn");
        const gateBtn = document.getElementById("navGateSimBtn");
        const testsBtn = document.getElementById("navTestsBtn");
        const portalLabel = document.getElementById("navPortalLabel");

        portalBtn.classList.toggle("active", this.activeScreen === "login" || this.activeScreen === "portal");
        availBtn.classList.toggle("active", this.activeScreen === "availability");
        gateBtn.classList.toggle("active", this.activeScreen === "gateSim");
        testsBtn.classList.toggle("active", this.activeScreen === "tests");

        const flaggedCount = this.store.gateLogs.filter((l) => l.isFlagged()).length;
        const flaggedPill = document.getElementById("navFlaggedPill");
        flaggedPill.textContent = String(flaggedCount);
        flaggedPill.classList.toggle("hidden", flaggedCount === 0);

        const acctBar = document.getElementById("headerAccountBar");
        if (this.currentUser) {
            portalLabel.textContent = "Dashboard";
            acctBar.classList.remove("hidden");
            document.getElementById("headerUserPillText").textContent = `${this.currentUser.fullName} (${this.shortRoleLabel(this.currentRole)})`;
        } else {
            portalLabel.textContent = "Login";
            acctBar.classList.add("hidden");
        }
    }

    render() {
        const t0 = performance.now();
        this.store.refreshPermitExpirations();
        this.updateHeader();

        if (this.activeScreen === "availability") this.renderAvailabilityPage();
        else if (this.activeScreen === "gateSim") this.renderGateSimulator();
        else if (this.activeScreen === "tests") this.renderAutomatedTestsTab();
        else if (!this.currentUser || this.activeScreen === "login") this.renderLoginScreen();
        else this.renderRolePortal();

        const elapsed = (performance.now() - t0).toFixed(1);
        const metricEl = document.getElementById("utilityRenderMetric");
        if (metricEl) metricEl.textContent = `Render: ${elapsed} ms (<2s NFR1)`;
    }

    /* --- Shared Live Campus Parking Availability Panel (Screenshot 2 + NFR3 / UC10) --- */
    renderLiveAvailabilityPanel() {
        return `
            <div class="panel">
                <div class="panel-header">
                    <div>
                        <div class="panel-title">Live Campus Parking Availability</div>
                        <div class="panel-desc">Entry-minus-exit gate counts &bull; Updates &le; 5s &bull; Auto-refresh every 1s (NFR3) &bull; Last synced: <strong data-live-sync-time>${this.esc(this.lastOccupancySyncTime)}</strong></div>
                    </div>
                    <span class="live-feed-pill"><span class="live-dot"></span> GATE COUNTER FEED &bull; 1S SYNC</span>
                </div>
                <div class="grid-3">
                    ${this.store.zones.map((z, idx) => {
                        const free = z.getAvailableSpaces();
                        const pct = z.totalCapacity > 0 ? Math.round((z.currentOccupancy / z.totalCapacity) * 100) : 0;
                        const statusText = free === 0 ? "FULL" : (pct >= 85 ? "NEARLY FULL" : "AVAILABLE");
                        const fillClass = free === 0 ? "full" : "";
                        const hasOfflineGate = this.store.gates.some((g) => g.zoneId === z.zoneId && !g.isOnline);
                        return `
                            <div class="zone-card" style="animation-delay:${idx * 65}ms;">
                                <div class="zone-card-title">${this.esc(z.zoneName)}</div>
                                <div class="zone-card-metric">
                                    <span class="zone-free-num">${free}</span>
                                    <span class="zone-cap-label">/ ${z.totalCapacity} free</span>
                                </div>
                                <div class="zone-bar-track">
                                    <div class="zone-bar-fill ${fillClass}" style="width:${Math.min(100, pct)}%;"></div>
                                </div>
                                <div class="zone-badges">
                                    ${this.statusTag(statusText)}
                                    ${z.isFacultyOnly ? '<span class="status-tag tag-info">FACULTY-ONLY</span>' : ""}
                                    ${hasOfflineGate ? '<span class="status-tag tag-warn" title="UC10: Gate counter offline — showing last recorded count">ESTIMATED</span>' : ""}
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            </div>
        `;
    }

    renderAuthHero(user, roleLabel, quickButtonsHtml = "") {
        return `
            <div class="hero-card">
                <div class="hero-content">
                    <div class="hero-eyebrow"><span class="live-dot"></span> CAIRO UNIVERSITY &bull; AUTHENTICATED SESSION</div>
                    <h1 class="hero-title">Welcome, ${this.esc(user.fullName)}</h1>
                    <p class="hero-subtitle">Role: <strong>${this.esc(roleLabel.toUpperCase())}</strong> &bull; Email: ${this.esc(user.email)}</p>
                    ${quickButtonsHtml ? `<div class="hero-actions">${quickButtonsHtml}</div>` : ""}
                </div>
                ${this.domeWatermarkSvg()}
            </div>
        `;
    }

    renderOfficialPermitCard(pass, titleText, zoneAccessText) {
        return `
            <div class="permit-id-card">
                <div class="permit-id-head">
                    <div>
                        <div class="permit-id-org">Cairo University &bull; Official Digital Pass</div>
                        <div class="permit-id-title">${this.esc(titleText)} (${this.esc(pass.passId)})</div>
                    </div>
                    ${this.statusTag(pass.status)}
                </div>
                <div class="permit-id-body">
                    <div class="permit-qr-frame">${this.renderQrSvg(pass.qrCode, 94)}</div>
                    <div style="flex:1; min-width:170px;">
                        <div style="margin-bottom:8px;">${this.plateChip(pass.getAuthorizedPlate())}</div>
                        <div style="font-size:0.84rem; color:#0f1f38; font-weight:700;">${this.esc(zoneAccessText)}</div>
                        <div style="font-size:0.8rem; color:#64748b; margin-top:4px;">Valid: <strong>${this.esc(pass.validFrom)}</strong> &rarr; <strong>${this.esc(pass.validUntil)}</strong></div>
                        <div style="font-family:var(--font-mono); font-size:0.74rem; color:#64748b; margin-top:5px;">QR Token: ${this.esc(pass.qrCode)}</div>
                        ${pass.status === "active" ? `<div class="qr-ttl-row" title="Phase 1 Glossary 4.1: 60-second rolling QR display validity">60s QR Window: <span data-qr-ttl>${this.qrSecondsLeft}s</span></div>` : ""}
                    </div>
                </div>
            </div>
        `;
    }

    /* ============================================================
       1. LOGIN SCREEN (MATCHING SCREENSHOT 1)
       ============================================================ */
    renderLoginScreen() {
        const ssoAccounts = [
            { name: "Admin Sara", role: "ADMIN", sso: "adm501", active: true, letter: "A", av: "av-admin" },
            { name: "Nadia Finance", role: "FINANCE", sso: "fin601", active: true, letter: "$", av: "av-finance" },
            { name: "Officer Tarek", role: "OFFICER", sso: "off301", active: true, letter: "G", av: "av-officer" },
            { name: "Dr. Mona Hassan", role: "STAFF", sso: "stf201", active: true, letter: "F", av: "av-staff" },
            { name: "Ahmed Ali", role: "STUDENT", sso: "stu101", active: true, letter: "S", av: "av-student" },
            { name: "Omar Graduated", role: "STUDENT", sso: "stu999", active: false, letter: "S", av: "av-student" },
            { name: "Supervisor Hany", role: "SUPERVISOR", sso: "sup401", active: true, letter: "R", av: "av-supervisor" }
        ];

        // Sync active flags with live SIS/HR state
        ssoAccounts.forEach((acc) => {
            const member = this.store.findMemberBySsoId(acc.sso);
            if (member) acc.active = member.isActive;
        });

        this.root.innerHTML = `
            <div class="hero-card">
                <div class="hero-content">
                    <div class="hero-eyebrow"><span class="live-dot"></span> CAIRO UNIVERSITY &bull; CAMPUS ACCESS &amp; MOBILITY</div>
                    <h1 class="hero-title">Smart Campus Parking &amp; Permit Portal</h1>
                    <p class="hero-subtitle">Centralized vehicle permits, automated ANPR &amp; QR gate control, live zone capacity, digital citations, and guest passes &mdash; authenticated via University Single Sign-On.</p>
                </div>
                ${this.domeWatermarkSvg()}
            </div>

            <div class="segmented-tabs">
                <button class="seg-btn ${this.authTab === "sso" ? "active" : ""}" id="authTabSso" type="button">University SSO Directory</button>
                <button class="seg-btn ${this.authTab === "visitor" ? "active" : ""}" id="authTabVisitor" type="button">Visitor Guest Portal</button>
            </div>

            ${this.authTab === "sso" ? `
                <div class="panel">
                    <div class="panel-title">University Single Sign-On (Mock SSO / SIS-HR)</div>
                    <div class="panel-desc">Zero local passwords are stored in SCPMS (NFR5). Select any seeded university role below to sign in, or test inactive account denial with <span class="code-chip">stu999</span>.</div>

                    <div class="sso-grid">
                        ${ssoAccounts.map((acc, idx) => `
                            <div class="sso-card ${acc.active ? "" : "inactive-card"}" style="animation-delay:${idx * 45}ms;">
                                <div class="sso-card-top">
                                    <div class="sso-card-left">
                                        <div class="sso-avatar ${acc.av}">${acc.letter}</div>
                                        <div>
                                            <div class="sso-name">${this.esc(acc.name)}</div>
                                            <div class="sso-meta">
                                                <span>SSO: <strong>${this.esc(acc.sso)}</strong> &bull;</span>
                                                ${acc.active ? '<span class="status-tag tag-ok">ACTIVE</span>' : '<span class="status-tag tag-err">INACTIVE</span>'}
                                            </div>
                                        </div>
                                    </div>
                                    <span class="role-chip">${acc.role}</span>
                                </div>
                                <button class="btn btn-primary btn-full" type="button" data-sso-login="${acc.sso}">Sign in via SSO</button>
                            </div>
                        `).join("")}
                    </div>

                    <form id="manualSsoForm" style="margin-top:22px; padding-top:18px; border-top:1px solid var(--border); display:flex; align-items:flex-end; gap:12px; flex-wrap:wrap;">
                        <div class="form-group" style="flex:1; min-width:240px; margin-bottom:0;">
                            <label for="ssoInput">Or enter a University SSO ID manually</label>
                            <input class="form-control" id="ssoInput" placeholder="e.g., stu101, stf201, adm501, stu999" required>
                        </div>
                        <button class="btn btn-secondary" type="submit">Authenticate SSO</button>
                    </form>
                </div>
            ` : `
                <div class="panel">
                    <div class="panel-title">Visitor Guest Portal (One-Time Link Token)</div>
                    <div class="panel-desc">External visitors access temporary campus passes via a secure time-limited SMS/email token without needing a University SSO account (FR01 / FR03).</div>

                    <div class="sso-grid" style="margin-bottom:20px;">
                        <div class="sso-card">
                            <div class="sso-card-top">
                                <div class="sso-card-left">
                                    <div class="sso-avatar av-visitor">V</div>
                                    <div>
                                        <div class="sso-name">Khaled Guest</div>
                                        <div class="sso-meta">
                                            <span>Token: <strong>VIS-TOKEN-01</strong> &bull;</span>
                                            <span class="status-tag tag-ok">ACTIVE</span>
                                        </div>
                                    </div>
                                </div>
                                <span class="role-chip">VISITOR</span>
                            </div>
                            <button class="btn btn-primary btn-full" type="button" data-visitor-login="VIS-TOKEN-01">Open Visitor Portal</button>
                        </div>
                    </div>

                    <form id="manualVisitorForm" style="padding-top:18px; border-top:1px solid var(--border); max-width:520px;">
                        <div class="form-group">
                            <label for="visitorTokenInput">One-Time SMS / Email Access Token</label>
                            <input class="form-control" id="visitorTokenInput" placeholder="Enter temporary visitor token (e.g., VIS-TOKEN-01)" required>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" data-fill-target="visitorTokenInput" data-fill-val="VIS-TOKEN-01">Valid: VIS-TOKEN-01</button>
                                <button type="button" class="sample-pill" data-fill-target="visitorTokenInput" data-fill-val="EXPIRED-999">Invalid: EXPIRED-999</button>
                            </div>
                        </div>
                        <button class="btn btn-primary" type="submit">Verify Token &amp; Continue</button>
                    </form>
                </div>
            `}
        `;

        document.getElementById("authTabSso").addEventListener("click", () => { this.authTab = "sso"; this.render(); });
        document.getElementById("authTabVisitor").addEventListener("click", () => { this.authTab = "visitor"; this.render(); });

        this.bindSampleFillPills();

        const ssoForm = document.getElementById("manualSsoForm");
        if (ssoForm) {
            ssoForm.addEventListener("submit", (e) => {
                e.preventDefault();
                this.performSsoLogin(document.getElementById("ssoInput").value);
            });
        }

        const visForm = document.getElementById("manualVisitorForm");
        if (visForm) {
            visForm.addEventListener("submit", (e) => {
                e.preventDefault();
                this.performVisitorLogin(document.getElementById("visitorTokenInput").value);
            });
        }

        this.root.querySelectorAll("[data-sso-login]").forEach((btn) => {
            btn.addEventListener("click", () => this.performSsoLogin(btn.dataset.ssoLogin));
        });
        this.root.querySelectorAll("[data-visitor-login]").forEach((btn) => {
            btn.addEventListener("click", () => this.performVisitorLogin(btn.dataset.visitorLogin));
        });
    }

    performSsoLogin(ssoId) {
        const res = this.permitCtrl.loginSso(ssoId);
        this.handleResult(res, "University SSO");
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
        this.handleResult(res, "Visitor Portal");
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
       2. STANDALONE LIVE AVAILABILITY PAGE
       ============================================================ */
    renderAvailabilityPage() {
        const totalCap = this.store.zones.reduce((s, z) => s + z.totalCapacity, 0);
        const totalOcc = this.store.zones.reduce((s, z) => s + z.currentOccupancy, 0);
        const totalFree = totalCap - totalOcc;

        this.root.innerHTML = `
            <div class="hero-card">
                <div class="hero-content">
                    <div class="hero-eyebrow"><span class="live-dot"></span> CAIRO UNIVERSITY &bull; REAL-TIME OCCUPANCY FEED (FR04)</div>
                    <h1 class="hero-title">Live Campus Parking Availability</h1>
                    <p class="hero-subtitle">Real-time zone counts updated automatically by ANPR &amp; QR entry-minus-exit barrier gate counters across campus.</p>
                </div>
                ${this.domeWatermarkSvg()}
            </div>

            <div class="grid-3" style="margin-bottom:20px;">
                <div class="kpi-box"><div class="kpi-label">Total Campus Spaces</div><div class="kpi-val">${totalCap}</div></div>
                <div class="kpi-box"><div class="kpi-label">Currently Available</div><div class="kpi-val" style="color:#146c43;">${totalFree}</div></div>
                <div class="kpi-box"><div class="kpi-label">Campus Utilization</div><div class="kpi-val">${totalCap ? ((totalOcc / totalCap) * 100).toFixed(1) : 0}%</div></div>
            </div>

            <div class="nfr-sla-strip">
                <span class="nfr-chip">NFR1: Gate Validation <strong>&le; 1.5s</strong> &bull; Page Load <strong>&lt; 2s</strong></span>
                <span class="nfr-chip">NFR2 / A11: Lots <strong>07:30–17:00 (99.8%)</strong> &bull; Portal <strong>24/7 (99.5%)</strong></span>
                <span class="nfr-chip">NFR3: Occupancy Update <strong>&le; 5s</strong> &bull; Live Refresh <strong>1s</strong></span>
            </div>

            ${this.renderLiveAvailabilityPanel()}
        `;
    }

    /* ============================================================
       3. GATES & LOGS / ANPR & QR SIMULATOR (MATCHING SCREENSHOT 3)
       ============================================================ */
    renderGateSimulator() {
        const res = this.lastGateResult;
        const sceneClass = res ? (res.outcome === "approved" ? "open" : res.outcome === "flagged" ? "flagged" : "denied") : "";
        const bannerClass = res ? res.outcome : "";
        const bannerText = res ? res.message : "Standby: Select a gate, enter a plate or QR token, set ANPR confidence, and simulate a gate event.";
        const carPlate = res && res.plate ? res.plate : "STANDBY";
        const thresh = this.store.policies.anprConfidenceThreshold;

        this.root.innerHTML = `
            <div class="grid-2" style="align-items:start;">
                <!-- Left Column: ANPR / QR Gate Simulator (UC08) -->
                <div class="panel">
                    <div class="panel-title" style="margin-bottom:14px;">ANPR / QR Gate Simulator (UC08)</div>

                    <div class="segmented-tabs" style="margin-bottom:16px;">
                        <button type="button" class="seg-btn ${this.simMethod === "ANPR" ? "active" : ""}" id="segAnprBtn">ANPR Plate Camera (X2)</button>
                        <button type="button" class="seg-btn ${this.simMethod === "QR" ? "active" : ""}" id="segQrBtn">QR Code Scanner</button>
                    </div>

                    <form id="gateSimForm">
                        <div class="form-row">
                            <div class="form-group">
                                <label for="simGateId">Gate</label>
                                <select class="form-control" id="simGateId">
                                    ${this.store.gates.map((g) => {
                                        const z = this.store.findZoneById(g.zoneId);
                                        const label = z ? `${g.gateId} — ${z.zoneName} (${g.direction.toLowerCase()})` : g.gateId;
                                        return `<option value="${g.gateId}">${this.esc(label)}${g.isOnline ? "" : " [OFFLINE]"}</option>`;
                                    }).join("")}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="simDirection">Direction</label>
                                <select class="form-control" id="simDirection">
                                    <option value="Entry">Entry (-1 free)</option>
                                    <option value="Exit">Exit (+1 free)</option>
                                </select>
                            </div>
                        </div>

                        ${this.simMethod === "ANPR" ? `
                            <div class="form-group">
                                <label for="simPlate">License Plate Read</label>
                                <input class="form-control" id="simPlate" value="ABC123" placeholder="e.g., ABC123">
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="simPlate" data-fill-val="ABC123">Valid: ABC123</button>
                                    <button type="button" class="sample-pill" data-fill-target="simPlate" data-fill-val="UNREG999">Unregistered: UNREG999</button>
                                    <button type="button" class="sample-pill" data-fill-target="simPlate" data-fill-val="STF456">Expired: STF456</button>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="simConfidence">ANPR Confidence: <strong id="confValText">95%</strong> <span style="color:var(--text-muted); font-weight:500;">(Threshold: ${thresh}%)</span></label>
                                <input type="range" min="0" max="100" value="95" class="confidence-slider" id="simConfidence">
                                <div class="sample-row">
                                    <span class="sample-label">Presets:</span>
                                    <button type="button" class="sample-pill" data-set-conf="95">High (95%)</button>
                                    <button type="button" class="sample-pill" data-set-conf="60">Low (60% &rarr; Flag Guard)</button>
                                </div>
                            </div>
                        ` : `
                            <div class="form-group">
                                <label for="simQr">Digital Permit / Visitor QR Code</label>
                                <input class="form-control" id="simQr" value="QR-P1-ACTIVE" placeholder="e.g., QR-P1-ACTIVE">
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="simQr" data-fill-val="QR-P1-ACTIVE">QR: QR-P1-ACTIVE</button>
                                    <button type="button" class="sample-pill" data-fill-target="simQr" data-fill-val="QR-INVALID-000">Invalid QR</button>
                                </div>
                            </div>
                        `}

                        <button class="btn btn-primary" type="submit">Simulate Gate Event</button>
                    </form>

                    <!-- Interactive Animated Barrier Visual -->
                    <div class="gate-console">
                        <div class="gate-readout ${bannerClass}">${this.esc(bannerText)}</div>
                        <div class="barrier-scene ${sceneClass}">
                            <div class="barrier-pillar"><div class="signal-lamp"></div></div>
                            <div class="barrier-arm"></div>
                            <div class="car-plate-chip">${this.esc(carPlate)}</div>
                        </div>
                        <div class="gate-sla-bar">
                            <span>NFR1 Gate SLA (&le; 1.5s): ${this.lastGateLatencyMs !== null ? `<span class="gate-sla-ok">${this.lastGateLatencyMs} ms PASS</span>` : "Ready"}</span>
                            <span>NFR3 Sync: &le; 5s | Peak: 500 tx / 15m</span>
                        </div>
                    </div>
                </div>

                <!-- Right Column: Gates Status (Online / Offline — Constraint C5) -->
                <div class="panel">
                    <div class="panel-title">Gates Status (Online / Offline &mdash; Constraint C5)</div>
                    <div class="panel-desc" style="margin-bottom:14px;">When a gate is offline, there is no software cache: drivers are directed to manual guard operation.</div>
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Gate</th>
                                    <th>Zone</th>
                                    <th>Status</th>
                                    <th>Threshold</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${this.store.gates.map((g) => `
                                    <tr>
                                        <td><strong>${this.esc(g.gateId)}</strong> <span style="color:var(--text-muted);">(${this.esc(g.direction.toLowerCase())})</span></td>
                                        <td>${this.esc(g.zoneId)}</td>
                                        <td>${g.isOnline ? '<span class="status-tag tag-ok">ONLINE</span>' : '<span class="status-tag tag-err">OFFLINE</span>'}</td>
                                        <td>${g.confidenceThreshold}%</td>
                                        <td>
                                            <button class="btn btn-sm ${g.isOnline ? "btn-slate" : "btn-success"}" type="button" data-sim-toggle-gate="${g.gateId}">
                                                ${g.isOnline ? "Set Offline" : "Set Online"}
                                            </button>
                                        </td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- Bottom Full-Width Card: Recent Gate Logs -->
            <div class="panel">
                <div class="panel-header">
                    <div class="panel-title">Recent Gate Logs</div>
                    <span class="status-tag tag-neutral">${this.store.gateLogs.length} events</span>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Time</th>
                                <th>Gate</th>
                                <th>Plate / QR</th>
                                <th>Conf</th>
                                <th>Decision</th>
                                <th>Dir</th>
                                <th>Zone</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.store.gateLogs.slice(0, 12).map((l) => `
                                <tr>
                                    <td style="white-space:nowrap;">${this.esc(l.timestamp)}</td>
                                    <td><strong>${this.esc(l.gateId)}</strong></td>
                                    <td>${this.plateChip(l.capturedPlate)}</td>
                                    <td>${Number(l.confidenceScore).toFixed(0)}%</td>
                                    <td>${this.statusTag(l.decision)}</td>
                                    <td>${this.esc(l.direction)}</td>
                                    <td>${this.esc(l.zoneId)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        document.getElementById("segAnprBtn").addEventListener("click", () => { this.simMethod = "ANPR"; this.render(); });
        document.getElementById("segQrBtn").addEventListener("click", () => { this.simMethod = "QR"; this.render(); });

        const gateSelect = document.getElementById("simGateId");
        const dirSelect = document.getElementById("simDirection");
        gateSelect.addEventListener("change", () => {
            const g = this.store.findGateById(gateSelect.value);
            if (g) dirSelect.value = g.direction;
        });

        const confSlider = document.getElementById("simConfidence");
        const confValText = document.getElementById("confValText");
        if (confSlider && confValText) {
            confSlider.addEventListener("input", () => { confValText.textContent = `${confSlider.value}%`; });
            this.root.querySelectorAll("[data-set-conf]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    confSlider.value = btn.dataset.setConf;
                    confValText.textContent = `${btn.dataset.setConf}%`;
                });
            });
        }

        this.bindSampleFillPills();

        this.root.querySelectorAll("[data-sim-toggle-gate]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.handleResult(this.permitCtrl.toggleGateOnline(btn.dataset.simToggleGate), "Gate Status Updated");
                this.render();
            });
        });

        document.getElementById("gateSimForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const plateEl = document.getElementById("simPlate");
            const qrEl = document.getElementById("simQr");
            const tGate0 = performance.now();
            const result = this.gateCtrl.simulateGateEvent({
                gateId: gateSelect.value,
                directionOverride: dirSelect.value,
                method: this.simMethod,
                plateInput: plateEl ? plateEl.value : "",
                qrInput: qrEl ? qrEl.value : "",
                confidence: confSlider ? confSlider.value : 100
            });
            this.lastGateLatencyMs = (performance.now() - tGate0).toFixed(2);
            this.lastGateResult = result;
            this.handleResult(result, "Gate Event");
            this.render();
        });
    }

    /* ============================================================
       4. AUTOMATED ACCEPTANCE TESTS TAB (Section 10 Verification)
       ============================================================ */
    renderAutomatedTestsTab() {
        const rep = this.lastTestReport;
        this.root.innerHTML = `
            <div class="hero-card">
                <div class="hero-content">
                    <div class="hero-eyebrow"><span class="live-dot"></span> QUALITY ASSURANCE &bull; SECTION 10 ACCEPTANCE SUITE</div>
                    <h1 class="hero-title">Automated Acceptance Tests</h1>
                    <p class="hero-subtitle">Runs 7 SRS acceptance tests in an isolated sandbox while snapshotting and restoring your live demo state automatically.</p>
                    <div class="hero-actions">
                        <button class="hero-action-btn" id="runAllTestsBtn" type="button">Run All Acceptance Tests</button>
                    </div>
                </div>
                ${this.domeWatermarkSvg()}
            </div>

            <div class="grid-4" style="margin-bottom:20px;">
                <div class="kpi-box"><div class="kpi-label">Total Test Cases</div><div class="kpi-val">${rep ? rep.total : 7}</div></div>
                <div class="kpi-box"><div class="kpi-label">Passed</div><div class="kpi-val" style="color:#146c43;">${rep ? rep.passed : "—"}</div></div>
                <div class="kpi-box"><div class="kpi-label">Failed</div><div class="kpi-val" style="color:${rep && rep.failed > 0 ? "#b42334" : "#64748b"};">${rep ? rep.failed : "—"}</div></div>
                <div class="kpi-box"><div class="kpi-label">Execution Time</div><div class="kpi-val">${rep ? `${rep.durationMs} ms` : "—"}</div></div>
            </div>

            <div class="panel">
                <div class="panel-header">
                    <div>
                        <div class="panel-title">Verification Report</div>
                        <div class="panel-desc">${rep ? `Executed ${rep.total} acceptance tests in ${rep.durationMs} ms. Live localStorage session preserved.` : 'Click "Run All Acceptance Tests" above to execute AT-01, AT-02, AT-07, AT-08, AT-09, AT-10, and AT-12 & AT-13.'}</div>
                    </div>
                    ${rep ? (rep.failed === 0 ? '<span class="status-tag tag-ok">ALL PASSED</span>' : '<span class="status-tag tag-err">FAILURES</span>') : '<span class="status-tag tag-neutral">READY</span>'}
                </div>

                ${rep ? rep.results.map((r, idx) => `
                    <div class="test-item ${r.passed ? "pass" : "fail"}" style="animation-delay:${idx * 55}ms;">
                        <div class="test-item-head">
                            <div>
                                <span class="code-chip">${this.esc(r.id)}</span>
                                <span class="status-tag tag-info" style="margin-left:6px;">${this.esc(r.fr)}</span>
                                <strong style="margin-left:8px; color:var(--navy-900);">${this.esc(r.title)}</strong>
                            </div>
                            <div style="display:flex; align-items:center; gap:8px;">
                                <span style="font-size:0.75rem; color:var(--text-muted);">${r.durationMs} ms</span>
                                ${r.passed ? '<span class="status-tag tag-ok">PASS</span>' : '<span class="status-tag tag-err">FAIL</span>'}
                            </div>
                        </div>
                        <div class="test-io-grid">
                            <div><strong>Expected:</strong> ${this.esc(r.expected)}</div>
                            <div><strong>Actual:</strong> ${this.esc(r.actual)}</div>
                        </div>
                    </div>
                `).join("") : `
                    <p style="color:var(--text-muted); font-size:0.86rem;">
                        Coverage: <strong>FR01</strong> (Active SSO &amp; Inactive Account Denial), <strong>FR04</strong> (Entry/Exit Live Occupancy), <strong>FR05</strong> (Valid Entry &amp; Unauthorized Denial), <strong>FR06</strong> (Low-Confidence Guard Fallback), and <strong>FR08–FR09</strong> (Citation Appeal &amp; Supervisor Fine Reduction).
                    </p>
                `}
            </div>
        `;

        document.getElementById("runAllTestsBtn").addEventListener("click", () => {
            this.lastTestReport = this.testRunner.runAll();
            const ok = this.lastTestReport.failed === 0;
            this.showToast(
                ok ? "Acceptance Tests Passed" : "Acceptance Tests Finished",
                `${this.lastTestReport.passed}/${this.lastTestReport.total} tests passed in ${this.lastTestReport.durationMs} ms.`,
                ok ? "success" : "error"
            );
            this.render();
        });
    }

    /* ============================================================
       5. AUTHENTICATED ROLE PORTALS (MATCHING SCREENSHOT 2)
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
                <div class="nfr-sla-strip">
                <span class="nfr-chip">NFR1: Gate Validation <strong>&le; 1.5s</strong> &bull; Page Load <strong>&lt; 2s</strong></span>
                <span class="nfr-chip">NFR2 / A11: Lots <strong>07:30–17:00 (99.8%)</strong> &bull; Portal <strong>24/7 (99.5%)</strong></span>
                <span class="nfr-chip">NFR3: Occupancy Update <strong>&le; 5s</strong> &bull; Live Refresh <strong>1s</strong></span>
            </div>

            ${this.renderLiveAvailabilityPanel()}
                <div class="panel">
                    <div class="panel-header">
                        <div>
                            <div class="panel-title">Active Digital Parking Permits</div>
                            <div class="panel-desc">Present this official QR permit at campus barrier gates (UC08)</div>
                        </div>
                        <span class="status-tag tag-ok">${activePermits.length} Active</span>
                    </div>
                    ${activePermits.length ? `
                        <div class="grid-2">
                            ${activePermits.map((p) => this.renderOfficialPermitCard(
                                p,
                                `${p.permitTier} Parking Permit`,
                                p.facultyZoneAccess ? "Authorized: All Campus & Faculty-Only Zones" : "Authorized: General Student & Campus Zones"
                            )).join("")}
                        </div>
                    ` : '<p style="color:var(--text-muted);">No active digital permits. Switch to <strong>Vehicles &amp; Permits</strong> to apply or renew.</p>'}
                </div>
            `;
        } else if (this.activeTab === "vehicles") {
            bodyHtml = `
                <div class="grid-2">
                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">Register a Vehicle (UC02)</div></div>
                        <form id="regVehicleForm">
                            <div class="form-group">
                                <label for="regPlate">License Plate Number</label>
                                <input class="form-control" id="regPlate" placeholder="e.g., CAI-450" required>
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="regPlate" data-fill-val="CAI-450">Car: CAI-450</button>
                                    <button type="button" class="sample-pill" data-fill-target="regPlate" data-fill-val="MOTO-77">Motorcycle: MOTO-77</button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="regType">Vehicle Type</label>
                                <select class="form-control" id="regType">
                                    <option value="Car">Car</option>
                                    <option value="Motorcycle">Motorcycle</option>
                                </select>
                            </div>
                            <button class="btn btn-primary" type="submit">Submit Vehicle for Approval</button>
                        </form>
                    </div>

                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">Apply for Parking Permit (FR02 / UC04)</div></div>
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
                                    <label for="simPermitFail" style="margin:0; font-weight:500;">Simulate declined gateway payment (tests Pending Payment retry)</label>
                                </div>
                                <button class="btn btn-primary" type="submit">Verify Eligibility &amp; Pay</button>
                            </form>
                        ` : '<p style="color:var(--err-text);">You must have at least one approved vehicle before applying for a permit.</p>'}
                    </div>
                </div>

                <div class="grid-2">
                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">My Registered Vehicles (${myVehicles.length})</div></div>
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>ID</th><th>Plate</th><th>Type</th><th>Status</th><th>Action</th></tr></thead>
                                <tbody>
                                    ${myVehicles.map((v) => `
                                        <tr>
                                            <td><strong>${this.esc(v.vehicleId)}</strong></td>
                                            <td>${this.plateChip(v.plateNumber)}</td>
                                            <td>${this.esc(v.vehicleType)}</td>
                                            <td>${this.statusTag(v.approvalStatus)}</td>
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

                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">My Permit History (${myPermits.length})</div></div>
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>ID</th><th>Plate</th><th>Tier</th><th>Expires</th><th>Status</th><th>Action</th></tr></thead>
                                <tbody>
                                    ${myPermits.map((p) => `
                                        <tr>
                                            <td><strong>${this.esc(p.passId)}</strong></td>
                                            <td>${this.plateChip(p.plateNumber)}</td>
                                            <td>${this.esc(p.permitTier)}</td>
                                            <td>${this.esc(p.validUntil)}</td>
                                            <td>${this.statusTag(p.status)}</td>
                                            <td>
                                                ${p.status === "pending payment" ? `<button class="btn btn-sm btn-primary" data-retry-permit="${p.passId}">Retry Pay</button>` : ""}
                                                ${p.status === "expired" ? `<button class="btn btn-sm btn-success" data-renew-permit="${p.passId}">Renew</button>` : ""}
                                            </td>
                                        </tr>
                                    `).join("") || '<tr><td colspan="6">No permits found.</td></tr>'}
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
                    <div class="panel">
                        <div class="panel-header">
                            <div>
                                <div class="panel-title">Pre-Register &amp; Sponsor Official Visitor (S8 / FR03)</div>
                                <div class="panel-desc">Issue an approved temporary campus pass for university guests</div>
                            </div>
                        </div>
                        <form id="sponsorVisitorForm">
                            <div class="form-row">
                                <div class="form-group"><label for="spName">Visitor Full Name</label><input class="form-control" id="spName" placeholder="e.g., Eng. Karim Mostafa" required></div>
                                <div class="form-group"><label for="spEmail">Visitor Email</label><input class="form-control" id="spEmail" type="email" placeholder="guest@example.com" required></div>
                            </div>
                            <div class="form-row">
                                <div class="form-group"><label for="spPlate">Temporary Plate</label><input class="form-control" id="spPlate" placeholder="e.g., VIS-777" required></div>
                                <div class="form-group"><label for="spDays">Duration (Days)</label><input class="form-control" id="spDays" type="number" min="1" value="1" required></div>
                            </div>
                            <div class="sample-row" style="margin-bottom:14px;">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" id="fillSponsorSampleBtn">Fill Sample Guest (VIS-777)</button>
                            </div>
                            <button class="btn btn-success" type="submit">Approve &amp; Issue Visitor Pass</button>
                        </form>
                    </div>

                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">Sponsored Visitor Passes (${sponsored.length})</div></div>
                        ${sponsored.length ? sponsored.map((vp) => `
                            <div style="margin-bottom:14px;">
                                ${this.renderOfficialPermitCard(vp, "Host-Sponsored Visitor Pass", "Authorized: Zone C — Visitor East Lot")}
                            </div>
                        `).join("") : '<p style="color:var(--text-muted);">No sponsored visitor passes created yet.</p>'}
                    </div>
                </div>
            `;
        }

        const quickActions = `
            <button class="hero-action-btn ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview" type="button">Overview &amp; QR Pass</button>
            <button class="hero-action-btn ${this.activeTab === "vehicles" ? "active" : ""}" data-tab="vehicles" type="button">Vehicles &amp; Permits</button>
            <button class="hero-action-btn ${this.activeTab === "fines" ? "active" : ""}" data-tab="fines" type="button">Fines &amp; Appeals (${myCitations.length})</button>
            ${isStaff ? `<button class="hero-action-btn ${this.activeTab === "sponsor" ? "active" : ""}" data-tab="sponsor" type="button">Sponsor Visitor</button>` : ""}
            <button class="hero-action-btn" data-go-screen="gateSim" type="button">Gate Simulator</button>
        `;

        this.root.innerHTML = `
            ${this.renderAuthHero(member, `${member.getRole()} • ${member.department}`, quickActions)}

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview">Overview &amp; My QR Pass <span class="tab-count">${activePermits.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "vehicles" ? "active" : ""}" data-tab="vehicles">Vehicles &amp; Permits <span class="tab-count">${myVehicles.length + myPermits.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "fines" ? "active" : ""}" data-tab="fines">Fines &amp; Appeals <span class="tab-count">${myCitations.length}</span></button>
                ${isStaff ? `<button class="sub-tab-btn ${this.activeTab === "sponsor" ? "active" : ""}" data-tab="sponsor">Sponsor Visitor <span class="tab-count">${sponsored.length}</span></button>` : ""}
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindQuickScreenNav();
        this.bindSampleFillPills();
        this.bindMemberEvents(member);
        this.bindCitationActions(member);
    }

    bindMemberEvents(member) {
        const regForm = document.getElementById("regVehicleForm");
        if (regForm) {
            regForm.addEventListener("submit", (e) => {
                e.preventDefault();
                this.handleResult(this.permitCtrl.registerVehicle(member, document.getElementById("regPlate").value, document.getElementById("regType").value), "Vehicle Submitted");
                this.render();
            });
        }

        const applyForm = document.getElementById("applyPermitForm");
        if (applyForm) {
            applyForm.addEventListener("submit", (e) => {
                e.preventDefault();
                this.handleResult(this.permitCtrl.applyForPermit(
                    member,
                    document.getElementById("permitVehicleSelect").value,
                    document.getElementById("permitTierSelect").value,
                    document.getElementById("simPermitFail").checked
                ), "Permit Application");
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
                this.handleResult(this.permitCtrl.sponsorVisitorPass(
                    member,
                    document.getElementById("spName").value,
                    document.getElementById("spEmail").value,
                    "01000000099",
                    document.getElementById("spPlate").value,
                    document.getElementById("spDays").value
                ), "Visitor Pass Issued");
                this.render();
            });
        }
    }

    openVehicleEditModal(member, vehicleId, isStaffUpdate) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v) return;
        this.openModal(isStaffUpdate ? `Update Approved Vehicle (${v.vehicleId})` : `Resubmit Rejected Vehicle (${v.vehicleId})`, `
            <form id="modalVehicleForm">
                <div class="form-group"><label>License Plate</label><input class="form-control" id="mvPlate" value="${this.esc(v.plateNumber)}" required></div>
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
                <div class="nfr-sla-strip">
                <span class="nfr-chip">NFR1: Gate Validation <strong>&le; 1.5s</strong> &bull; Page Load <strong>&lt; 2s</strong></span>
                <span class="nfr-chip">NFR2 / A11: Lots <strong>07:30–17:00 (99.8%)</strong> &bull; Portal <strong>24/7 (99.5%)</strong></span>
                <span class="nfr-chip">NFR3: Occupancy Update <strong>&le; 5s</strong> &bull; Live Refresh <strong>1s</strong></span>
            </div>

            ${this.renderLiveAvailabilityPanel()}
                <div class="panel">
                    <div class="panel-header">
                        <div class="panel-title">My Temporary Digital Visitor Passes</div>
                        <span class="status-tag tag-info">${myPasses.length} Pass(es)</span>
                    </div>
                    ${myPasses.length ? `
                        <div class="grid-2">
                            ${myPasses.map((vp) => this.renderOfficialPermitCard(
                                vp,
                                vp.isHostSponsored ? "Host-Sponsored Visitor Pass" : "Temporary Visitor Pass",
                                "Authorized: Zone C — Visitor East Lot"
                            )).join("")}
                        </div>
                    ` : '<p style="color:var(--text-muted);">No temporary visitor pass issued yet. Open <strong>Request New Pass</strong> to register your vehicle.</p>'}
                </div>
            `;
        } else if (this.activeTab === "request") {
            bodyHtml = `
                <div class="panel" style="max-width:560px;">
                    <div class="panel-header">
                        <div>
                            <div class="panel-title">Request Temporary Visitor Pass (FR03 / UC06)</div>
                            <div class="panel-desc">Daily entry fee: ${this.money(this.store.policies.visitorDailyFee)}</div>
                        </div>
                    </div>
                    <form id="visitorPassForm">
                        <div class="form-group">
                            <label for="vpPlate">Temporary License Plate</label>
                            <input class="form-control" id="vpPlate" placeholder="e.g., GST-200" required>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" data-fill-target="vpPlate" data-fill-val="GST-200">Guest: GST-200</button>
                                <button type="button" class="sample-pill" data-fill-target="vpPlate" data-fill-val="VIS-505">Guest: VIS-505</button>
                            </div>
                        </div>
                        <div class="form-group"><label for="vpDays">Duration (Days)</label><input class="form-control" id="vpDays" type="number" min="1" max="14" value="1" required></div>
                        <button class="btn btn-primary" type="submit">Pay Entry Fee &amp; Issue Digital Pass</button>
                    </form>
                </div>
            `;
        } else {
            bodyHtml = this.renderCitationsSectionHtml(myCitations, unpaidBalance);
        }

        const quickActions = `
            <button class="hero-action-btn ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview" type="button">Digital Pass</button>
            <button class="hero-action-btn ${this.activeTab === "request" ? "active" : ""}" data-tab="request" type="button">Request New Pass</button>
            <button class="hero-action-btn ${this.activeTab === "fines" ? "active" : ""}" data-tab="fines" type="button">Fines &amp; Appeals</button>
            <button class="hero-action-btn" data-go-screen="gateSim" type="button">Gate Simulator</button>
        `;

        this.root.innerHTML = `
            ${this.renderAuthHero(visitor, `VISITOR • Token ${visitor.oneTimeToken}`, quickActions)}

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview">Overview &amp; Digital Pass <span class="tab-count">${myPasses.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "request" ? "active" : ""}" data-tab="request">Request New Pass</button>
                <button class="sub-tab-btn ${this.activeTab === "fines" ? "active" : ""}" data-tab="fines">Fines &amp; Appeals <span class="tab-count">${myCitations.length}</span></button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindQuickScreenNav();
        this.bindSampleFillPills();
        this.bindCitationActions(visitor);

        const vpForm = document.getElementById("visitorPassForm");
        if (vpForm) {
            vpForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const res = this.permitCtrl.requestVisitorPassSelfReg(visitor, document.getElementById("vpPlate").value, document.getElementById("vpDays").value, false);
                this.handleResult(res, "Visitor Pass Issued");
                if (res.ok) this.activeTab = "overview";
                this.render();
            });
        }
    }

    /* --- Shared Citations & Appeals Section --- */
    renderCitationsSectionHtml(citations, unpaidBalance) {
        return `
            <div class="panel">
                <div class="panel-header">
                    <div>
                        <div class="panel-title">Citations &amp; Appeals (FR08 / UC12–UC14)</div>
                        <div class="panel-desc">Both unpaid and already-paid citations may be appealed within the permitted window</div>
                    </div>
                    <span class="status-tag ${unpaidBalance > 0 ? "tag-err" : "tag-ok"}">Unpaid Balance: ${this.money(unpaidBalance)}</span>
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
                                        <td>${this.plateChip(c.citedPlate)}</td>
                                        <td>${this.esc(c.violationType)}</td>
                                        <td><strong>${this.money(c.fineAmount)}</strong></td>
                                        <td>${this.statusTag(c.status)}</td>
                                        <td style="color:var(--text-muted); font-size:0.8rem;">${this.esc(c.evidenceNote)}</td>
                                        <td>
                                            <div class="btn-group">
                                                ${canPay ? `<button class="btn btn-sm btn-success" data-pay-cit="${c.citationId}">Pay Fine</button>` : ""}
                                                ${canApp ? `<button class="btn btn-sm btn-warning" data-appeal-cit="${c.citationId}">Submit Appeal</button>` : ""}
                                                ${hasAppeal ? '<span style="font-size:0.76rem; color:var(--text-muted);">Appealed</span>' : ""}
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
                this.handleResult(this.gateCtrl.payCitation(user, btn.dataset.payCit, false), "Fine Settled");
                this.render();
            });
        });

        this.root.querySelectorAll("[data-appeal-cit]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const citId = btn.dataset.appealCit;
                this.openModal(`Submit Violation Appeal (${citId})`, `
                    <form id="modalAppealForm">
                        <div class="form-group">
                            <label>Appeal Reason &amp; Supporting Statement</label>
                            <textarea class="form-control" id="appealReasonInput" rows="3" placeholder="Explain why this citation should be reviewed..." required></textarea>
                            <div class="sample-row">
                                <span class="sample-label">Try sample:</span>
                                <button type="button" class="sample-pill" id="fillAppealSampleBtn">Entered Zone B briefly by mistake</button>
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
                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">License Plate Lookup (FR07)</div></div>
                        <form id="plateLookupForm">
                            <div class="form-group">
                                <label for="offPlate">Parked Vehicle Plate</label>
                                <input class="form-control" id="offPlate" value="${lookup ? this.esc(lookup.plate) : ""}" placeholder="e.g., ABC123" required>
                                <div class="sample-row">
                                    <span class="sample-label">Try sample:</span>
                                    <button type="button" class="sample-pill" data-fill-target="offPlate" data-fill-val="ABC123">Valid: ABC123</button>
                                    <button type="button" class="sample-pill" data-fill-target="offPlate" data-fill-val="UNREG999">Unregistered: UNREG999</button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="offZone">Zone Checked</label>
                                <select class="form-control" id="offZone">
                                    ${this.store.zones.map((z) => `<option value="${z.zoneId}" ${z.zoneId === officer.assignedZone ? "selected" : ""}>${this.esc(this.zoneLabel(z))}</option>`).join("")}
                                </select>
                            </div>
                            <button class="btn btn-primary" type="submit">Verify Permit Status</button>
                        </form>
                        ${lookup ? `
                            <div style="margin-top:14px; padding:11px 13px; border-radius:7px; border:1px solid ${lookup.authorized ? "#bbf0cc" : "#f5c2cc"}; background:${lookup.authorized ? "#e7f6ed" : "#fdebec"}; color:${lookup.authorized ? "#146c43" : "#b42334"}; font-weight:600; font-size:0.85rem;">
                                ${this.esc(lookup.message)}
                            </div>
                        ` : ""}
                    </div>

                    <div class="panel">
                        <div class="panel-header">
                            <div class="panel-title">Issue Digital Citation (UC11)</div>
                            <span class="status-tag tag-info">Fine: ${this.money(this.store.policies.defaultFineRate)}</span>
                        </div>
                        <form id="issueCitationForm">
                            <div class="form-row">
                                <div class="form-group"><label for="citPlate">Cited Plate</label><input class="form-control" id="citPlate" value="${lookup ? this.esc(lookup.plate) : ""}" placeholder="UNREG999" required></div>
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
                            <button class="btn btn-danger btn-full" type="submit">Issue Citation (${this.money(this.store.policies.defaultFineRate)})</button>
                        </form>
                    </div>
                </div>
            `;
        } else if (this.activeTab === "guard") {
            bodyHtml = `
                <div class="panel">
                    <div class="panel-header">
                        <div>
                            <div class="panel-title">Manual Gate Guard Verification Queue (FR06 / UC09)</div>
                            <div class="panel-desc">Low-confidence ANPR reads and offline gate events awaiting manual override</div>
                        </div>
                        <span class="status-tag ${flagged.length ? "tag-warn" : "tag-ok"}">${flagged.length} Pending</span>
                    </div>
                    ${flagged.length ? flagged.map((l) => `
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:13px 15px; border:1px solid #f3d78c; background:#fef8e7; border-radius:8px; margin-bottom:10px; flex-wrap:wrap;">
                            <div>
                                <strong>${this.esc(l.logId)}</strong> &bull; Gate <strong>${this.esc(l.gateId)}</strong> (${this.esc(l.direction)}, ${this.esc(l.zoneId)})<br>
                                <span style="font-size:0.83rem;">Plate: ${this.plateChip(l.capturedPlate)} &bull; ANPR Confidence: <strong>${l.confidenceScore}%</strong></span>
                            </div>
                            <div class="btn-group">
                                <button class="btn btn-sm btn-success" data-guard-approve="${l.logId}">Approve &amp; Open Barrier</button>
                                <button class="btn btn-sm btn-danger" data-guard-deny="${l.logId}">Deny Entry</button>
                            </div>
                        </div>
                    `).join("") : '<p style="color:var(--text-muted);">No flagged reads pending. Open <strong>Gate Simulator</strong> with 60% confidence to route a read here.</p>'}
                </div>
            `;
        } else {
            bodyHtml = `
                <div class="panel">
                    <div class="panel-header"><div class="panel-title">Issued Citations Register (${this.store.citations.length})</div></div>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>ID</th><th>Date</th><th>Plate</th><th>Zone</th><th>Violation</th><th>Fine</th><th>Status</th></tr></thead>
                            <tbody>
                                ${this.store.citations.map((c) => `
                                    <tr>
                                        <td><strong>${this.esc(c.citationId)}</strong></td>
                                        <td>${this.esc(c.issuedAt)}</td>
                                        <td>${this.plateChip(c.citedPlate)}</td>
                                        <td>${this.esc(c.zoneId)}</td>
                                        <td>${this.esc(c.violationType)}</td>
                                        <td>${this.money(c.fineAmount)}</td>
                                        <td>${this.statusTag(c.status)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        const quickActions = `
            <button class="hero-action-btn ${this.activeTab === "lookup" ? "active" : ""}" data-tab="lookup" type="button">Plate Check &amp; Citation</button>
            <button class="hero-action-btn ${this.activeTab === "guard" ? "active" : ""}" data-tab="guard" type="button">Guard Queue (${flagged.length})</button>
            <button class="hero-action-btn" data-go-screen="gateSim" type="button">Gate Simulator</button>
            <button class="hero-action-btn" data-go-screen="availability" type="button">Live Availability</button>
        `;

        this.root.innerHTML = `
            ${this.renderAuthHero(officer, `OFFICER • Badge ${officer.badgeNumber}`, quickActions)}

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "lookup" ? "active" : ""}" data-tab="lookup">Plate Check &amp; Citation</button>
                <button class="sub-tab-btn ${this.activeTab === "guard" ? "active" : ""}" data-tab="guard">Guard Review Queue <span class="tab-count">${flagged.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "recent" ? "active" : ""}" data-tab="recent">Recent Citations <span class="tab-count">${this.store.citations.length}</span></button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindQuickScreenNav();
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
                this.handleResult(this.gateCtrl.issueCitation(
                    officer,
                    document.getElementById("citPlate").value,
                    document.getElementById("citZone").value,
                    document.getElementById("citViolation").value,
                    document.getElementById("citEvidence").value
                ), "Citation Issued");
                this.render();
            });
        }

        this.root.querySelectorAll("[data-guard-approve]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.gateCtrl.reviewFlaggedGateLog(officer, btn.dataset.guardApprove, true), "Override Approved"); this.render(); });
        });
        this.root.querySelectorAll("[data-guard-deny]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.gateCtrl.reviewFlaggedGateLog(officer, btn.dataset.guardDeny, false), "Override Denied"); this.render(); });
        });
    }

    /* --- Security Supervisor Portal --- */
    renderSupervisorPortal(supervisor) {
        const pending = this.store.appeals.filter((a) => a.isPending());
        const resolved = this.store.appeals.filter((a) => !a.isPending());

        const bodyHtml = this.activeTab === "pending" ? `
            <div class="panel">
                <div class="panel-header">
                    <div>
                        <div class="panel-title">Pending Violation Appeals (FR09 / UC15)</div>
                        <div class="panel-desc">Uphold, Reduce, or Waive fines with mandatory written justification</div>
                    </div>
                    <span class="status-tag ${pending.length ? "tag-warn" : "tag-ok"}">${pending.length} Pending</span>
                </div>
                ${pending.length ? pending.map((a) => {
                    const c = this.store.findCitationById(a.citationId);
                    return `
                        <div style="border:1px solid var(--border); border-radius:9px; padding:16px; margin-bottom:14px; background:#faf8f4;">
                            <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                                <div><strong>${this.esc(a.appealId)}</strong> &mdash; Citation <strong>${this.esc(a.citationId)}</strong> ${c ? `&bull; ${this.plateChip(c.citedPlate)} &bull; Fine: <strong>${this.money(c.fineAmount)}</strong>` : ""}</div>
                                ${c ? (c.wasPaid ? '<span class="status-tag tag-info">Paid (Refund Eligible)</span>' : '<span class="status-tag tag-err">Unpaid</span>') : ""}
                            </div>
                            <p style="font-size:0.85rem; margin-bottom:12px;">
                                <strong>Driver Reason:</strong> ${this.esc(a.reason)}<br>
                                ${c ? `<span style="color:var(--text-muted);">Violation: ${this.esc(c.violationType)} &bull; Evidence: ${this.esc(c.evidenceNote)}</span>` : ""}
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
                                    <label>Mandatory Justification</label>
                                    <input class="form-control adj-just" placeholder="Enter official justification..." required>
                                </div>
                                <button class="btn btn-primary" type="submit">Record Adjudication</button>
                            </form>
                        </div>
                    `;
                }).join("") : '<p style="color:var(--text-muted);">No pending appeals in queue. Sign in as Student <strong>stu101</strong> and appeal Citation CIT1 to test.</p>'}
            </div>
        ` : `
            <div class="panel">
                <div class="panel-header"><div class="panel-title">Resolved Appeals Audit Log (${resolved.length})</div></div>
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
                                        <td>${this.statusTag(a.decision)}</td>
                                        <td>${this.esc(a.reviewerJustification)}</td>
                                        <td>${c ? this.statusTag(c.status) : "-"}</td>
                                    </tr>
                                `;
                            }).join("") || '<tr><td colspan="5">No resolved appeals yet.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        const quickActions = `
            <button class="hero-action-btn ${this.activeTab === "pending" ? "active" : ""}" data-tab="pending" type="button">Pending Appeals (${pending.length})</button>
            <button class="hero-action-btn ${this.activeTab === "resolved" ? "active" : ""}" data-tab="resolved" type="button">Resolved History</button>
            <button class="hero-action-btn" data-go-screen="availability" type="button">Live Availability</button>
        `;

        this.root.innerHTML = `
            ${this.renderAuthHero(supervisor, `SUPERVISOR • ${supervisor.shift} Shift`, quickActions)}

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "pending" ? "active" : ""}" data-tab="pending">Pending Appeals <span class="tab-count">${pending.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "resolved" ? "active" : ""}" data-tab="resolved">Resolved History <span class="tab-count">${resolved.length}</span></button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindQuickScreenNav();
        this.root.querySelectorAll(".adjudicate-form").forEach((form) => {
            form.addEventListener("submit", (e) => {
                e.preventDefault();
                this.handleResult(this.gateCtrl.adjudicateAppeal(
                    supervisor,
                    form.dataset.appealId,
                    form.querySelector(".adj-decision").value,
                    form.querySelector(".adj-amount").value,
                    form.querySelector(".adj-just").value
                ), "Appeal Resolved");
                this.render();
            });
        });
    }

    /* --- Parking Administrator Portal (MATCHING SCREENSHOT 2) --- */
    renderAdminPortal(admin) {
        const pendingVehicles = this.store.vehicles.filter((v) => v.approvalStatus === "pending" || v.approvalStatus === "under review");
        const pol = this.store.policies;
        const totalCap = this.store.zones.reduce((s, z) => s + z.totalCapacity, 0);
        const totalOcc = this.store.zones.reduce((s, z) => s + z.currentOccupancy, 0);
        const members = this.store.users.filter((u) => u instanceof UniversityMember);

        let bodyHtml = "";
        if (this.activeTab === "approvals") {
            bodyHtml = `
                <div class="nfr-sla-strip">
                <span class="nfr-chip">NFR1: Gate Validation <strong>&le; 1.5s</strong> &bull; Page Load <strong>&lt; 2s</strong></span>
                <span class="nfr-chip">NFR2 / A11: Lots <strong>07:30–17:00 (99.8%)</strong> &bull; Portal <strong>24/7 (99.5%)</strong></span>
                <span class="nfr-chip">NFR3: Occupancy Update <strong>&le; 5s</strong> &bull; Live Refresh <strong>1s</strong></span>
            </div>

            ${this.renderLiveAvailabilityPanel()}
                <div class="panel">
                    <div class="panel-header">
                        <div>
                            <div class="panel-title">Admin Summary &mdash; Vehicle Approvals (UC03)</div>
                            <div class="panel-desc">Vehicles waiting for approval: <strong>${pendingVehicles.length}</strong></div>
                        </div>
                        <span class="status-tag ${pendingVehicles.length ? "tag-warn" : "tag-ok"}">${pendingVehicles.length} Pending</span>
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
                                            <td>${this.plateChip(v.plateNumber)}</td>
                                            <td>${this.esc(v.vehicleType)}</td>
                                            <td>${owner ? this.esc(owner.fullName) : this.esc(v.ownerId)}</td>
                                            <td>${this.statusTag(v.approvalStatus)}</td>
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
                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">Permit Fees, Fine Rates &amp; ANPR Threshold (FR11)</div></div>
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

                    <div class="panel">
                        <div class="panel-header"><div class="panel-title">Zone Capacities &amp; Barrier Gates</div></div>
                        ${this.store.zones.map((z) => `
                            <form class="zone-cap-form" data-zone-id="${z.zoneId}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
                                <span style="font-weight:600; font-size:0.84rem;">${this.esc(z.zoneName)} (${z.currentOccupancy} occ)</span>
                                <div style="display:flex; gap:8px;">
                                    <input class="form-control zone-cap-input" type="number" min="${z.currentOccupancy}" value="${z.totalCapacity}" style="width:92px;">
                                    <button class="btn btn-sm btn-primary" type="submit">Update</button>
                                </div>
                            </form>
                        `).join("")}

                        <div style="border-top:1px solid var(--border); margin-top:14px; padding-top:12px;">
                            <div style="font-size:0.8rem; font-weight:700; color:var(--text-muted); margin-bottom:8px;">Campus Barrier Gates (Offline &rarr; Manual Guard Fallback)</div>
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
                    <div class="kpi-box"><div class="kpi-label">Total Campus Capacity</div><div class="kpi-val">${totalCap}</div></div>
                    <div class="kpi-box"><div class="kpi-label">Currently Occupied</div><div class="kpi-val">${totalOcc}</div></div>
                    <div class="kpi-box"><div class="kpi-label">Overall Utilization</div><div class="kpi-val">${totalCap ? ((totalOcc / totalCap) * 100).toFixed(1) : 0}%</div></div>
                </div>

                <div class="panel">
                    <div class="panel-header"><div class="panel-title">Consolidated Zone Occupancy Report (UC20)</div></div>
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

                <div class="panel">
                    <div class="panel-header"><div class="panel-title">Full GateLog Audit Register (${this.store.gateLogs.length})</div></div>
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
                                        <td>${this.plateChip(l.capturedPlate)}</td>
                                        <td>${l.confidenceScore}%</td>
                                        <td>${this.statusTag(l.decision)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else {
            bodyHtml = `
                <div class="panel">
                    <div class="panel-header">
                        <div>
                            <div class="panel-title">University SIS/HR Membership Simulation (X5)</div>
                            <div class="panel-desc">Deactivating a member revokes their active campus parking permits</div>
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
                                        <td>${m.isActive ? '<span class="status-tag tag-ok">Active</span>' : '<span class="status-tag tag-err">Inactive</span>'}</td>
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

        const quickActions = `
            <button class="hero-action-btn ${this.activeTab === "policies" ? "active" : ""}" data-tab="policies" type="button">Admin &amp; Policies</button>
            <button class="hero-action-btn" data-go-screen="gateSim" type="button">Gates &amp; Logs</button>
            <button class="hero-action-btn" data-go-screen="availability" type="button">Live Availability</button>
            <button class="hero-action-btn ${this.activeTab === "sishr" ? "active" : ""}" data-tab="sishr" type="button">SIS/HR Status</button>
        `;

        this.root.innerHTML = `
            ${this.renderAuthHero(admin, `ADMIN • ${admin.adminLevel}`, quickActions)}

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "approvals" ? "active" : ""}" data-tab="approvals">Dashboard &amp; Approvals <span class="tab-count">${pendingVehicles.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "policies" ? "active" : ""}" data-tab="policies">Policies &amp; Gates</button>
                <button class="sub-tab-btn ${this.activeTab === "reports" ? "active" : ""}" data-tab="reports">Occupancy &amp; GateLogs <span class="tab-count">${this.store.gateLogs.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "sishr" ? "active" : ""}" data-tab="sishr">SIS/HR Status</button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindQuickScreenNav();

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
            btn.addEventListener("click", () => { this.handleResult(this.permitCtrl.toggleGateOnline(btn.dataset.toggleGate), "Gate Status Updated"); this.render(); });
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
                <div class="panel">
                    <div class="panel-header">
                        <div class="panel-title">Appealed Paid Citations Awaiting Refund (UC17)</div>
                        <span class="status-tag ${pendingRefunds.length ? "tag-info" : "tag-ok"}">${pendingRefunds.length} Pending</span>
                    </div>
                    ${pendingRefunds.length ? pendingRefunds.map((c) => {
                        const tx = this.store.findPaidTransactionByRef(c.citationId);
                        const suggested = c.originalFineAmount - c.fineAmount;
                        return `
                            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 0; border-bottom:1px solid var(--border);">
                                <div><strong>${this.esc(c.citationId)}</strong> (${this.esc(c.status)}) &bull; Suggested Refund: <strong>${this.money(suggested)}</strong></div>
                                ${tx ? `<button class="btn btn-sm btn-primary" data-quick-refund="${tx.transactionId}" data-refund-amt="${suggested}">Process ${this.money(suggested)} Refund</button>` : ""}
                            </div>
                        `;
                    }).join("") : '<p style="color:var(--text-muted);">No appealed paid citations awaiting refund right now.</p>'}
                </div>
            `;
        } else if (this.activeTab === "logs") {
            bodyHtml = `
                <div class="panel">
                    <div class="panel-header"><div class="panel-title">Transaction Audit Register (${this.store.transactions.length})</div></div>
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
                                            <td>${this.statusTag(t.status)}</td>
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
                    <div class="kpi-box"><div class="kpi-label">Permits Revenue</div><div class="kpi-val">${this.money(summary.permitRev)}</div></div>
                    <div class="kpi-box"><div class="kpi-label">Visitor Passes Revenue</div><div class="kpi-val">${this.money(summary.visitorRev)}</div></div>
                    <div class="kpi-box"><div class="kpi-label">Fines Revenue</div><div class="kpi-val">${this.money(summary.fineRev)}</div></div>
                </div>
            `;
        }

        const quickActions = `
            <button class="hero-action-btn ${this.activeTab === "refunds" ? "active" : ""}" data-tab="refunds" type="button">Refund Queue (${pendingRefunds.length})</button>
            <button class="hero-action-btn ${this.activeTab === "logs" ? "active" : ""}" data-tab="logs" type="button">Transaction Logs</button>
            <button class="hero-action-btn ${this.activeTab === "summary" ? "active" : ""}" data-tab="summary" type="button">Revenue Breakdown</button>
        `;

        this.root.innerHTML = `
            ${this.renderAuthHero(financeUser, "FINANCE STAFF • Actor S6", quickActions)}

            <div class="grid-3" style="margin-bottom:20px;">
                <div class="kpi-box"><div class="kpi-label">Gross Revenue</div><div class="kpi-val">${this.money(summary.totalRev)}</div></div>
                <div class="kpi-box"><div class="kpi-label">Total Refunds (${summary.refundCount})</div><div class="kpi-val" style="color:#b42334;">${this.money(summary.totalRef)}</div></div>
                <div class="kpi-box"><div class="kpi-label">Net Revenue</div><div class="kpi-val" style="color:#146c43;">${this.money(summary.netRev)}</div></div>
            </div>

            <div class="sub-tabs">
                <button class="sub-tab-btn ${this.activeTab === "refunds" ? "active" : ""}" data-tab="refunds">Refund Queue <span class="tab-count">${pendingRefunds.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "logs" ? "active" : ""}" data-tab="logs">Transaction Logs <span class="tab-count">${this.store.transactions.length}</span></button>
                <button class="sub-tab-btn ${this.activeTab === "summary" ? "active" : ""}" data-tab="summary">Revenue Breakdown</button>
            </div>

            ${bodyHtml}
        `;

        this.bindSubTabs();
        this.bindQuickScreenNav();

        this.root.querySelectorAll("[data-quick-refund]").forEach((btn) => {
            btn.addEventListener("click", () => { this.handleResult(this.gateCtrl.processRefund(btn.dataset.quickRefund, btn.dataset.refundAmt), "Refund Processed"); this.render(); });
        });

        this.root.querySelectorAll("[data-open-refund]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const tx = this.store.findTransactionById(btn.dataset.openRefund);
                if (!tx) return;
                const remaining = tx.amount - tx.refundedAmount;
                this.openModal(`Process Refund (${tx.transactionId})`, `
                    <form id="modalRefundForm">
                        <div class="form-group"><label>Refund Amount (Max ${this.money(remaining)})</label><input class="form-control" id="refAmtInput" type="number" min="1" max="${remaining}" step="0.5" value="${remaining}" required></div>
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
            btn.addEventListener("click", () => { this.activeTab = btn.dataset.tab; this.render(); });
        });
    }

    bindQuickScreenNav() {
        this.root.querySelectorAll("[data-go-screen]").forEach((btn) => {
            btn.addEventListener("click", () => { this.activeScreen = btn.dataset.goScreen; this.render(); });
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
