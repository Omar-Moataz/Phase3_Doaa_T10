/**
 * @file GateController.js
 * @description Controller orchestrating automated ANPR/QR gate access, live occupancy, manual guard overrides, and offline toggles.
 * @layer Controller
 * @solid SRP (gate access & sensor state only), LSP (polymorphic AccessPass.validateForZone), DIP (uses IStorage & PlateNormalizer)
 * @trace UC08, UC09, UC10, FR04, FR05, FR06, NFR1, NFR2, NFR3, Constraint C5, AT-07 to AT-10
 *
 * Key public methods:
 * - processGateCheck(options)                  : Main entry point dispatching Entry, Exit, or Offline fallback.
 * - handleVehicleEntry(gate, zone, ctx)        : Validates ANPR/QR & AccessPass.validateForZone(), opens barrier, updates occupancy.
 * - handleVehicleExit(gate, zone, ctx)         : Opens exit barrier, decrements occupancy, logs exit event.
 * - resolveManualGuardReview(off, logId, ok)   : Approves or denies a flagged low-confidence/offline GateLog.
 * - toggleGateOffline(gateId)                  : Switches a gate between Online and Offline guard mode.
 * - toggleZoneCounterOffline(zoneId)           : Switches a zone counter between Live and Estimated (UC10).
 */
(function (SCPMS) {
    "use strict";

    class GateController {
        #store;
        #storage;
        #normalizer;

        constructor(store, storage, normalizer) {
            this.#store = store;
            this.#storage = storage;
            this.#normalizer = normalizer;
        }

        processGateCheck({ gateId, directionOverride, method, plateInput, qrInput, confidence, offlineOverride = false, skipSave = false }) {
            const t0 = performance.now();
            this.#store.refreshPermitExpirations();

            const gate = this.#store.findGateById(gateId);
            if (!gate) {
                return { ok: false, outcome: "denied", latencyMs: 0, message: "Selected gate not found." };
            }
            const zone = this.#store.findZoneById(gate.zoneId);
            if (!zone) {
                return { ok: false, outcome: "denied", latencyMs: 0, message: "Associated zone not found." };
            }

            const direction = directionOverride || gate.direction;
            const mode = method === "QR" ? "QR" : "ANPR";
            const ctx = {
                direction,
                mode,
                now: this.#store.getCurrentDateTime(),
                today: this.#store.getCurrentDate(),
                logId: this.#store.generateId("LOG", this.#store.gateLogs, "logId"),
                normalizedPlate: this.#normalizer.normalizePlate(plateInput),
                qrInput: String(qrInput || "").trim(),
                confidence: Number(confidence)
            };

            const finish = (payload) => {
                const latencyMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
                if (payload.log) payload.log.setLatencyMs(latencyMs);
                if (!skipSave) this.#storage.saveAll();
                return { ...payload, latencyMs, gateId: gate.gateId, zoneId: zone.zoneId, direction, mode };
            };

            if (!gate.isOperational() || offlineOverride) {
                gate.closeBarrier();
                const log = new SCPMS.GateLog(ctx.logId, ctx.now, ctx.normalizedPlate || "OFFLINE", 0, "Pending Guard Review", true, gate.gateId, zone.zoneId, "", direction, 0, mode);
                log.flagForManualReview();
                this.#store.gateLogs.unshift(log);
                return finish({
                    ok: false,
                    outcome: "flagged",
                    plate: log.capturedPlate,
                    log,
                    message: `Gate ${gate.gateId} is OFFLINE (NFR2/C5). Routed to Gate Guard for manual verification (${ctx.logId}).`
                });
            }

            if (direction === "Exit") {
                return finish(this.handleVehicleExit(gate, zone, ctx));
            }
            return finish(this.handleVehicleEntry(gate, zone, ctx));
        }

        handleVehicleExit(gate, zone, ctx) {
            const exitPlate = ctx.normalizedPlate || "EXITVEH";
            gate.openBarrier();
            zone.decrementOccupancy(ctx.now);
            const log = new SCPMS.GateLog(ctx.logId, ctx.now, exitPlate, 100, "Exit Granted", false, gate.gateId, zone.zoneId, "", "Exit", 0, ctx.mode);
            this.#store.gateLogs.unshift(log);
            return {
                ok: true,
                outcome: "approved",
                plate: exitPlate,
                log,
                message: `EXIT GRANTED at ${gate.gateId}. Barrier opened. ${zone.zoneName} free spaces: ${zone.getFreeSpaces()} / ${zone.totalCapacity}.`
            };
        }

        handleVehicleEntry(gate, zone, ctx) {
            let pass = null;
            let capturedPlate = ctx.normalizedPlate;
            const score = ctx.mode === "ANPR" ? ctx.confidence : 100;

            if (ctx.mode === "ANPR") {
                if (!capturedPlate) {
                    return { ok: false, outcome: "denied", plate: "", message: "Please enter a vehicle license plate." };
                }
                if (!gate.verifyPlate(capturedPlate, score)) {
                    gate.closeBarrier();
                    const log = new SCPMS.GateLog(ctx.logId, ctx.now, capturedPlate, score, "Pending Guard Review", true, gate.gateId, zone.zoneId, "", "Entry", 0, ctx.mode);
                    log.flagForManualReview();
                    this.#store.gateLogs.unshift(log);
                    return {
                        ok: false,
                        outcome: "flagged",
                        plate: capturedPlate,
                        log,
                        message: `Low ANPR confidence (${score}% < ${gate.confidenceThreshold}% threshold). Barrier kept CLOSED and routed to Gate Guard (${ctx.logId}).`
                    };
                }
                pass = this.#store.findActivePassByPlate(capturedPlate, ctx.today);
            } else {
                if (!gate.verifyQR(ctx.qrInput)) {
                    return { ok: false, outcome: "denied", plate: "", message: "Please enter a valid QR token." };
                }
                pass = this.#store.findActivePassByQR(ctx.qrInput, ctx.today);
                capturedPlate = pass ? pass.getAuthorizedPlate() : "UNKNOWNQR";
            }

            if (!pass) {
                gate.closeBarrier();
                const log = new SCPMS.GateLog(ctx.logId, ctx.now, capturedPlate, score, "Denied", false, gate.gateId, zone.zoneId, "", "Entry", 0, ctx.mode);
                this.#store.gateLogs.unshift(log);
                return {
                    ok: false,
                    outcome: "denied",
                    plate: capturedPlate,
                    log,
                    message: `ACCESS DENIED — NO PERMIT for ${capturedPlate}. Barrier stays CLOSED.`
                };
            }

            // Polymorphic validation via AccessPass.validateForZone()
            const check = pass.validateForZone(zone, ctx.today);
            if (!check.allowed) {
                gate.closeBarrier();
                const log = new SCPMS.GateLog(ctx.logId, ctx.now, capturedPlate, score, "Denied", false, gate.gateId, zone.zoneId, pass.passId, "Entry", 0, ctx.mode);
                this.#store.gateLogs.unshift(log);
                return {
                    ok: false,
                    outcome: "denied",
                    plate: capturedPlate,
                    log,
                    message: `ACCESS DENIED: ${check.reason}`
                };
            }

            if (!zone.isAvailable()) {
                gate.closeBarrier();
                const log = new SCPMS.GateLog(ctx.logId, ctx.now, capturedPlate, score, "Denied", false, gate.gateId, zone.zoneId, pass.passId, "Entry", 0, ctx.mode);
                this.#store.gateLogs.unshift(log);
                return {
                    ok: false,
                    outcome: "denied",
                    plate: capturedPlate,
                    log,
                    message: `ACCESS DENIED: ${zone.zoneName} is FULL (0 spaces available).`
                };
            }

            gate.openBarrier();
            zone.incrementOccupancy(ctx.now);
            const log = new SCPMS.GateLog(ctx.logId, ctx.now, capturedPlate, score, "Approved", false, gate.gateId, zone.zoneId, pass.passId, "Entry", 0, ctx.mode);
            this.#store.gateLogs.unshift(log);

            return {
                ok: true,
                outcome: "approved",
                plate: capturedPlate,
                log,
                message: `ACCESS GRANTED — BARRIER OPEN for ${capturedPlate} (${pass.getPassType()} ${pass.passId}). ${zone.zoneName} free spaces: ${zone.getFreeSpaces()} / ${zone.totalCapacity}.`
            };
        }

        resolveManualGuardReview(officer, logId, approve) {
            const log = this.#store.findGateLogById(logId);
            if (!log || !log.isFlagged()) {
                return { ok: false, message: "Flagged gate log not found." };
            }

            const gate = this.#store.findGateById(log.gateId);
            const zone = this.#store.findZoneById(log.zoneId);
            const now = this.#store.getCurrentDateTime();

            if (approve) {
                if (gate) gate.openBarrier();
                if (zone) {
                    if (log.direction === "Exit") zone.decrementOccupancy(now);
                    else zone.incrementOccupancy(now);
                }
                log.approveManualOverride();
            } else {
                if (gate) gate.closeBarrier();
                log.denyManualOverride();
            }

            this.#storage.saveAll();
            return {
                ok: true,
                message: `${officer.fullName}: ${log.logId} (${log.capturedPlate}) marked "${log.decision}".`
            };
        }

        toggleGateOffline(gateId) {
            const g = this.#store.findGateById(gateId);
            if (!g) return { ok: false, message: "Gate not found." };
            g.setOfflineMode(g.isOperational());
            this.#storage.saveAll();
            return {
                ok: true,
                message: `Gate ${g.gateId} is now ${g.isOperational() ? "ONLINE" : "OFFLINE (Manual Guard Fallback)"}.`
            };
        }

        toggleZoneCounterOffline(zoneId) {
            const z = this.#store.findZoneById(zoneId);
            if (!z) return { ok: false, message: "Zone not found." };
            z.setCounterOffline(z.counterOnline);
            this.#storage.saveAll();
            return {
                ok: true,
                message: `${z.zoneName} gate counter is now ${z.counterOnline ? "ONLINE (Live)" : "OFFLINE (Estimated — UC10)"}.`
            };
        }
    }

    SCPMS.GateController = GateController;
})(window.SCPMS = window.SCPMS || {});
