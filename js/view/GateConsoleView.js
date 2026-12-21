/**
 * @file GateConsoleView.js
 * @description Renders the Gate Hardware Console with ANPR/QR simulation, animated 2D barrier SVG, and gate logs.
 * @layer View
 * @solid SRP (gate console UI only — delegates validation logic to GateController)
 * @trace UC08, UC09, FR05, FR06, NFR1, NFR2, Constraint C5, AT-07 to AT-10
 *
 * Key public methods:
 * - render(root) : Renders gate check simulator, barrier animation card, SLA telemetry, and recent logs table.
 */
(function (SCPMS) {
    "use strict";

    class GateConsoleView {
        #store;
        #gateCtrl;
        #ui;
        #app;
        #simMethod = "ANPR";
        #lastResult = null;

        constructor(store, gateCtrl, ui, app) {
            this.#store = store;
            this.#gateCtrl = gateCtrl;
            this.#ui = ui;
            this.#app = app;
        }

        clearLastResult() {
            this.#lastResult = null;
        }

        render(root) {
            const res = this.#lastResult;
            const thresh = this.#store.policies.anprConfidenceThreshold;
            const stripClass = res ? res.outcome : "";
            const stripText = res
                ? (res.outcome === "approved"
                    ? (res.direction === "Exit" ? "EXIT GRANTED — BARRIER OPEN" : "ACCESS GRANTED — BARRIER OPEN")
                    : (res.outcome === "flagged" ? "LOW CONFIDENCE / OFFLINE — MANUAL GUARD REVIEW" : "DENIED — NO PERMIT"))
                : "STANDBY — READY FOR GATE CHECK";

            root.innerHTML = `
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
                                    ${this.#store.gates.map((g) => `<option value="${g.gateId}">${this.#ui.esc(g.gateId)} — ${this.#ui.esc(g.locationName)}${g.isOnline ? "" : " [OFFLINE]"}</option>`).join("")}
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
                                    <label class="radio-label"><input type="radio" name="gcMode" value="ANPR" ${this.#simMethod === "ANPR" ? "checked" : ""}> ANPR Plate</label>
                                    <label class="radio-label"><input type="radio" name="gcMode" value="QR" ${this.#simMethod === "QR" ? "checked" : ""}> QR Code</label>
                                </div>
                            </div>

                            <div id="gcAnprWrap" class="${this.#simMethod === "ANPR" ? "" : "hidden"}">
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

                            <div id="gcQrWrap" class="${this.#simMethod === "QR" ? "" : "hidden"}">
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
                            <div class="decision-strip ${stripClass}">${this.#ui.esc(stripText)}</div>
                            <p class="small muted" style="margin-bottom:8px;">
                                ${res
                                    ? `Gate: <strong class="mono">${this.#ui.esc(res.gateId)}</strong> &mdash; ${this.#ui.esc(res.direction)} | Plate: <strong class="mono">${this.#ui.esc(this.#ui.formatPlate(res.plate || "—"))}</strong> | Mode: <strong>${this.#ui.esc(res.mode)}</strong>`
                                    : "Select a gate and press Process Gate Check to verify access."}
                            </p>
                            <div class="barrier-schematic">${this.#ui.renderBarrierSvg(res ? res.outcome : "standby")}</div>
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
                                        ${this.#store.gateLogs.slice(0, 7).map((l, idx) => `
                                            <tr class="${res && idx === 0 ? "row-fresh" : ""}">
                                                <td class="mono small">${this.#ui.esc(l.timestamp)}</td>
                                                <td class="mono small">${this.#ui.esc(l.gateId)} &mdash; ${this.#ui.esc(l.direction)}</td>
                                                <td class="mono"><strong>${this.#ui.esc(this.#ui.formatPlate(l.capturedPlate))}</strong></td>
                                                <td class="mono">${Number(l.confidenceScore).toFixed(0)}%</td>
                                                <td>${this.#ui.statusPill(l.decision)}</td>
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
                const g = this.#store.findGateById(gcGate.value);
                if (g) gcDir.value = g.direction;
            });

            root.querySelectorAll('input[name="gcMode"]').forEach((r) => {
                r.addEventListener("change", () => {
                    this.#simMethod = r.value;
                    document.getElementById("gcAnprWrap").classList.toggle("hidden", this.#simMethod !== "ANPR");
                    document.getElementById("gcQrWrap").classList.toggle("hidden", this.#simMethod !== "QR");
                });
            });

            const confSlider = document.getElementById("gcConf");
            const confVal = document.getElementById("gcConfVal");
            confSlider.addEventListener("input", () => { confVal.textContent = `${confSlider.value}%`; });
            root.querySelectorAll("[data-set-conf]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    confSlider.value = btn.dataset.setConf;
                    confVal.textContent = `${btn.dataset.setConf}%`;
                });
            });

            this.#ui.bindFillLinks(root);

            document.getElementById("gateForm").addEventListener("submit", (e) => {
                e.preventDefault();
                const result = this.#gateCtrl.processGateCheck({
                    gateId: gcGate.value,
                    directionOverride: gcDir.value,
                    method: this.#simMethod,
                    plateInput: document.getElementById("gcPlate").value,
                    qrInput: document.getElementById("gcQr").value,
                    confidence: confSlider.value,
                    offlineOverride: document.getElementById("gcOffline").checked
                });
                this.#lastResult = result;
                this.#ui.showBanner(result.message, result.outcome === "approved" ? "success" : (result.outcome === "flagged" ? "warn" : "error"));
                this.#app.render();
            });
        }
    }

    SCPMS.GateConsoleView = GateConsoleView;
})(window.SCPMS = window.SCPMS || {});
