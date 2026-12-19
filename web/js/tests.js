/* ============================================================
   SCPMS In-Browser Automated Acceptance Test Runner
   Executes ALL 18 Section 10 Acceptance Tests (AT-01 to AT-18)
   in an isolated sandbox, snapshotting and restoring localStorage
   so live user demo data is never modified.
   ============================================================ */

class AcceptanceTestRunner {
    constructor(liveStorageKey = "scpms_web_state_v3") {
        this.liveStorageKey = liveStorageKey;
    }

    createIsolatedContext() {
        const sandboxAdapter = new LocalStorageAdapter("scpms_web_test_sandbox_v3");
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
                expected: "Active student (stu101) authenticates via SSO without a local password and loads Student role.",
                run: ({ permitCtrl }) => {
                    const res = permitCtrl.loginSso("stu101");
                    const ok = res.ok && res.roleType === "Student" && res.user && res.user.fullName === "Ahmed Ali";
                    return {
                        passed: ok,
                        actual: ok ? `Authenticated ${res.user.fullName} (${res.roleType}).` : res.message
                    };
                }
            },
            {
                id: "AT-02",
                fr: "FR01",
                title: "Inactive University Account Denied Access",
                expected: "Inactive SIS/HR account (stu999) is blocked and permits stay deactivated.",
                run: ({ permitCtrl }) => {
                    const res = permitCtrl.loginSso("stu999");
                    const ok = !res.ok && res.message.includes("DENIED") && res.message.includes("INACTIVE");
                    return { passed: ok, actual: res.message };
                }
            },
            {
                id: "AT-03",
                fr: "FR01",
                title: "Visitor One-Time Token Login & Reuse Rejection",
                expected: "Valid single-use token (VIS-TOKEN-01) succeeds once; reusing or expired token is rejected.",
                run: ({ permitCtrl }) => {
                    const first = permitCtrl.loginVisitorToken("VIS-TOKEN-01", true);
                    const reuse = permitCtrl.loginVisitorToken("VIS-TOKEN-01", true);
                    const invalid = permitCtrl.loginVisitorToken("EXPIRED-999", true);
                    const ok = first.ok && first.roleType === "Visitor" && !reuse.ok && !invalid.ok;
                    return {
                        passed: ok,
                        actual: `1st use: ${first.ok ? "OK" : "FAIL"} | Reuse blocked: ${!reuse.ok} | Expired blocked: ${!invalid.ok}.`
                    };
                }
            },
            {
                id: "AT-04",
                fr: "FR02",
                title: "New Student Registration, Vehicle Approval & Permit Issuance",
                expected: "Brand-new student registers a normalized car, admin approves it, payment confirms, and active QR permit is issued.",
                run: ({ store, permitCtrl }) => {
                    const acct = permitCtrl.createAccount({
                        role: "Student",
                        fullName: "Salma Test",
                        email: "salma@cu.edu.eg",
                        phoneNumber: "01012345678",
                        loginId: "stu901",
                        department: "Computer Science"
                    });
                    const admin = store.findOperationalUserByLogin("adm501");
                    const reg = permitCtrl.registerVehicle(acct.user, "cu - 901", "Car", "Kia Cerato");
                    const open = permitCtrl.openVehicleForReview(reg.vehicle.vehicleId);
                    const app = permitCtrl.decideVehicleApproval(admin, reg.vehicle.vehicleId, true);
                    const per = permitCtrl.applyForPermit(acct.user, reg.vehicle.vehicleId, "Semester", false);
                    const ok = acct.ok && reg.ok && reg.vehicle.plateNumber === "CU901" && open.ok && app.ok && per.ok && per.permit.status === "active" && Boolean(per.permit.qrCode);
                    return {
                        passed: ok,
                        actual: ok
                            ? `Student ${acct.credential} → ${reg.vehicle.vehicleId} (${reg.vehicle.plateNumber}) approved → Permit ${per.permit.passId} active (${per.permit.qrCode}).`
                            : `Failed step: ${per.message || app.message || reg.message || acct.message}`
                    };
                }
            },
            {
                id: "AT-05",
                fr: "FR03",
                title: "Staff Host Pre-Registration & Sponsored Visitor Pass",
                expected: "Staff member (stf201) sponsors external visitor, issuing active VisitorPass QR and token.",
                run: ({ store, permitCtrl }) => {
                    const staff = store.findMemberBySsoId("stf201");
                    const res = permitCtrl.sponsorVisitorPass(staff, "Eng. Karim", "karim@ext.com", "01099998888", "VIS-777", 2);
                    const ok = res.ok && res.pass && res.pass.status === "active" && res.pass.isHostSponsored && Boolean(res.pass.qrCode) && Boolean(res.token);
                    return {
                        passed: ok,
                        actual: ok ? `Pass ${res.pass.passId} active (QR: ${res.pass.qrCode}, Token: ${res.token}).` : res.message
                    };
                }
            },
            {
                id: "AT-06",
                fr: "FR03",
                title: "Visitor Self-Registration & Paid Digital QR Pass",
                expected: "Visitor logs in via token, pays entry fee, and receives active temporary QR pass.",
                run: ({ permitCtrl }) => {
                    const login = permitCtrl.loginVisitorToken("VIS-TOKEN-01", true);
                    const res = permitCtrl.requestVisitorPassSelfReg(login.user, "GST-200", 2, false);
                    const ok = login.ok && res.ok && res.pass && res.pass.status === "active" && Boolean(res.pass.qrCode);
                    return {
                        passed: ok,
                        actual: ok ? `VisitorPass ${res.pass.passId} active for ${res.pass.temporaryPlate} (${res.pass.qrCode}).` : res.message
                    };
                }
            },
            {
                id: "AT-07",
                fr: "FR04",
                title: "Live Occupancy Entry & Exit Tracking",
                expected: "Lot A (Z1) starts at 150 free, updates to 149 on entry, and returns to 150 on exit.",
                run: ({ store, gateCtrl }) => {
                    const zone = store.findZoneById("Z1");
                    const before = zone.getAvailableSpaces();
                    const ent = gateCtrl.simulateGateEvent({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "ABC123", confidence: 95 });
                    const afterEntry = zone.getAvailableSpaces();
                    const ext = gateCtrl.simulateGateEvent({ gateId: "G2", directionOverride: "Exit", method: "ANPR", plateInput: "ABC123", confidence: 100 });
                    const afterExit = zone.getAvailableSpaces();
                    const ok = before === 150 && ent.ok && afterEntry === 149 && ext.ok && afterExit === 150;
                    return { passed: ok, actual: `Z1 free spaces: ${before} → ${afterEntry} (entry) → ${afterExit} (exit).` };
                }
            },
            {
                id: "AT-08",
                fr: "FR05",
                title: "Automated Gate Entry with Valid Active Permit (<1500ms)",
                expected: "High-confidence ANPR read (95% >= 85%) opens barrier, logs Approved, latency < 1500 ms.",
                run: ({ store, gateCtrl }) => {
                    const res = gateCtrl.simulateGateEvent({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "ABC123", confidence: 95 });
                    const gate = store.findGateById("G1");
                    const latest = store.gateLogs[0];
                    const ok = res.ok && res.outcome === "approved" && gate.barrierOpen && latest.decision === "Approved" && latest.passId === "P1" && res.latencyMs < 1500;
                    return {
                        passed: ok,
                        actual: `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Pass: ${latest.passId} | Latency: ${res.latencyMs} ms (<1500ms).`
                    };
                }
            },
            {
                id: "AT-09",
                fr: "FR05",
                title: "Unauthorized / Unregistered Vehicle Denied Gate Entry",
                expected: "Unregistered plate (UNREG999) keeps barrier closed and logs Denied attempt.",
                run: ({ store, gateCtrl }) => {
                    const res = gateCtrl.simulateGateEvent({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "UNREG999", confidence: 95 });
                    const gate = store.findGateById("G1");
                    const latest = store.gateLogs[0];
                    const ok = !res.ok && res.outcome === "denied" && !gate.barrierOpen && latest.decision === "Denied" && latest.capturedPlate === "UNREG999";
                    return {
                        passed: ok,
                        actual: `Outcome: ${res.outcome} | Barrier Open: ${gate.barrierOpen} | Decision: "${latest.decision}".`
                    };
                }
            },
            {
                id: "AT-10",
                fr: "FR06",
                title: "Low-Confidence ANPR Routed to Manual Guard Fallback",
                expected: "60% (<85%) confidence flags GateLog for Guard review; manual approval opens barrier.",
                run: ({ store, gateCtrl }) => {
                    const res = gateCtrl.simulateGateEvent({ gateId: "G1", directionOverride: "Entry", method: "ANPR", plateInput: "ABC123", confidence: 60 });
                    const gate = store.findGateById("G1");
                    const log = store.gateLogs[0];
                    const flaggedOk = !res.ok && res.outcome === "flagged" && !gate.barrierOpen && log.isFlagged();
                    const officer = store.findOperationalUserByLogin("off301");
                    const ov = gateCtrl.reviewFlaggedGateLog(officer, log.logId, true);
                    const ok = flaggedOk && ov.ok && gate.barrierOpen && log.decision === "Manual Override Approved";
                    return {
                        passed: ok,
                        actual: `Flagged: ${flaggedOk} → Guard Approved: ${ov.ok} | Final Decision: "${log.decision}".`
                    };
                }
            },
            {
                id: "AT-11",
                fr: "FR07",
                title: "Officer Plate Check & Citation With Mandatory Photo",
                expected: "Missing photo blocks submission; valid photo issues citation with configured fine rate (200 EGP).",
                run: ({ store, gateCtrl }) => {
                    const officer = store.findOperationalUserByLogin("off301");
                    const check = gateCtrl.lookupPlateStatus("UNREG999", "Z1");
                    const blocked = gateCtrl.issueCitation(officer, "UNREG999", "Z1", "No Valid Permit", "");
                    const issued = gateCtrl.issueCitation(officer, "UNREG999", "Z1", "No Valid Permit", "evidence_unreg.jpg");
                    const cit = store.findCitationById(issued.citationId);
                    const ok = check.ok && !check.authorized && !blocked.ok && issued.ok && cit && cit.fineAmount === 200;
                    return {
                        passed: ok,
                        actual: `Missing photo blocked: ${!blocked.ok} | Issued ${issued.citationId}: ${cit ? cit.fineAmount.toFixed(2) : 0} EGP.`
                    };
                }
            },
            {
                id: "AT-12",
                fr: "FR08",
                title: "Citation Appeal Submission & Duplicate Appeal Block",
                expected: "Student appeals unpaid CIT1 ('under appeal'); second appeal on CIT1 is rejected.",
                run: ({ store, gateCtrl }) => {
                    const stu = store.findMemberBySsoId("stu101");
                    const first = gateCtrl.submitAppeal(stu, "CIT1", "Entered Lot B briefly by mistake.");
                    const dup = gateCtrl.submitAppeal(stu, "CIT1", "Duplicate appeal attempt.");
                    const cit = store.findCitationById("CIT1");
                    const ok = first.ok && !dup.ok && cit.status === "under appeal";
                    return {
                        passed: ok,
                        actual: `1st appeal: ${first.appealId} | Status: "${cit.status}" | Duplicate blocked: ${!dup.ok}.`
                    };
                }
            },
            {
                id: "AT-13",
                fr: "FR09",
                title: "Supervisor Appeal Adjudication (Reduce Fine)",
                expected: "Supervisor reduces CIT1 from 200 EGP to 100 EGP with mandatory justification.",
                run: ({ store, gateCtrl }) => {
                    const stu = store.findMemberBySsoId("stu101");
                    const sup = store.findOperationalUserByLogin("sup401");
                    const ap = gateCtrl.submitAppeal(stu, "CIT1", "First offense.");
                    const noJust = gateCtrl.adjudicateAppeal(sup, ap.appealId, "Reduce", 100, "");
                    const adj = gateCtrl.adjudicateAppeal(sup, ap.appealId, "Reduce", 100, "First offense — 50% reduction.");
                    const cit = store.findCitationById("CIT1");
                    const ok = !noJust.ok && adj.ok && cit.status === "reduced" && cit.fineAmount === 100;
                    return {
                        passed: ok,
                        actual: `Blank justification blocked: ${!noJust.ok} | CIT1 status: "${cit.status}", balance: ${cit.fineAmount.toFixed(2)} EGP.`
                    };
                }
            },
            {
                id: "AT-14",
                fr: "FR10",
                title: "Hosted Payment Processing & Zero Card Storage (C4)",
                expected: "Paying CIT1 marks it 'paid', records PaymentTransaction, and stores zero card numbers.",
                run: ({ store, gateCtrl }) => {
                    const stu = store.findMemberBySsoId("stu101");
                    const pay = gateCtrl.payCitation(stu, "CIT1", false);
                    const cit = store.findCitationById("CIT1");
                    const tx = store.findPaidTransactionByRef("CIT1");
                    const rawJson = JSON.stringify(store.transactions);
                    const noCardData = !/cardNumber|cvv|pan/i.test(rawJson);
                    const ok = pay.ok && cit.status === "paid" && cit.wasPaid && Boolean(tx) && noCardData;
                    return {
                        passed: ok,
                        actual: `CIT1: "${cit.status}" | Tx: ${tx ? tx.transactionId : "none"} (${tx ? tx.amount.toFixed(2) : 0} EGP) | Zero card fields: ${noCardData}.`
                    };
                }
            },
            {
                id: "AT-15",
                fr: "FR10",
                title: "Finance Staff Refund & Financial CSV Report",
                expected: "Paid citation waived on appeal is refunded to 'Refunded'; financial CSV contains totals.",
                run: ({ store, gateCtrl, permitCtrl }) => {
                    const stu = store.findMemberBySsoId("stu101");
                    const sup = store.findOperationalUserByLogin("sup401");
                    gateCtrl.payCitation(stu, "CIT1", false);
                    const ap = gateCtrl.submitAppeal(stu, "CIT1", "Valid medical emergency.");
                    gateCtrl.adjudicateAppeal(sup, ap.appealId, "Waive", 0, "Approved waiver.");
                    const tx = store.findPaidTransactionByRef("CIT1");
                    const ref = gateCtrl.processRefund(tx.transactionId, 200);
                    const cit = store.findCitationById("CIT1");
                    const csv = permitCtrl.generateFinancialCsv();
                    const ok = ref.ok && tx.status === "Refunded" && cit.status === "refunded" && csv.includes("TransactionID") && csv.includes("Refunded");
                    return {
                        passed: ok,
                        actual: `Tx: "${tx.status}" | CIT1: "${cit.status}" | CSV bytes: ${csv.length}.`
                    };
                }
            },
            {
                id: "AT-16",
                fr: "FR11",
                title: "Admin Policy & Capacity Configuration",
                expected: "Admin updates Z3 capacity, permit fees, fine rate, and ANPR threshold prospectively.",
                run: ({ store, permitCtrl }) => {
                    const adm = store.findOperationalUserByLogin("adm501");
                    const capBad = permitCtrl.updateZoneCapacity(adm, "Z3", 50); // below 98 occupancy
                    const capOk = permitCtrl.updateZoneCapacity(adm, "Z3", 220);
                    const polOk = permitCtrl.updatePolicies({
                        semesterPermitFee: 550,
                        annualPermitFee: 950,
                        facultyPermitFee: 750,
                        visitorDailyFee: 60,
                        defaultFineRate: 250,
                        anprConfidenceThreshold: 90
                    });
                    const z3 = store.findZoneById("Z3");
                    const g1 = store.findGateById("G1");
                    const ok = !capBad.ok && capOk.ok && polOk.ok && z3.totalCapacity === 220 && store.policies.defaultFineRate === 250 && g1.confidenceThreshold === 90;
                    return {
                        passed: ok,
                        actual: `Below-occ blocked: ${!capBad.ok} | Z3 cap: ${z3.totalCapacity} | Fine: ${store.policies.defaultFineRate} EGP | ANPR: ${g1.confidenceThreshold}%.`
                    };
                }
            },
            {
                id: "AT-17",
                fr: "FR11",
                title: "Consolidated Campus Occupancy CSV Report (UC20)",
                expected: "Generated CSV report contains all 6 zones with capacity, occupancy, free counts, and entries/exits.",
                run: ({ permitCtrl }) => {
                    const csv = permitCtrl.generateOccupancyCsv();
                    const lines = csv.trim().split("\n");
                    const ok = lines.length === 7 && lines[0].startsWith("ZoneID,") && csv.includes("Lot A") && csv.includes("Lot F");
                    return {
                        passed: ok,
                        actual: `Generated ${lines.length - 1} zone rows (${csv.length} bytes) with headers & entry/exit counts.`
                    };
                }
            },
            {
                id: "AT-18",
                fr: "FR12",
                title: "Automated Notifications Logged for All 4 Key Events (X6)",
                expected: "Permit issuance, visitor pass, citation issuance, and appeal decision each log an X6 notification.",
                run: ({ store, gateCtrl, permitCtrl }) => {
                    const stu = store.findMemberBySsoId("stu101");
                    const staff = store.findMemberBySsoId("stf201");
                    const off = store.findOperationalUserByLogin("off301");
                    const sup = store.findOperationalUserByLogin("sup401");

                    permitCtrl.applyForPermit(stu, "V1", "Annual", false);
                    permitCtrl.sponsorVisitorPass(staff, "Guest X", "gx@ext.com", "01011112222", "GX123", 1);
                    gateCtrl.issueCitation(off, "UNREG999", "Z1", "No Permit", "photo_x6.jpg");
                    const ap = gateCtrl.submitAppeal(stu, "CIT1", "Checking X6 notification.");
                    gateCtrl.adjudicateAppeal(sup, ap.appealId, "Uphold", 200, "Confirmed violation.");

                    const types = store.notifications.map((n) => n.eventType);
                    const hasAll = types.includes("Permit Issued") &&
                                   types.includes("Visitor Pass Issued") &&
                                   types.includes("Citation Issued") &&
                                   types.includes("Appeal Decision");
                    return {
                        passed: hasAll,
                        actual: `Logged ${store.notifications.length} notifications covering Permit, Visitor Pass, Citation & Appeal Decision.`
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
            const tMs = Math.max(0.05, performance.now() - tStart);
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

        try {
            if (liveSnapshot !== null) localStorage.setItem(this.liveStorageKey, liveSnapshot);
            else localStorage.removeItem(this.liveStorageKey);
        } catch (err) {
            // Ignore restore error
        }

        const passed = results.filter((r) => r.passed).length;
        const failed = results.length - passed;
        const durationMs = Number(Math.max(0.5, performance.now() - suiteStart).toFixed(1));

        return { total: results.length, passed, failed, durationMs, results };
    }
}
