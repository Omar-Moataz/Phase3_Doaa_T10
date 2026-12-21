/**
 * @file NfrComplianceController.js
 * @description Controller for NFR1 500-tx peak-load benchmarking and NFR6 Egyptian PDPL privacy controls.
 * @layer Controller
 * @solid SRP (NFR telemetry & PDPL data retention only), DIP (uses IStorage and GateController)
 * @trace NFR1, NFR4, NFR6 (Egyptian PDPL Law No. 151 of 2020)
 *
 * Key public methods:
 * - runPeakLoadBenchmark(count)  : Executes 500 synthetic gate checks without mutating live state.
 * - togglePlatePrivacyMask()     : Toggles license plate privacy masking across UI views.
 * - purgeClosedVisitorRecords()  : Removes visitors with no active token, pass, or open citation.
 */
(function (SCPMS) {
    "use strict";

    class NfrComplianceController {
        #store;
        #storage;
        #gateController;

        constructor(store, storage, gateController) {
            this.#store = store;
            this.#storage = storage;
            this.#gateController = gateController;
        }

        runPeakLoadBenchmark(count = 500) {
            const savedLogs = this.#store.gateLogs.slice();
            const savedZones = this.#store.zones.map((z) => ({
                id: z.zoneId,
                occ: z.currentOccupancy,
                upd: z.lastUpdatedAt
            }));
            const savedGates = this.#store.gates.map((g) => ({
                id: g.gateId,
                open: g.barrierOpen
            }));

            const latencies = [];
            const totalStart = performance.now();
            for (let i = 0; i < count; i++) {
                const isExit = i % 2 === 1;
                const res = this.#gateController.processGateCheck({
                    gateId: isExit ? "G2" : "G1",
                    directionOverride: isExit ? "Exit" : "Entry",
                    method: "ANPR",
                    plateInput: i % 5 === 0 ? "UNREG999" : "ABC123",
                    confidence: i % 7 === 0 ? 60 : 95,
                    skipSave: true
                });
                latencies.push(res.latencyMs);
            }
            const totalMs = Number((performance.now() - totalStart).toFixed(2));

            // Restore live state cleanly
            this.#store.gateLogs = savedLogs;
            savedZones.forEach((sz) => {
                const z = this.#store.findZoneById(sz.id);
                if (z) z.restoreSnapshot(sz.occ, sz.upd);
            });
            savedGates.forEach((sg) => {
                const g = this.#store.findGateById(sg.id);
                if (g) {
                    if (sg.open) g.openBarrier();
                    else g.closeBarrier();
                }
            });

            latencies.sort((a, b) => a - b);
            const sum = latencies.reduce((acc, v) => acc + v, 0);
            const avgMs = Number((sum / latencies.length).toFixed(3));
            const p99Index = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.99));
            const p99Ms = Number(latencies[p99Index].toFixed(3));
            const maxMs = Number(latencies[latencies.length - 1].toFixed(3));

            return {
                totalTx: count,
                totalMs,
                avgMs,
                p99Ms,
                maxMs,
                targetMs: 1500,
                passed: p99Ms < 1500,
                testedAt: this.#store.getCurrentDateTime()
            };
        }

        togglePlatePrivacyMask() {
            this.#store.privacyMaskPlates = !this.#store.privacyMaskPlates;
            this.#storage.saveAll();
            return {
                ok: true,
                enabled: this.#store.privacyMaskPlates,
                message: `PDPL plate privacy masking turned ${this.#store.privacyMaskPlates ? "ON" : "OFF"}.`
            };
        }

        purgeClosedVisitorRecords() {
            const today = this.#store.getCurrentDate();
            const beforeCount = this.#store.users.filter((u) => u instanceof SCPMS.Visitor).length;
            const retainedUsers = [];
            let purgedCount = 0;

            this.#store.users.forEach((u) => {
                if (!(u instanceof SCPMS.Visitor)) {
                    retainedUsers.push(u);
                    return;
                }
                const passes = this.#store.passes.filter((p) => p instanceof SCPMS.VisitorPass && p.visitorId === u.userId);
                const hasActivePass = passes.some((p) => p.isValid(today));
                const plates = passes.map((p) => p.temporaryPlate);
                const hasOpenCitation = this.#store.citations.some(
                    (c) => plates.includes(c.citedPlate) && (c.status === "issued (unpaid)" || c.status === "under appeal" || (c.status === "reduced" && !c.wasPaid))
                );
                const hasValidToken = u.validateOneTimeToken(today);

                if (!hasActivePass && !hasOpenCitation && !hasValidToken) {
                    purgedCount += 1;
                } else {
                    retainedUsers.push(u);
                }
            });

            this.#store.users = retainedUsers;
            this.#storage.saveAll();
            return {
                ok: true,
                purgedCount,
                remainingVisitors: beforeCount - purgedCount,
                message: purgedCount > 0
                    ? `PDPL Purge completed: removed ${purgedCount} closed visitor record(s). Active/open visitors retained: ${beforeCount - purgedCount}.`
                    : "PDPL Purge check: no closed visitor records eligible for removal (all visitors have active tokens, passes, or open citations)."
            };
        }
    }

    SCPMS.NfrComplianceController = NfrComplianceController;
})(window.SCPMS = window.SCPMS || {});
