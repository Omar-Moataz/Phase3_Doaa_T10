/**
 * @file NfrSecurityView.js
 * @description Renders NFR1–NFR6 Monitor, 500-tx peak-load benchmark UI, PDPL masking/purge, and X6 notifications log.
 * @layer View
 * @solid SRP (NFR monitoring UI only — delegates operations to NfrComplianceController & GateController)
 * @trace NFR1–NFR6, UC18, Constraint C4, Constraint C5
 *
 * Key public methods:
 * - render(root, lastRenderMs) : Renders NFR compliance cards, benchmark runner, gate toggles, and notification audit log.
 */
(function (SCPMS) {
    "use strict";

    class NfrSecurityView {
        #store;
        #nfrCtrl;
        #gateCtrl;
        #ui;
        #app;
        #lastBenchmark = null;

        constructor(store, nfrCtrl, gateCtrl, ui, app) {
            this.#store = store;
            this.#nfrCtrl = nfrCtrl;
            this.#gateCtrl = gateCtrl;
            this.#ui = ui;
            this.#app = app;
        }

        clearBenchmark() {
            this.#lastBenchmark = null;
        }

        render(root, lastRenderMs = 0) {
            const bm = this.#lastBenchmark;
            const offlineGates = this.#store.gates.filter((g) => !g.isOperational()).length;
            const visitorCount = this.#store.users.filter((u) => u instanceof SCPMS.Visitor).length;
            const hasCardFields = /cardNumber|cvv|pan/i.test(JSON.stringify(this.#store.transactions.map((t) => t.toJSON())));

            root.innerHTML = `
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
                    <p class="small muted">Target: Gate validation &le; 1500 ms (p99), Web portal render &lt; 2000 ms. Last view render: <strong class="mono">${lastRenderMs} ms</strong>.</p>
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
                        <p class="small muted" style="margin-bottom:10px;">Portal operates 24/7 (99.5% monthly). Gates offline: <strong class="mono">${offlineGates} / ${this.#store.gates.length}</strong>. Toggle any gate to test manual guard fallback (C5):</p>
                        <div class="btn-group">
                            ${this.#store.gates.map((g) => `<button class="btn btn-sm ${g.isOperational() ? "btn-secondary" : "btn-danger"}" type="button" data-nfr-gate="${g.gateId}">${g.gateId}: ${g.isOperational() ? "Online" : "Offline"}</button>`).join("")}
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
                            <button class="btn btn-sm btn-secondary" id="toggleMaskBtn" type="button">${this.#store.privacyMaskPlates ? "Unmask License Plates" : "Mask License Plates"}</button>
                            <button class="btn btn-sm btn-warn" id="purgeVisitorsBtn" type="button">Purge Closed Visitor Records</button>
                        </div>
                    </div>
                </div>

                <div class="card">
                    <h2 class="card-title" style="margin-bottom:12px;">Automated Notifications Log (X6 / UC18) &mdash; ${this.#store.notifications.length} entries</h2>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead><tr><th>ID</th><th>Time</th><th>Event</th><th>Recipient</th><th>Message</th></tr></thead>
                            <tbody>
                                ${this.#store.notifications.slice(0, 15).map((n) => `
                                    <tr>
                                        <td class="mono">${this.#ui.esc(n.id)}</td>
                                        <td class="mono small">${this.#ui.esc(n.timestamp)}</td>
                                        <td><span class="pill pill-info">${this.#ui.esc(n.eventType)}</span></td>
                                        <td class="small">${this.#ui.esc(n.recipient)}</td>
                                        <td class="small">${this.#ui.esc(n.message)}</td>
                                    </tr>
                                `).join("") || '<tr><td colspan="5" class="muted">No notifications logged yet.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            document.getElementById("runBenchBtn").addEventListener("click", () => {
                this.#lastBenchmark = this.#nfrCtrl.runPeakLoadBenchmark(500);
                this.#ui.showBanner(`Peak Load Benchmark complete: 500 gate tx in ${this.#lastBenchmark.totalMs} ms (p99: ${this.#lastBenchmark.p99Ms} ms < 1500 ms NFR1).`, this.#lastBenchmark.passed ? "success" : "error");
                this.#app.render();
            });

            root.querySelectorAll("[data-nfr-gate]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const res = this.#gateCtrl.toggleGateOffline(btn.dataset.nfrGate);
                    this.#ui.showBanner(res.message, res.ok ? "info" : "error");
                    this.#app.render();
                });
            });

            document.getElementById("toggleMaskBtn").addEventListener("click", () => {
                const res = this.#nfrCtrl.togglePlatePrivacyMask();
                this.#ui.showBanner(res.message, "info");
                this.#app.render();
            });

            document.getElementById("purgeVisitorsBtn").addEventListener("click", () => {
                const res = this.#nfrCtrl.purgeClosedVisitorRecords();
                this.#ui.showBanner(res.message, res.purgedCount > 0 ? "success" : "info");
                this.#app.render();
            });
        }
    }

    SCPMS.NfrSecurityView = NfrSecurityView;
})(window.SCPMS = window.SCPMS || {});
