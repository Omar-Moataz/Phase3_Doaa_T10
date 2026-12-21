/**
 * @file AcceptanceTestSuite.js
 * @description xUnit-style automated acceptance test suite executing all 18 Section 10 tests (AT-01–AT-18) in an isolated sandbox.
 * @layer Tests
 * @solid SRP (isolated test orchestration & assertions — restores live localStorage via setUp/tearDown)
 * @trace Automated Testing Bonus (+10 pts), FR01–FR12, AT-01 through AT-18
 *
 * Key public methods:
 * - setUp()                        : Snapshots live storage and creates a fresh seeded sandbox context.
 * - tearDown(snapshot, ctx)        : Clears sandbox and restores live localStorage untouched.
 * - assertEqual(actual, exp, msg)  : Asserts strict equality with descriptive failure message.
 * - assertTrue(condition, msg)     : Asserts truthy condition with descriptive failure message.
 * - runAll()                       : Executes AT-01 through AT-18 and returns summary report object.
 */
(function (SCPMS) {
    "use strict";

    class AcceptanceTestSuite {
        #liveStorage;
        #sandboxKey;

        constructor(liveStorage, sandboxKey = "scpms_web_test_sandbox_v4") {
            this.#liveStorage = liveStorage;
            this.#sandboxKey = sandboxKey;
        }

        setUp() {
            const liveSnapshot = this.#liveStorage.snapshotRaw();
            const store = new SCPMS.LocalStorageStore(this.#sandboxKey);
            store.resetToSeed();

            const payment = new SCPMS.CardPaymentService();
            const normalizer = new SCPMS.PlateNormalizer();
            const notifier = new SCPMS.NotificationService(store);
            const exporter = new SCPMS.ReportExporter();

            const authCtrl = new SCPMS.AuthController(store, store, notifier);
            const vehicleCtrl = new SCPMS.VehicleController(store, store, normalizer, notifier);
            const permitCtrl = new SCPMS.PermitController(store, store, payment, normalizer, notifier);
            const gateCtrl = new SCPMS.GateController(store, store, normalizer);
            const citationCtrl = new SCPMS.CitationAppealController(store, store, payment, normalizer, notifier);
            const adminFinanceCtrl = new SCPMS.AdminFinanceController(store, store, payment, exporter);
            const nfrCtrl = new SCPMS.NfrComplianceController(store, store, gateCtrl);

            return {
                liveSnapshot,
                ctx: { store, authCtrl, vehicleCtrl, permitCtrl, gateCtrl, citationCtrl, adminFinanceCtrl, nfrCtrl, exporter }
            };
        }

        tearDown(liveSnapshot, ctx) {
            ctx.store.clearRaw();
            this.#liveStorage.restoreRaw(liveSnapshot);
        }

        assertEqual(actual, expected, message) {
            if (actual !== expected) {
                throw new Error(`${message} (expected: ${expected}, actual: ${actual})`);
            }
        }

        assertTrue(condition, message) {
            if (!condition) {
                throw new Error(message || "Assertion failed.");
            }
        }

        runAll() {
            const suiteStart = performance.now();
            const testDefs = [
                {
                    id: "AT-01",
                    fr: "FR01",
                    title: "Active University Member SSO Login",
                    run: ({ authCtrl }) => {
                        const res = authCtrl.loginSSO("stu101");
                        this.assertTrue(res.ok, res.message);
                        this.assertEqual(res.roleType, "Student", "Role mismatch");
                        this.assertEqual(res.user.fullName, "Ahmed Ali", "Name mismatch");
                        return `Authenticated ${res.user.fullName} (${res.roleType}).`;
                    }
                },
                {
                    id: "AT-02",
                    fr: "FR01",
                    title: "Inactive University Account Denied Access",
                    run: ({ authCtrl }) => {
                        const res = authCtrl.loginSSO("stu999");
                        this.assertTrue(!res.ok, "Inactive user must be denied");
                        this.assertTrue(res.message.includes("DENIED") && res.message.includes("INACTIVE"), "Expected INACTIVE denial message");
                        return res.message;
                    }
                },
                {
                    id: "AT-03",
                    fr: "FR01",
                    title: "Visitor One-Time Token Login & Reuse Rejection",
                    run: ({ authCtrl }) => {
                        const first = authCtrl.loginVisitorToken("VIS-TOKEN-01", true);
                        const reuse = authCtrl.loginVisitorToken("VIS-TOKEN-01", true);
                        const invalid = authCtrl.loginVisitorToken("EXPIRED-999", true);
                        this.assertTrue(first.ok && first.roleType === "Visitor", "First login should succeed");
                        this.assertTrue(!reuse.ok, "Reuse must be rejected");
                        this.assertTrue(!invalid.ok, "Expired token must be rejected");
                        return `1st use: OK | Reuse blocked: ${!reuse.ok} | Expired blocked: ${!invalid.ok}.`;
                    }
                },
                {
                    id: "AT-04",
                    fr: "FR02",
                    title: "New Student Registration, Vehicle Approval & Permit Issuance",
                    run: ({ store, authCtrl, vehicleCtrl, permitCtrl }) => {
                        const acct = authCtrl.createAccount({
                            role: "Student",
                            fullName: "Salma Test",
                            email: "salma@cu.edu.eg",
                            phoneNumber: "01012345678",
                            loginId: "stu901",
                            department: "Computer Science"
                        });
                        const admin = store.findUserByLoginId("adm501");
                        const reg = vehicleCtrl.registerVehicle(acct.user, "cu - 901", "Car", "Kia Cerato");
                        const open = vehicleCtrl.startVehicleReview(reg.vehicle.vehicleId);
                        const app = vehicleCtrl.approveVehicle(admin, reg.vehicle.vehicleId);
                        const per = permitCtrl.applyForPermit(acct.user, reg.vehicle.vehicleId, "Semester", false);
                        this.assertTrue(acct.ok && reg.ok && open.ok && app.ok && per.ok, per.message || app.message || reg.message);
                        this.assertEqual(reg.vehicle.plateNumber, "CU901", "Plate must normalize to CU901");
                        this.assertEqual(per.permit.status, "active", "Permit must be active");
                        return `Student ${acct.credential} → ${reg.vehicle.vehicleId} (${reg.vehicle.plateNumber}) approved → Permit ${per.permit.passId} active (${per.permit.qrCode}).`;
                    }
                },
                {
                    id: "AT-05",
                    fr: "FR03",
                    title: "Staff Host Pre-Registration & Sponsored Visitor Pass",
                    run: ({ store, permitCtrl }) => {
                        const staff = store.findMemberBySsoId("stf201");
                        const res = permitCtrl.sponsorVisitorPass(staff, "Eng. Karim", "karim@ext.com", "01099998888", "VIS-777", 2);
                        this.assertTrue(res.ok && res.pass.status === "active" && res.pass.isSponsored && Boolean(res.pass.qrCode) && Boolean(res.token), res.message);
                        return `Pass ${res.pass.passId} active (QR: ${res.pass.qrCode}, Token: ${res.token}).`;
                    }
                },
                {
                    id: "AT-06",
                    fr: "FR03",
                    title: "Visitor Self-Registration & Paid Digital QR Pass",
                    run: ({ authCtrl, permitCtrl }) => {
                        const login = authCtrl.loginVisitorToken("VIS-TOKEN-01", true);
                        const res = permitCtrl.requestVisitorPass(login.user, "GST-200", 2, false);
                        this.assertTrue(login.ok && res.ok && res.pass.status === "active" && Boolean(res.pass.qrCode), res.message);
                        return `VisitorPass ${res.pass.passId} active for ${res.pass.temporaryPlate} (${res.pass.qrCode}).`;
                    }
                },
                {
                    id: "AT-07",
                    fr: "FR04",
                    title: "Live Occupancy Entry & Exit Tracking",
                    run: ({ store, gateCtrl }) => {
                        const zone = store.findZoneById("Z1");
                        const before = zone.getFreeSpaces();
                        const ent = gateCtrl.processGateCheck({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "ABC123", confidence: 95 });
                        const afterEntry = zone.getFreeSpaces();
                        const ext = gateCtrl.processGateCheck({ gateId: "G2", directionOverride: "Exit", method: "ANPR", plateInput: "ABC123", confidence: 100 });
                        const afterExit = zone.getFreeSpaces();
                        this.assertEqual(before, 150, "Initial Z1 free spaces");
                        this.assertTrue(ent.ok && ext.ok, "Entry and exit must succeed");
                        this.assertEqual(afterEntry, 149, "After entry free spaces");
                        this.assertEqual(afterExit, 150, "After exit free spaces");
                        return `Z1 free spaces: ${before} → ${afterEntry} (entry) → ${afterExit} (exit).`;
                    }
                },
                {
                    id: "AT-08",
                    fr: "FR05",
                    title: "Automated Gate Entry with Valid Active Permit (<1500ms)",
                    run: ({ store, gateCtrl }) => {
                        const res = gateCtrl.processGateCheck({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "ABC123", confidence: 95 });
                        const gate = store.findGateById("G1");
                        const latest = store.gateLogs[0];
                        this.assertTrue(res.ok && res.outcome === "approved" && gate.barrierOpen, "Barrier must open");
                        this.assertEqual(latest.decision, "Approved", "Decision");
                        this.assertEqual(latest.passId, "P1", "Pass ID");
                        this.assertTrue(res.latencyMs < 1500, "Latency must be < 1500ms");
                        return `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Pass: ${latest.passId} | Latency: ${res.latencyMs} ms (<1500ms).`;
                    }
                },
                {
                    id: "AT-09",
                    fr: "FR05",
                    title: "Unauthorized / Unregistered Vehicle Denied Gate Entry",
                    run: ({ store, gateCtrl }) => {
                        const res = gateCtrl.processGateCheck({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "UNREG999", confidence: 95 });
                        const gate = store.findGateById("G1");
                        const latest = store.gateLogs[0];
                        this.assertTrue(!res.ok && res.outcome === "denied" && !gate.barrierOpen, "Barrier must remain closed");
                        this.assertEqual(latest.decision, "Denied", "Decision");
                        this.assertEqual(latest.capturedPlate, "UNREG999", "Captured plate");
                        return `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Decision: "${latest.decision}".`;
                    }
                },
                {
                    id: "AT-10",
                    fr: "FR06",
                    title: "Low-Confidence ANPR Routed to Manual Guard Fallback",
                    run: ({ store, gateCtrl }) => {
                        const res = gateCtrl.processGateCheck({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "ABC123", confidence: 60 });
                        const gate = store.findGateById("G1");
                        const log = store.gateLogs[0];
                        this.assertTrue(!res.ok && res.outcome === "flagged" && !gate.barrierOpen && log.isFlagged(), "Must flag for guard review");
                        const officer = store.findUserByLoginId("off301");
                        const ov = gateCtrl.resolveManualGuardReview(officer, log.logId, true);
                        this.assertTrue(ov.ok && gate.barrierOpen, "Override approval must open barrier");
                        this.assertEqual(log.decision, "Manual Override Approved", "Final decision");
                        return `Flagged: true → Guard Approved: ${ov.ok} | Final Decision: "${log.decision}".`;
                    }
                },
                {
                    id: "AT-11",
                    fr: "FR07",
                    title: "Officer Plate Check & Citation With Mandatory Photo",
                    run: ({ store, citationCtrl }) => {
                        const officer = store.findUserByLoginId("off301");
                        const check = citationCtrl.lookupPlateStatus("UNREG999", "Z1");
                        const blocked = citationCtrl.issueCitation(officer, "UNREG999", "Z1", "No Valid Permit", "");
                        const issued = citationCtrl.issueCitation(officer, "UNREG999", "Z1", "No Valid Permit", "evidence_unreg.jpg");
                        const cit = store.findCitationById(issued.citationId);
                        this.assertTrue(check.ok && !check.authorized, "Plate should be flagged as violation");
                        this.assertTrue(!blocked.ok, "Missing photo must be blocked");
                        this.assertTrue(issued.ok && cit && cit.fineAmount === 200, "Issued citation must have 200 EGP fine");
                        return `Missing photo blocked: ${!blocked.ok} | Issued ${issued.citationId}: ${cit.fineAmount.toFixed(2)} EGP.`;
                    }
                },
                {
                    id: "AT-12",
                    fr: "FR08",
                    title: "Citation Appeal Submission & Duplicate Appeal Block",
                    run: ({ store, citationCtrl }) => {
                        const stu = store.findMemberBySsoId("stu101");
                        const first = citationCtrl.submitAppeal(stu, "CIT1", "Entered Lot B briefly by mistake.");
                        const dup = citationCtrl.submitAppeal(stu, "CIT1", "Duplicate appeal attempt.");
                        const cit = store.findCitationById("CIT1");
                        this.assertTrue(first.ok && !dup.ok, "Duplicate appeal must be blocked");
                        this.assertEqual(cit.status, "under appeal", "Citation status");
                        return `1st appeal: ${first.appealId} | Status: "${cit.status}" | Duplicate blocked: ${!dup.ok}.`;
                    }
                },
                {
                    id: "AT-13",
                    fr: "FR09",
                    title: "Supervisor Appeal Adjudication (Reduce Fine)",
                    run: ({ store, citationCtrl }) => {
                        const stu = store.findMemberBySsoId("stu101");
                        const sup = store.findUserByLoginId("sup401");
                        const ap = citationCtrl.submitAppeal(stu, "CIT1", "First offense.");
                        const noJust = citationCtrl.adjudicateAppeal(sup, ap.appealId, "Reduce", 100, "");
                        const adj = citationCtrl.adjudicateAppeal(sup, ap.appealId, "Reduce", 100, "First offense — 50% reduction.");
                        const cit = store.findCitationById("CIT1");
                        this.assertTrue(!noJust.ok && adj.ok, "Blank justification must be blocked");
                        this.assertEqual(cit.status, "reduced", "Citation status");
                        this.assertEqual(cit.fineAmount, 100, "Reduced fine amount");
                        return `Blank justification blocked: ${!noJust.ok} | CIT1 status: "${cit.status}", balance: ${cit.fineAmount.toFixed(2)} EGP.`;
                    }
                },
                {
                    id: "AT-14",
                    fr: "FR10",
                    title: "Hosted Payment Processing & Zero Card Storage (C4)",
                    run: ({ store, citationCtrl }) => {
                        const stu = store.findMemberBySsoId("stu101");
                        const pay = citationCtrl.payCitation(stu, "CIT1", false);
                        const cit = store.findCitationById("CIT1");
                        const tx = store.findPaidTransactionByRef("CIT1");
                        const rawJson = JSON.stringify(store.transactions.map((t) => t.toJSON()));
                        const noCardData = !/cardNumber|cvv|pan/i.test(rawJson);
                        this.assertTrue(pay.ok && cit.status === "paid" && cit.wasPaid && Boolean(tx), "Payment must settle citation");
                        this.assertTrue(noCardData, "No card data allowed in ledger");
                        return `CIT1: "${cit.status}" | Tx: ${tx.transactionId} (${tx.amount.toFixed(2)} EGP) | Zero card fields: ${noCardData}.`;
                    }
                },
                {
                    id: "AT-15",
                    fr: "FR10",
                    title: "Finance Staff Refund & Financial CSV Report",
                    run: ({ store, citationCtrl, adminFinanceCtrl }) => {
                        const stu = store.findMemberBySsoId("stu101");
                        const sup = store.findUserByLoginId("sup401");
                        citationCtrl.payCitation(stu, "CIT1", false);
                        const ap = citationCtrl.submitAppeal(stu, "CIT1", "Valid medical emergency.");
                        citationCtrl.adjudicateAppeal(sup, ap.appealId, "Waive", 0, "Approved waiver.");
                        const tx = store.findPaidTransactionByRef("CIT1");
                        const ref = adminFinanceCtrl.processRefund(tx.transactionId, 200);
                        const cit = store.findCitationById("CIT1");
                        const rep = adminFinanceCtrl.getFinancialReport();
                        this.assertTrue(ref.ok && tx.status === "Refunded" && cit.status === "refunded", "Refund must update tx & citation");
                        this.assertTrue(rep.csv.includes("TransactionID") && rep.csv.includes("Refunded"), "CSV must include header and Refunded row");
                        return `Tx: "${tx.status}" | CIT1: "${cit.status}" | CSV bytes: ${rep.csv.length}.`;
                    }
                },
                {
                    id: "AT-16",
                    fr: "FR11",
                    title: "Admin Policy & Capacity Configuration",
                    run: ({ store, adminFinanceCtrl }) => {
                        const adm = store.findUserByLoginId("adm501");
                        const capBad = adminFinanceCtrl.updateZoneCapacity(adm, "Z3", 50);
                        const capOk = adminFinanceCtrl.updateZoneCapacity(adm, "Z3", 220);
                        const polOk = adminFinanceCtrl.updateSystemRates({
                            semesterPermitFee: 550,
                            annualPermitFee: 950,
                            facultyPermitFee: 750,
                            visitorDailyFee: 60,
                            defaultFineRate: 250,
                            anprConfidenceThreshold: 90
                        });
                        const z3 = store.findZoneById("Z3");
                        const g1 = store.findGateById("G1");
                        this.assertTrue(!capBad.ok && capOk.ok && polOk.ok, "Policy updates must validate bounds");
                        this.assertEqual(z3.totalCapacity, 220, "Z3 capacity");
                        this.assertEqual(store.policies.defaultFineRate, 250, "Default fine rate");
                        this.assertEqual(g1.confidenceThreshold, 90, "Gate ANPR threshold");
                        return `Below-occ blocked: ${!capBad.ok} | Z3 cap: ${z3.totalCapacity} | Fine: ${store.policies.defaultFineRate} EGP | ANPR: ${g1.confidenceThreshold}%.`;
                    }
                },
                {
                    id: "AT-17",
                    fr: "FR11",
                    title: "Consolidated Campus Occupancy CSV Report (UC20)",
                    run: ({ adminFinanceCtrl }) => {
                        const rep = adminFinanceCtrl.getOccupancyReport();
                        const lines = rep.csv.trim().split("\n");
                        this.assertEqual(lines.length, 7, "Header + 6 zones expected");
                        this.assertTrue(lines[0].startsWith("ZoneID,") && rep.csv.includes("Lot A") && rep.csv.includes("Lot F"), "CSV contents");
                        return `Generated ${lines.length - 1} zone rows (${rep.csv.length} bytes) with headers & entry/exit counts.`;
                    }
                },
                {
                    id: "AT-18",
                    fr: "FR12",
                    title: "Automated Notifications Logged for All 4 Key Events (X6)",
                    run: ({ store, permitCtrl, citationCtrl }) => {
                        const stu = store.findMemberBySsoId("stu101");
                        const staff = store.findMemberBySsoId("stf201");
                        const off = store.findUserByLoginId("off301");
                        const sup = store.findUserByLoginId("sup401");

                        permitCtrl.applyForPermit(stu, "V1", "Annual", false);
                        permitCtrl.sponsorVisitorPass(staff, "Guest X", "gx@ext.com", "01011112222", "GX123", 1);
                        citationCtrl.issueCitation(off, "UNREG999", "Z1", "No Permit", "photo_x6.jpg");
                        const ap = citationCtrl.submitAppeal(stu, "CIT1", "Checking X6 notification.");
                        citationCtrl.adjudicateAppeal(sup, ap.appealId, "Uphold", 200, "Confirmed violation.");

                        const types = store.notifications.map((n) => n.eventType);
                        this.assertTrue(types.includes("Permit Issued"), "Missing Permit Issued notification");
                        this.assertTrue(types.includes("Visitor Pass Issued"), "Missing Visitor Pass Issued notification");
                        this.assertTrue(types.includes("Citation Issued"), "Missing Citation Issued notification");
                        this.assertTrue(types.includes("Appeal Decision"), "Missing Appeal Decision notification");
                        return `Logged ${store.notifications.length} notifications covering Permit, Visitor Pass, Citation & Appeal Decision.`;
                    }
                }
            ];

            const results = testDefs.map((t) => {
                const tStart = performance.now();
                const { liveSnapshot, ctx } = this.setUp();
                let passed = false;
                let actual = "";
                try {
                    actual = t.run(ctx);
                    passed = true;
                } catch (err) {
                    actual = `FAIL: ${err.message}`;
                    passed = false;
                } finally {
                    this.tearDown(liveSnapshot, ctx);
                }
                const durationMs = Number(Math.max(0.05, performance.now() - tStart).toFixed(2));
                return {
                    id: t.id,
                    fr: t.fr,
                    title: t.title,
                    actual,
                    passed,
                    durationMs
                };
            });

            const passed = results.filter((r) => r.passed).length;
            const failed = results.length - passed;
            const durationMs = Number(Math.max(0.5, performance.now() - suiteStart).toFixed(1));

            return {
                total: results.length,
                passed,
                failed,
                durationMs,
                results
            };
        }
    }

    SCPMS.AcceptanceTestSuite = AcceptanceTestSuite;
})(window.SCPMS = window.SCPMS || {});
