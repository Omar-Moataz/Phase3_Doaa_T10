/**
 * @file app.js
 * @description Composition Root wiring all services, storage, controllers, views, and AcceptanceTestSuite via Dependency Injection.
 * @layer Bootstrap
 * @solid DIP (concrete dependencies instantiated once here and injected everywhere), SRP (navigation & app chrome only)
 * @trace UC01–UC20, FR01–FR12, NFR1–NFR6, MVC Coordination
 *
 * Key public methods:
 * - setAuthenticatedUser(user, msg) : Transitions session to authenticated role's default view.
 * - navigate(viewId)                : Switches active view cleanly and clears status banner.
 * - resetAll()                      : Restores default Phase 3 seed data and returns to Sign-In.
 * - render()                        : Re-renders header chrome, polymorphic role nav bar, and active screen.
 */
(function (SCPMS) {
    "use strict";

    class App {
        #store;
        #storage;
        #ui;
        #authView;
        #dashboardView;
        #gateView;
        #nfrView;
        #testView;
        #authCtrl;
        #testSuite;
        #currentUser = null;
        #activeView = "signin";
        #lastRenderMs = 0;

        constructor() {
            // 1. Storage & Concrete Services (DIP)
            const store = new SCPMS.LocalStorageStore("scpms_web_state_v4");
            store.loadAll();
            this.#store = store;
            this.#storage = store;

            const paymentMethod = new SCPMS.CardPaymentService();
            const normalizer = new SCPMS.PlateNormalizer();
            const notifier = new SCPMS.NotificationService(store);
            const exporter = new SCPMS.ReportExporter();

            // 2. Domain Controllers
            const authCtrl = new SCPMS.AuthController(store, store, notifier);
            const vehicleCtrl = new SCPMS.VehicleController(store, store, normalizer, notifier);
            const permitCtrl = new SCPMS.PermitController(store, store, paymentMethod, normalizer, notifier);
            const gateCtrl = new SCPMS.GateController(store, store, normalizer);
            const citationCtrl = new SCPMS.CitationAppealController(store, store, paymentMethod, normalizer, notifier);
            const adminFinanceCtrl = new SCPMS.AdminFinanceController(store, store, paymentMethod, exporter);
            const nfrCtrl = new SCPMS.NfrComplianceController(store, store, gateCtrl);
            this.#authCtrl = authCtrl;

            // 3. Automated Test Suite
            const testSuite = new SCPMS.AcceptanceTestSuite(store);
            this.#testSuite = testSuite;

            // 4. Views
            this.#ui = new SCPMS.UIHelpers(store, normalizer);
            this.#authView = new SCPMS.AuthView(authCtrl, this.#ui, this);
            this.#dashboardView = new SCPMS.RoleDashboardView({
                store,
                storage: store,
                exporter,
                ui: this.#ui,
                app: this,
                authCtrl,
                vehicleCtrl,
                permitCtrl,
                gateCtrl,
                citationCtrl,
                adminFinanceCtrl
            });
            this.#gateView = new SCPMS.GateConsoleView(store, gateCtrl, this.#ui, this);
            this.#nfrView = new SCPMS.NfrSecurityView(store, nfrCtrl, gateCtrl, this.#ui, this);
            this.#testView = new SCPMS.TestRunnerView(testSuite, this.#ui, this);

            // 5. DOM Chrome References
            this.root = document.getElementById("appRoot");
            this.headerRight = document.getElementById("headerRight");
            this.topNavBar = document.getElementById("topNavBar");
            this.topNavLinks = document.getElementById("topNavLinks");

            this.#bindGlobalChrome();
        }

        #bindGlobalChrome() {
            document.getElementById("brandHomeBtn").addEventListener("click", () => {
                this.#activeView = this.#currentUser ? this.#currentUser.getDefaultView() : "signin";
                this.render();
            });
            document.getElementById("statusBannerClose").addEventListener("click", () => this.#ui.clearBanner());
            document.getElementById("modalCloseBtn").addEventListener("click", () => this.#ui.closeModal());
            this.#ui.modalBackdrop.addEventListener("click", (e) => {
                if (e.target === this.#ui.modalBackdrop) this.#ui.closeModal();
            });
        }

        setAuthenticatedUser(user, welcomeMessage) {
            this.#currentUser = user;
            this.#activeView = user.getDefaultView();
            this.#ui.showBanner(welcomeMessage, "success");
            this.render();
        }

        navigate(viewId) {
            this.#activeView = viewId;
            this.#ui.clearBanner();
            this.render();
        }

        resetAll() {
            this.#storage.resetToSeed();
            this.#currentUser = null;
            this.#activeView = "signin";
            this.#gateView.clearLastResult();
            this.#nfrView.clearBenchmark();
            this.#dashboardView.clearTransient();
            this.#ui.showBanner("Demo data restored to default Phase 3 evaluation state.", "success");
            this.render();
        }

        #renderChrome() {
            if (!this.#currentUser) {
                this.headerRight.innerHTML = `
                    <button class="header-link-btn ${this.#activeView === "gateConsole" ? "active" : ""}" id="hdrGateBtn" type="button">Gate Console</button>
                    <button class="header-link-btn ${this.#activeView === "nfr" ? "active" : ""}" id="hdrNfrBtn" type="button">NFR &amp; Security</button>
                    <button class="header-link-btn ${this.#activeView === "tests" ? "active" : ""}" id="hdrTestsBtn" type="button">System Tests</button>
                    <button class="header-link-btn" id="hdrResetBtn" type="button">Reset Demo</button>
                `;
                document.getElementById("hdrGateBtn").addEventListener("click", () => this.navigate("gateConsole"));
                document.getElementById("hdrNfrBtn").addEventListener("click", () => this.navigate("nfr"));
                document.getElementById("hdrTestsBtn").addEventListener("click", () => this.navigate("tests"));
                document.getElementById("hdrResetBtn").addEventListener("click", () => this.resetAll());
                this.topNavBar.classList.add("hidden");
                return;
            }

            this.headerRight.innerHTML = `
                <span class="header-user-text">${this.#ui.esc(this.#currentUser.fullName)} (<span class="mono">${this.#ui.esc(this.#currentUser.getDisplayId())}</span>)</span>
                <span class="header-sep" aria-hidden="true">|</span>
                <button class="header-link-btn" id="hdrResetBtn" type="button">Reset Demo</button>
                <span class="header-sep" aria-hidden="true">|</span>
                <button class="header-link-btn" id="hdrSignOutBtn" type="button">Sign out</button>
            `;
            document.getElementById("hdrResetBtn").addEventListener("click", () => this.resetAll());
            document.getElementById("hdrSignOutBtn").addEventListener("click", () => {
                const res = this.#authCtrl.logout();
                this.#currentUser = null;
                this.#activeView = "signin";
                this.#ui.showBanner(res.message, "info");
                this.render();
            });

            // Polymorphic RBAC navigation — each User subclass defines its own permitted tabs
            const counts = {
                flaggedCount: this.#store.gateLogs.filter((l) => l.isFlagged()).length,
                pendingVehCount: this.#store.vehicles.filter((v) => v.approvalStatus === "pending" || v.approvalStatus === "under review").length,
                pendingAppealCount: this.#store.appeals.filter((a) => a.isPending()).length
            };
            const navItems = this.#currentUser.getDashboardTabs(counts);
            this.topNavLinks.innerHTML = navItems.map((item) => `
                <button class="subnav-btn ${this.#activeView === item.id ? "active" : ""}" type="button" data-nav-view="${item.id}">
                    ${this.#ui.esc(item.label)}
                    ${item.badge ? `<span class="nav-count">${item.badge}</span>` : ""}
                </button>
            `).join("");
            this.topNavLinks.querySelectorAll("[data-nav-view]").forEach((btn) => {
                btn.addEventListener("click", () => this.navigate(btn.dataset.navView));
            });
            this.topNavBar.classList.remove("hidden");
        }

        runAutomatedTestReport() {
            const report = this.#testSuite.runAll();
            const isAbstract = (Cls) => {
                try {
                    new Cls();
                    return false;
                } catch (err) {
                    return true;
                }
            };
            report.oopChecks = {
                userAbstract: isAbstract(SCPMS.User),
                accessPassAbstract: isAbstract(SCPMS.AccessPass),
                iStorageAbstract: isAbstract(SCPMS.IStorage),
                iPaymentMethodAbstract: isAbstract(SCPMS.IPaymentMethod)
            };

            const existing = document.getElementById("scpms-test-report");
            if (existing) existing.remove();
            const script = document.createElement("script");
            script.id = "scpms-test-report";
            script.type = "application/json";
            script.textContent = JSON.stringify(report);
            document.body.appendChild(script);
            return report;
        }

        render() {
            const t0 = performance.now();
            this.#store.refreshPermitExpirations();
            this.#renderChrome();

            switch (this.#activeView) {
                case "signin": this.#authView.render(this.root); break;
                case "overview": this.#dashboardView.renderOverview(this.root, this.#currentUser); break;
                case "vehicles": this.#dashboardView.renderVehiclesPermits(this.root, this.#currentUser); break;
                case "visitors": this.#dashboardView.renderVisitorPasses(this.root, this.#currentUser); break;
                case "citations": this.#dashboardView.renderCitationsAppeals(this.root, this.#currentUser); break;
                case "enforcement": this.#dashboardView.renderEnforcement(this.root, this.#currentUser); break;
                case "appeals": this.#dashboardView.renderAppealsReview(this.root, this.#currentUser); break;
                case "admin": this.#dashboardView.renderAdminPolicies(this.root, this.#currentUser); break;
                case "finance": this.#dashboardView.renderFinanceRefunds(this.root); break;
                case "gateConsole": this.#gateView.render(this.root); break;
                case "nfr": this.#nfrView.render(this.root, this.#lastRenderMs); break;
                case "tests": this.#testView.render(this.root); break;
                default: this.#authView.render(this.root);
            }

            this.root.classList.remove("view-animate");
            void this.root.offsetWidth;
            this.root.classList.add("view-animate");
            this.#lastRenderMs = Number((performance.now() - t0).toFixed(2));
        }
    }

    SCPMS.App = App;

    document.addEventListener("DOMContentLoaded", () => {
        const app = new SCPMS.App();
        SCPMS.appInstance = app;
        app.render();
        if (window.location.search.includes("autorun_tests=1") || window.location.hash.includes("autorun_tests=1")) {
            app.runAutomatedTestReport();
        }
    });
})(window.SCPMS = window.SCPMS || {});
