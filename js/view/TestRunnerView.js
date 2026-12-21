/**
 * @file TestRunnerView.js
 * @description Renders the System Tests tab executing and displaying all 18 Acceptance Tests (AT-01–AT-18).
 * @layer View
 * @solid SRP (test report presentation only — delegates execution to AcceptanceTestSuite)
 * @trace Automated Testing Bonus (+10 pts), AT-01 to AT-18
 *
 * Key public methods:
 * - render(root) : Renders KPI summary, animated pass rate bar, and ruled Pass/Fail table.
 */
(function (SCPMS) {
    "use strict";

    class TestRunnerView {
        #testSuite;
        #ui;
        #app;
        #lastReport = null;

        constructor(testSuite, ui, app) {
            this.#testSuite = testSuite;
            this.#ui = ui;
            this.#app = app;
        }

        render(root) {
            const rep = this.#lastReport;

            root.innerHTML = `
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
                                            <td class="mono"><strong>${this.#ui.esc(r.id)}</strong></td>
                                            <td class="mono small">${this.#ui.esc(r.fr)}</td>
                                            <td><strong>${this.#ui.esc(r.title)}</strong></td>
                                            <td class="small muted">${this.#ui.esc(r.actual)}</td>
                                            <td class="mono small">${r.durationMs} ms</td>
                                            <td>${r.passed ? '<span class="pill pill-ok">PASS</span>' : '<span class="pill pill-err">FAIL</span>'}</td>
                                        </tr>
                                    `).join("")}
                                </tbody>
                            </table>
                        </div>
                    ` : '<p class="muted">Click <strong>Run All 18 Acceptance Tests</strong> to verify FR01–FR12, including dynamic account creation, gate SLA (&lt;1500ms), citations, appeals, refunds, CSV reports, and X6 notifications.</p>'}
                </div>
            `;

            document.getElementById("runAll18Btn").addEventListener("click", () => {
                this.#lastReport = this.#testSuite.runAll();
                const ok = this.#lastReport.failed === 0;
                this.#ui.showBanner(`Acceptance Suite complete: ${this.#lastReport.passed}/${this.#lastReport.total} tests passed in ${this.#lastReport.durationMs} ms. Live data preserved.`, ok ? "success" : "error");
                this.#app.render();
            });
        }
    }

    SCPMS.TestRunnerView = TestRunnerView;
})(window.SCPMS = window.SCPMS || {});
