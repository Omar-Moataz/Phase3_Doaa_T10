/* ============================================================
   SCPMS In-Browser Automated Acceptance Test Runner
   Executes 7 Section 10 Acceptance Tests (AT-01, AT-02, AT-07,
   AT-08, AT-09, AT-10, AT-12 & AT-13) in an isolated sandbox,
   snapshotting and restoring localStorage to protect live data.
   ============================================================ */

class AcceptanceTestRunner {
    constructor(liveStorageKey = "scpms_web_state_v2") {
        this.liveStorageKey = liveStorageKey;
    }

    createIsolatedContext() {
        const sandboxAdapter = new LocalStorageAdapter("scpms_web_test_sandbox");
        sandboxAdapter.clear();
        const store = new DataStore(sandboxAdapter);
        store.seedDefaultData();
        store.saveAll();

        const payment = new CardPayment();
        const gateCtrl = new GateEnforcementController(store, payment);
        const permitCtrl = new PermitController(store, gateCtrl);
        return { store, gateCtrl, permitCtrl, sandboxAdapter };
    }

    runAll() {
        // Snapshot live localStorage so user demo state is 100% protected
        let liveSnapshot = null;
        try {
            liveSnapshot = localStorage.getItem(this.liveStorageKey);
        } catch (err) {
            liveSnapshot = null;
        }

        const suiteStart = performance.now();
        const testDefs = [
            {
                id: "AT-01",
                fr: "FR01",
                title: "Active University Member SSO Login",
                expected: "Active student (stu101) authenticates via SSO and loads the Student portal.",
                run: ({ permitCtrl }) => {
                    const res = permitCtrl.loginSso("stu101");
                    const ok = res.ok === true && res.roleType === "Student" && res.user && res.user.fullName === "Ahmed Ali";
                    return {
                        passed: ok,
                        actual: ok
                            ? `Authenticated ${res.user.fullName} with role "${res.roleType}".`
                            : `Unexpected login result: ${res.message}`
                    };
                }
            },
            {
                id: "AT-02",
                fr: "FR01",
                title: "Inactive University Account Denied Access",
                expected: "Graduated/inactive account (stu999) is blocked with an access-denied message.",
                run: ({ permitCtrl }) => {
                    const res = permitCtrl.loginSso("stu999");
                    const ok = res.ok === false && res.message.includes("DENIED") && res.message.includes("INACTIVE");
                    return {
                        passed: ok,
                        actual: res.message
                    };
                }
            },
            {
                id: "AT-07",
                fr: "FR04",
                title: "Live Occupancy Entry & Exit Tracking",
                expected: "Zone A (Z1) starts at 150 free, drops to 149 on ABC123 entry, and returns to 150 on exit.",
                run: ({ store, gateCtrl }) => {
                    const zone = store.findZoneById("Z1");
                    const initialFree = zone.getAvailableSpaces();
                    const entryRes = gateCtrl.simulateGateEvent({
                        gateId: "G1",
                        directionOverride: "Entry",
                        method: "ANPR",
                        plateInput: "ABC123",
                        confidence: 95
                    });
                    const afterEntry = zone.getAvailableSpaces();
                    const exitRes = gateCtrl.simulateGateEvent({
                        gateId: "G2",
                        directionOverride: "Exit",
                        method: "ANPR",
                        plateInput: "ABC123",
                        confidence: 100
                    });
                    const afterExit = zone.getAvailableSpaces();
                    const ok = initialFree === 150 && entryRes.ok && afterEntry === 149 && exitRes.ok && afterExit === 150;
                    return {
                        passed: ok,
                        actual: `Z1 free spaces tracked: ${initialFree} → ${afterEntry} (entry) → ${afterExit} (exit).`
                    };
                }
            },
            {
                id: "AT-08",
                fr: "FR05",
                title: "Automated Gate Entry with Valid Active Permit",
                expected: "High-confidence ANPR read (95% >= 85%) for ABC123 opens barrier and logs an Approved entry.",
                run: ({ store, gateCtrl }) => {
                    const res = gateCtrl.simulateGateEvent({
                        gateId: "G1",
                        directionOverride: "Entry",
                        method: "ANPR",
                        plateInput: "ABC123",
                        confidence: 95
                    });
                    const gate = store.findGateById("G1");
                    const latest = store.gateLogs[0];
                    const ok = res.ok && res.outcome === "approved" && gate.barrierOpen === true &&
                               latest && latest.capturedPlate === "ABC123" && latest.decision === "Approved" && latest.passId === "P1";
                    return {
                        passed: ok,
                        actual: `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Log ${latest.logId}: ${latest.decision} (Pass ${latest.passId}).`
                    };
                }
            },
            {
                id: "AT-09",
                fr: "FR05",
                title: "Unauthorized Vehicle Denied Gate Entry",
                expected: "Unregistered plate (UNREG999) keeps barrier closed and logs a Denied attempt.",
                run: ({ store, gateCtrl }) => {
                    const res = gateCtrl.simulateGateEvent({
                        gateId: "G1",
                        directionOverride: "Entry",
                        method: "ANPR",
                        plateInput: "UNREG999",
                        confidence: 95
                    });
                    const gate = store.findGateById("G1");
                    const latest = store.gateLogs[0];
                    const ok = !res.ok && res.outcome === "denied" && gate.barrierOpen === false &&
                               latest && latest.capturedPlate === "UNREG999" && latest.decision === "Denied";
                    return {
                        passed: ok,
                        actual: `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Log ${latest.logId}: ${latest.decision} (${latest.capturedPlate}).`
                    };
                }
            },
            {
                id: "AT-10",
                fr: "FR06",
                title: "Low-Confidence ANPR Routed to Manual Guard Fallback",
                expected: "ANPR read at 60% (< 85% threshold) keeps barrier closed and flags GateLog for Guard review.",
                run: ({ store, gateCtrl }) => {
                    const res = gateCtrl.simulateGateEvent({
                        gateId: "G1",
                        directionOverride: "Entry",
                        method: "ANPR",
                        plateInput: "ABC123",
                        confidence: 60
                    });
                    const gate = store.findGateById("G1");
                    const latest = store.gateLogs[0];
                    const ok = !res.ok && res.outcome === "flagged" && gate.barrierOpen === false &&
                               latest && latest.isFlagged() && latest.decision === "Pending Guard Review";
                    return {
                        passed: ok,
                        actual: `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Flagged: ${latest.isFlagged()} | Decision: "${latest.decision}".`
                    };
                }
            },
            {
                id: "AT-12 & AT-13",
                fr: "FR08–FR09",
                title: "Citation Appeal Submission & Supervisor Reduction",
                expected: "Student appeals unpaid CIT1 (200 EGP); Supervisor reduces fine to 100 EGP with justification, updating status to 'reduced' and fine to 100.00 EGP.",
                run: ({ store, gateCtrl }) => {
                    const student = store.findMemberBySsoId("stu101");
                    const supervisor = store.findOperationalUserByLogin("sup401");
                    const appealRes = gateCtrl.submitAppeal(student, "CIT1", "Entered Zone B briefly by mistake.");
                    const appeal = store.findAppealByCitationId("CIT1");
                    const adjRes = gateCtrl.adjudicateAppeal(
                        supervisor,
                        appeal ? appeal.appealId : "",
                        "Reduce",
                        100,
                        "First offense — reduced by 50%."
                    );
                    const citation = store.findCitationById("CIT1");
                    const ok = appealRes.ok && adjRes.ok && citation.status === "reduced" && citation.fineAmount === 100;
                    return {
                        passed: ok,
                        actual: `Appeal ${appeal ? appeal.appealId : "N/A"} → Decision: "${appeal ? appeal.decision : ""}" | Citation CIT1 status: "${citation.status}", balance: ${citation.fineAmount.toFixed(2)} EGP.`
                    };
                }
            }
        ];

        const results = testDefs.map((t) => {
            const tStart = performance.now();
            const ctx = this.createIsolatedContext();
            let outcome;
            try {
                outcome = t.run(ctx);
            } catch (err) {
                outcome = { passed: false, actual: `Exception: ${err.message}` };
            } finally {
                ctx.sandboxAdapter.clear();
            }
            const tMs = Math.max(0.1, performance.now() - tStart);
            return {
                id: t.id,
                fr: t.fr,
                title: t.title,
                expected: t.expected,
                actual: outcome.actual,
                passed: Boolean(outcome.passed),
                durationMs: Number(tMs.toFixed(2))
            };
        });

        // Restore live localStorage snapshot untouched
        try {
            if (liveSnapshot !== null) {
                localStorage.setItem(this.liveStorageKey, liveSnapshot);
            } else {
                localStorage.removeItem(this.liveStorageKey);
            }
        } catch (err) {
            console.warn("Could not restore localStorage snapshot:", err);
        }

        const passed = results.filter((r) => r.passed).length;
        const failed = results.length - passed;
        const durationMs = Number(Math.max(1, performance.now() - suiteStart).toFixed(1));

        return {
            total: results.length,
            passed,
            failed,
            durationMs,
            results
        };
    }
}
