/* ============================================================
   SCPMS Controller Layer (MVC + SOLID)
   Covers UC01-UC20, FR01-FR12, NFR1-NFR6 & All 3 State Machines
   - GateEnforcementController: Gates (UC08/UC09), Occupancy (FR04/UC10),
     Citations & Appeals (UC11-UC15), Payments & Refunds (UC16-UC17),
     NFR1 Peak Load Benchmark (500 tx)
   - PermitController: Dynamic Account Creation & Auth (UC01),
     Vehicle & Permit Lifecycles (UC02-UC05), Visitor Passes (UC06-UC07),
     Notifications (UC18), Policies & Reports (UC19-UC20), PDPL (NFR6)
   ============================================================ */

class GateEnforcementController {
    constructor(store, paymentMethod) {
        this.store = store;
        this.paymentMethod = paymentMethod;
    }

    processPayment(userId, refId, paymentType, amount, simulateFailure = false) {
        const txId = this.store.generateId("TX", this.store.transactions, "transactionId");
        const today = this.store.getCurrentDate();
        const paid = this.paymentMethod.pay(amount, simulateFailure);

        if (!paid) {
            this.store.transactions.unshift(
                new PaymentTransaction(txId, amount, paymentType, "Failed", today, refId, userId, 0)
            );
            this.store.saveAll();
            return { ok: false, txId, message: `Payment declined via ${this.paymentMethod.getMethodName()}.` };
        }

        const tx = new PaymentTransaction(txId, amount, paymentType, "Pending", today, refId, userId, 0);
        tx.processPayment();
        this.store.transactions.unshift(tx);
        this.store.saveAll();
        return {
            ok: true,
            txId,
            message: `Payment confirmed (${Number(amount).toFixed(2)} EGP) via ${this.paymentMethod.getMethodName()}. Tx: ${txId}`
        };
    }

    getUserPlates(user) {
        const plates = [];
        if (!user) return plates;
        this.store.vehicles.forEach((v) => {
            if (v.ownerId === user.userId) plates.push(v.plateNumber);
        });
        this.store.passes.forEach((p) => {
            if (p instanceof VisitorPass && p.visitorId === user.userId) {
                plates.push(p.temporaryPlate);
            }
        });
        return plates;
    }

    simulateGateEvent({ gateId, directionOverride, method, plateInput, qrInput, confidence, offlineOverride = false, skipSave = false }) {
        const t0 = performance.now();
        this.store.refreshPermitExpirations();
        const gate = this.store.findGateById(gateId);
        if (!gate) {
            return { ok: false, outcome: "denied", latencyMs: 0, message: "Selected gate not found." };
        }

        const zone = this.store.findZoneById(gate.zoneId);
        if (!zone) {
            return { ok: false, outcome: "denied", latencyMs: 0, message: "Associated zone not found." };
        }

        const direction = directionOverride || gate.direction;
        const mode = method === "QR" ? "QR" : "ANPR";
        const now = this.store.getCurrentDateTime();
        const today = this.store.getCurrentDate();
        const logId = this.store.generateId("LOG", this.store.gateLogs, "logId");
        const normalizedPlate = this.store.normalizePlate(plateInput);

        const finish = (payload) => {
            const latencyMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
            if (payload.log) payload.log.latencyMs = latencyMs;
            if (!skipSave) this.store.saveAll();
            return { ...payload, latencyMs, gateId: gate.gateId, zoneId: zone.zoneId, direction, mode };
        };

        // Offline gate reverts safely to manual guard operation (NFR2 / Constraint C5)
        if (!gate.isOnline || offlineOverride) {
            gate.closeBarrier();
            const log = new GateLog(logId, now, normalizedPlate || "OFFLINE", 0, "Pending Guard Review", true, gate.gateId, zone.zoneId, "", direction, 0, mode);
            log.flagForGuardReview();
            this.store.gateLogs.unshift(log);
            return finish({
                ok: false,
                outcome: "flagged",
                plate: log.capturedPlate,
                log,
                message: `Gate ${gate.gateId} is OFFLINE (NFR2/C5). Routed to Gate Guard for manual verification (${logId}).`
            });
        }

        // Exit Flow (UC08)
        if (direction === "Exit") {
            const exitPlate = normalizedPlate || "EXITVEH";
            gate.openBarrier();
            zone.recordExit(now);
            const log = new GateLog(logId, now, exitPlate, 100, "Exit Granted", false, gate.gateId, zone.zoneId, "", "Exit", 0, mode);
            this.store.gateLogs.unshift(log);
            return finish({
                ok: true,
                outcome: "approved",
                plate: exitPlate,
                log,
                message: `EXIT GRANTED at ${gate.gateId}. Barrier opened. ${zone.zoneName} free spaces: ${zone.getAvailableSpaces()} / ${zone.totalCapacity}.`
            });
        }

        // Entry Flow (ANPR or QR) — LSP via AccessPass
        let pass = null;
        let capturedPlate = normalizedPlate;
        const score = mode === "ANPR" ? Number(confidence) : 100;

        if (mode === "ANPR") {
            if (!capturedPlate) {
                return finish({ ok: false, outcome: "denied", plate: "", message: "Please enter a vehicle license plate." });
            }
            if (!gate.verifyPlate(capturedPlate, score)) {
                gate.closeBarrier();
                const log = new GateLog(logId, now, capturedPlate, score, "Pending Guard Review", true, gate.gateId, zone.zoneId, "", "Entry", 0, mode);
                log.flagForGuardReview();
                this.store.gateLogs.unshift(log);
                return finish({
                    ok: false,
                    outcome: "flagged",
                    plate: capturedPlate,
                    log,
                    message: `Low ANPR confidence (${score}% < ${gate.confidenceThreshold}% threshold). Barrier kept CLOSED and routed to Gate Guard (${logId}).`
                });
            }
            pass = this.store.findActivePassByPlate(capturedPlate, today);
        } else {
            const qr = String(qrInput || "").trim();
            if (!gate.verifyQR(qr)) {
                return finish({ ok: false, outcome: "denied", plate: "", message: "Please enter a valid QR token." });
            }
            pass = this.store.findActivePassByQR(qr, today);
            capturedPlate = pass ? pass.getAuthorizedPlate() : "UNKNOWNQR";
        }

        if (!pass) {
            gate.closeBarrier();
            const log = new GateLog(logId, now, capturedPlate, score, "Denied", false, gate.gateId, zone.zoneId, "", "Entry", 0, mode);
            this.store.gateLogs.unshift(log);
            return finish({
                ok: false,
                outcome: "denied",
                plate: capturedPlate,
                log,
                message: `ACCESS DENIED — NO PERMIT for ${capturedPlate}. Barrier stays CLOSED.`
            });
        }

        if (zone.isFacultyOnly && !pass.allowsFacultyZone()) {
            gate.closeBarrier();
            const log = new GateLog(logId, now, capturedPlate, score, "Denied", false, gate.gateId, zone.zoneId, pass.passId, "Entry", 0, mode);
            this.store.gateLogs.unshift(log);
            return finish({
                ok: false,
                outcome: "denied",
                plate: capturedPlate,
                log,
                message: `ACCESS DENIED: Pass ${pass.passId} is not authorized for ${zone.zoneName} (${zone.accessLabel}).`
            });
        }

        if (zone.getAvailableSpaces() === 0) {
            gate.closeBarrier();
            const log = new GateLog(logId, now, capturedPlate, score, "Denied", false, gate.gateId, zone.zoneId, pass.passId, "Entry", 0, mode);
            this.store.gateLogs.unshift(log);
            return finish({
                ok: false,
                outcome: "denied",
                plate: capturedPlate,
                log,
                message: `ACCESS DENIED: ${zone.zoneName} is FULL (0 spaces available).`
            });
        }

        gate.openBarrier();
        zone.recordEntry(now);
        const log = new GateLog(logId, now, capturedPlate, score, "Approved", false, gate.gateId, zone.zoneId, pass.passId, "Entry", 0, mode);
        this.store.gateLogs.unshift(log);

        return finish({
            ok: true,
            outcome: "approved",
            plate: capturedPlate,
            log,
            message: `ACCESS GRANTED — BARRIER OPEN for ${capturedPlate} (${pass.getPassType()} ${pass.passId}). ${zone.zoneName} free spaces: ${zone.getAvailableSpaces()} / ${zone.totalCapacity}.`
        });
    }

    // NFR1: Synchronous peak-load benchmark simulating 500 gate validations without modifying live state
    runPeakLoadBenchmark(count = 500) {
        const savedLogs = this.store.gateLogs.slice();
        const savedZones = this.store.zones.map((z) => ({ id: z.zoneId, occ: z.currentOccupancy, upd: z.lastUpdatedAt }));
        const savedGates = this.store.gates.map((g) => ({ id: g.gateId, open: g.barrierOpen }));

        const latencies = [];
        const totalStart = performance.now();
        for (let i = 0; i < count; i++) {
            const isExit = i % 2 === 1;
            const res = this.simulateGateEvent({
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
        this.store.gateLogs = savedLogs;
        savedZones.forEach((sz) => {
            const z = this.store.findZoneById(sz.id);
            if (z) {
                z.currentOccupancy = sz.occ;
                z.lastUpdatedAt = sz.upd;
            }
        });
        savedGates.forEach((sg) => {
            const g = this.store.findGateById(sg.id);
            if (g) g.barrierOpen = sg.open;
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
            testedAt: this.store.getCurrentDateTime()
        };
    }

    reviewFlaggedGateLog(officer, logId, approve) {
        const log = this.store.findGateLogById(logId);
        if (!log || !log.isFlagged()) {
            return { ok: false, message: "Flagged gate log not found." };
        }
        const gate = this.store.findGateById(log.gateId);
        const zone = this.store.findZoneById(log.zoneId);
        const now = this.store.getCurrentDateTime();

        if (approve) {
            if (gate) gate.openBarrier();
            if (zone) {
                if (log.direction === "Exit") zone.recordExit(now);
                else zone.recordEntry(now);
            }
            log.decision = "Manual Override Approved";
        } else {
            if (gate) gate.closeBarrier();
            log.decision = "Manual Override Denied";
        }
        log.flaggedForReview = false;
        this.store.saveAll();
        return {
            ok: true,
            message: `${officer.fullName}: ${log.logId} (${log.capturedPlate}) marked "${log.decision}".`
        };
    }

    lookupPlateStatus(rawPlate, zoneId) {
        this.store.refreshPermitExpirations();
        const plate = this.store.normalizePlate(rawPlate);
        if (!plate) return { ok: false, message: "Enter a plate number to check." };
        const zone = this.store.findZoneById(zoneId);
        const today = this.store.getCurrentDate();
        const pass = this.store.findActivePassByPlate(plate, today);

        if (pass && (!zone || !zone.isFacultyOnly || pass.allowsFacultyZone())) {
            return {
                ok: true,
                authorized: true,
                plate,
                pass,
                message: `AUTHORIZED — Active ${pass.getPassType()} (${pass.passId}) valid until ${pass.validUntil}.`
            };
        }
        if (pass && zone && zone.isFacultyOnly && !pass.allowsFacultyZone()) {
            return {
                ok: true,
                authorized: false,
                plate,
                pass,
                message: `VIOLATION — Pass ${pass.passId} is NOT authorized for ${zone.zoneName} (${zone.accessLabel}).`
            };
        }
        return {
            ok: true,
            authorized: false,
            plate,
            pass: null,
            message: `VIOLATION — No valid active permit or visitor pass found for plate ${plate}.`
        };
    }

    issueCitation(officer, rawPlate, zoneId, violationType, evidenceNote) {
        const plate = this.store.normalizePlate(rawPlate);
        if (!plate || !String(violationType || "").trim()) {
            return { ok: false, message: "License plate and violation type are required." };
        }
        if (!String(evidenceNote || "").trim()) {
            return { ok: false, message: "Photographic evidence reference is mandatory before issuing a citation (UC11)." };
        }

        const fine = this.store.policies.defaultFineRate;
        const citId = this.store.generateId("CIT", this.store.citations, "citationId");
        const today = this.store.getCurrentDate();

        this.store.citations.unshift(
            new Citation(citId, today, plate, violationType.trim(), fine, "issued (unpaid)", officer.userId, zoneId, evidenceNote.trim(), false, fine)
        );

        const v = this.store.findVehicleByPlate(plate);
        const owner = v ? this.store.findUserById(v.ownerId) : null;
        const recipient = owner ? owner.email : `UNREGISTERED:${plate}`;
        const noteText = `Digital Citation ${citId} issued for ${plate} (${violationType.trim()}). Fine: ${fine.toFixed(2)} EGP. Evidence: ${evidenceNote.trim()}`;
        const notif = this.store.logNotification("Email/SMS", recipient, "Citation Issued", noteText);

        this.store.saveAll();
        return { ok: true, citationId: citId, message: `Citation ${citId} issued for ${plate} (${fine.toFixed(2)} EGP).`, notification: notif };
    }

    payCitation(user, citationId, simulateFailure = false) {
        const c = this.store.findCitationById(citationId);
        if (!c) return { ok: false, message: "Citation not found." };
        if (c.status !== "issued (unpaid)" && !(c.status === "reduced" && !c.wasPaid)) {
            return { ok: false, message: `Citation cannot be paid in status "${c.status}".` };
        }
        const payRes = this.processPayment(user.userId, c.citationId, "Fine", c.fineAmount, simulateFailure);
        if (!payRes.ok) return payRes;

        c.markAsPaid();
        this.store.saveAll();
        return { ok: true, message: `Citation ${c.citationId} marked Paid. (${payRes.message})` };
    }

    submitAppeal(user, citationId, reason) {
        const c = this.store.findCitationById(citationId);
        if (!c) return { ok: false, message: "Citation not found." };
        if (this.store.findAppealByCitationId(citationId)) {
            return { ok: false, message: `Duplicate appeal blocked: Citation ${citationId} already has an appeal (AT-12).` };
        }
        const today = this.store.getCurrentDate();
        if (!c.canAppeal(today)) {
            return { ok: false, message: `Citation cannot be appealed in status "${c.status}".` };
        }
        if (!String(reason || "").trim()) {
            return { ok: false, message: "Please provide a reason and supporting details for your appeal." };
        }

        const aplId = this.store.generateId("APL", this.store.appeals, "appealId");
        this.store.appeals.unshift(new Appeal(aplId, today, reason.trim(), "Pending", "", citationId, ""));
        c.status = "under appeal";
        this.store.saveAll();
        return { ok: true, appealId: aplId, message: `Appeal ${aplId} submitted for ${citationId}. Status: Pending Review.` };
    }

    adjudicateAppeal(supervisor, appealId, decision, reducedAmount, justification) {
        const appeal = this.store.findAppealById(appealId);
        if (!appeal || !appeal.isPending()) return { ok: false, message: "Pending appeal not found." };
        const c = this.store.findCitationById(appeal.citationId);
        if (!c) return { ok: false, message: "Linked citation not found." };
        if (!justification || !justification.trim()) {
            return { ok: false, message: "Mandatory justification is required to finalize an appeal (UC15)." };
        }

        let finalFine = c.fineAmount;
        if (decision === "Reduce") {
            const num = Number(reducedAmount);
            if (Number.isNaN(num) || num < 0 || num >= c.fineAmount) {
                return { ok: false, message: "Reduced amount must be >= 0 and less than the current fine." };
            }
            finalFine = num;
        } else if (decision === "Waive") {
            finalFine = 0;
        }

        supervisor.reviewAppeal(appealId, decision, finalFine);
        appeal.recordDecision(decision, justification.trim());
        appeal.reviewerId = supervisor.userId;

        if (decision === "Uphold") {
            c.status = c.wasPaid ? "paid" : "issued (unpaid)";
        } else if (decision === "Reduce") {
            c.adjustFine(finalFine);
            c.status = "reduced";
        } else if (decision === "Waive") {
            c.adjustFine(0);
            c.status = "waived";
        }

        const v = this.store.findVehicleByPlate(c.citedPlate);
        const owner = v ? this.store.findUserById(v.ownerId) : null;
        const recipient = owner ? owner.email : c.citedPlate;
        const refundNote = c.wasPaid && (decision === "Reduce" || decision === "Waive")
            ? " Refund flagged for Finance Staff (UC17)."
            : "";
        const notif = this.store.logNotification(
            "Email/SMS",
            recipient,
            "Appeal Decision",
            `Appeal ${appealId} resolved: ${decision}. Updated fine for ${c.citationId}: ${c.fineAmount.toFixed(2)} EGP. Note: ${justification.trim()}`
        );

        this.store.saveAll();
        return {
            ok: true,
            message: `Appeal ${appealId} resolved (${decision}). Citation ${c.citationId} is now "${c.status}".${refundNote}`,
            notification: notif
        };
    }

    processRefund(txId, refundAmount) {
        const tx = this.store.findTransactionById(txId);
        if (!tx) return { ok: false, message: "Transaction not found." };
        const amt = Number(refundAmount);
        if (!tx.refund(amt)) {
            return { ok: false, message: "Refund failed: invalid amount or transaction is not refundable." };
        }

        const c = this.store.findCitationById(tx.referenceId);
        if (c && c.wasPaid && (c.status === "reduced" || c.status === "waived")) {
            c.status = "refunded";
        }

        this.store.saveAll();
        return {
            ok: true,
            message: `Refund of ${amt.toFixed(2)} EGP processed for ${tx.transactionId}. Status: ${tx.status}.`
        };
    }

    getFinancialSummary() {
        let totalRev = 0, totalRef = 0, permitRev = 0, visitorRev = 0, fineRev = 0, paidCount = 0, refundCount = 0;
        this.store.transactions.forEach((t) => {
            if (t.status === "Paid" || t.status === "Refunded" || t.status === "Partially Refunded") {
                totalRev += t.amount;
                paidCount += 1;
                if (t.paymentType === "Permit") permitRev += t.amount;
                else if (t.paymentType === "VisitorPass") visitorRev += t.amount;
                else if (t.paymentType === "Fine") fineRev += t.amount;
            }
            if (t.refundedAmount > 0) {
                totalRef += t.refundedAmount;
                refundCount += 1;
            }
        });
        return { totalRev, totalRef, netRev: totalRev - totalRef, permitRev, visitorRev, fineRev, paidCount, refundCount };
    }
}

class PermitController {
    constructor(store, gateController) {
        this.store = store;
        this.gateController = gateController;
    }

    // Dynamic Account Creation for all 7 roles (UC01 / FR01 / NFR5)
    createAccount({ role, fullName, email, phoneNumber, loginId, department, shift, adminLevel, assignedZone }) {
        const name = String(fullName || "").trim();
        const mail = String(email || "").trim();
        const phone = String(phoneNumber || "").trim() || "01000000000";
        const id = String(loginId || "").trim();

        if (!name || !mail) {
            return { ok: false, message: "Full name and email address are required." };
        }

        if (role !== "Visitor") {
            if (!id) return { ok: false, message: "SSO / Login ID is required for university accounts." };
            const dup = this.store.findMemberBySsoId(id) ||
                        this.store.findFinanceBySsoId(id) ||
                        this.store.findOperationalUserByLogin(id);
            if (dup) {
                return { ok: false, message: `Account ID "${id}" already exists. Choose a different ID.` };
            }
        }

        const today = this.store.getCurrentDate();
        let createdUser = null;
        let credential = id;

        if (role === "Student" || role === "Staff") {
            const uid = this.store.generateId("U", this.store.users, "userId");
            createdUser = new UniversityMember(uid, name, mail, phone, id, role, String(department || "").trim() || "General Faculty", true);
            this.store.users.push(createdUser);
        } else if (role === "Visitor") {
            const uid = this.store.generateId("U", this.store.users, "userId");
            const token = `VIS-${Math.floor(1000 + Math.random() * 9000)}-${this.store.users.length + 1}`;
            const expiry = this.store.addDaysToDate(today, 7);
            createdUser = new Visitor(uid, name, mail, phone, token, expiry, false);
            this.store.users.push(createdUser);
            credential = token;
            this.store.logNotification("Email/SMS", mail, "Visitor Link Issued", `One-time visitor token issued: ${token} (valid until ${expiry}).`);
        } else if (role === "EnforcementOfficer") {
            const uid = this.store.generateId("U", this.store.users, "userId");
            createdUser = new EnforcementOfficer(uid, name, mail, phone, id, assignedZone || "Z1");
            this.store.users.push(createdUser);
        } else if (role === "SecuritySupervisor") {
            const uid = this.store.generateId("U", this.store.users, "userId");
            createdUser = new SecuritySupervisor(uid, name, mail, phone, shift || "Morning");
            createdUser.ssoId = id;
            this.store.users.push(createdUser);
        } else if (role === "ParkingAdministrator") {
            const uid = this.store.generateId("U", this.store.users, "userId");
            createdUser = new ParkingAdministrator(uid, name, mail, phone, adminLevel || "Standard");
            createdUser.ssoId = id;
            this.store.users.push(createdUser);
        } else if (role === "FinanceStaff") {
            const aid = this.store.generateId("F", this.store.financeAccounts, "accountId");
            createdUser = { accountId: aid, ssoId: id, fullName: name, email: mail, phoneNumber: phone, isActive: true };
            this.store.financeAccounts.push(createdUser);
        } else {
            return { ok: false, message: "Unsupported account role." };
        }

        this.store.saveAll();
        return {
            ok: true,
            user: createdUser,
            roleType: role,
            credential,
            message: role === "Visitor"
                ? `Visitor account created for ${name}. Single-use token: ${credential}`
                : `${role} account created for ${name}. Sign in with SSO ID: ${credential}`
        };
    }

    updateContactInfo(user, email, phone) {
        const mail = String(email || "").trim();
        const ph = String(phone || "").trim();
        if (!mail || !ph) return { ok: false, message: "Email and phone number are required." };
        if (typeof user.updateContactInfo === "function") {
            user.updateContactInfo(mail, ph);
        } else {
            user.email = mail;
            user.phoneNumber = ph;
        }
        this.store.saveAll();
        return { ok: true, message: `Contact information updated (${mail} / ${ph}).` };
    }

    loginSso(ssoId) {
        const id = String(ssoId || "").trim();
        const member = this.store.findMemberBySsoId(id);
        if (member) {
            if (!member.isActiveMember()) {
                this.store.deactivateMemberPermits(member.userId);
                return { ok: false, message: `Access DENIED: Account "${member.fullName}" is INACTIVE in University SIS/HR (AT-02).` };
            }
            return { ok: true, user: member, roleType: member.getRole(), message: `SSO Authenticated: ${member.fullName} (${member.getRole()})` };
        }

        const fa = this.store.findFinanceBySsoId(id);
        if (fa) {
            if (!fa.isActive) return { ok: false, message: "Finance Staff account is inactive." };
            return { ok: true, user: fa, roleType: "FinanceStaff", message: `SSO Authenticated: ${fa.fullName} (FinanceStaff)` };
        }

        const op = this.store.findOperationalUserByLogin(id);
        if (op) {
            return { ok: true, user: op, roleType: op.getRole(), message: `SSO Authenticated: ${op.fullName} (${op.getRole()})` };
        }

        return { ok: false, message: `Invalid University SSO ID "${id}". Check Demo Accounts or create a new account.` };
    }

    loginVisitorToken(token, consumeToken = true) {
        const visitor = this.store.findVisitorByToken(String(token || "").trim());
        const today = this.store.getCurrentDate();
        if (!visitor || !visitor.isTokenValid(today)) {
            if (visitor && visitor.tokenConsumed) {
                return { ok: false, message: "This one-time visitor link has already been used (AT-03). Request a new link." };
            }
            return { ok: false, message: "Invalid or expired one-time visitor link token (AT-03)." };
        }
        if (consumeToken) {
            visitor.tokenConsumed = true;
            this.store.saveAll();
        }
        return { ok: true, user: visitor, roleType: "Visitor", message: `One-Time Token Verified: ${visitor.fullName} (Visitor)` };
    }

    // Vehicle Lifecycle (UC02, UC03)
    registerVehicle(member, rawPlate, vehicleType, makeModel = "Standard Vehicle") {
        const plate = this.store.normalizePlate(rawPlate);
        if (!member.registerVehicle(plate, vehicleType)) {
            return { ok: false, message: "Valid plate number and vehicle type are required." };
        }
        if (this.store.findVehicleByPlate(plate)) {
            return { ok: false, message: `Plate ${plate} is already registered.` };
        }
        const vId = this.store.generateId("V", this.store.vehicles, "vehicleId");
        const model = String(makeModel || "").trim() || (vehicleType === "Motorcycle" ? "Standard Motorcycle" : "Sedan");
        const v = new Vehicle(vId, plate, vehicleType, "pending", member.userId, model, "");
        this.store.vehicles.push(v);
        this.store.saveAll();
        return { ok: true, vehicle: v, message: `Vehicle ${vId} (${plate}) submitted with status: pending.` };
    }

    resubmitRejectedVehicle(member, vehicleId, rawPlate, vehicleType, makeModel = "") {
        const v = this.store.findVehicleById(vehicleId);
        const plate = this.store.normalizePlate(rawPlate);
        if (!v || v.ownerId !== member.userId || v.approvalStatus !== "rejected") {
            return { ok: false, message: "Rejected vehicle not found." };
        }
        if (!plate || !vehicleType) return { ok: false, message: "Plate and vehicle type are required." };
        v.plateNumber = plate;
        v.vehicleType = vehicleType;
        if (makeModel.trim()) v.makeModel = makeModel.trim();
        v.updateApprovalStatus("pending");
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} (${plate}) corrected and resubmitted (status: pending).` };
    }

    updateApprovedVehicle(member, vehicleId, rawPlate, vehicleType, makeModel = "") {
        const v = this.store.findVehicleById(vehicleId);
        const plate = this.store.normalizePlate(rawPlate);
        if (!v || v.ownerId !== member.userId || v.approvalStatus !== "approved") {
            return { ok: false, message: "Approved vehicle not found." };
        }
        if (!plate || !vehicleType) return { ok: false, message: "Plate and vehicle type are required." };
        v.plateNumber = plate;
        v.vehicleType = vehicleType;
        if (makeModel.trim()) v.makeModel = makeModel.trim();
        v.updateApprovalStatus("pending");
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} updated and reset to "pending" for admin re-approval.` };
    }

    // Permit Lifecycle (UC04, UC05, UC16)
    applyForPermit(member, vehicleId, tier, simulatePaymentFailure = false) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v || v.ownerId !== member.userId || v.approvalStatus !== "approved") {
            return { ok: false, message: "Select an approved vehicle first (UC04 precondition)." };
        }

        const facultyAccess = tier === "Faculty";
        const days = tier === "Semester" ? 120 : 365;
        const today = this.store.getCurrentDate();
        const expiry = this.store.addDaysToDate(today, days);
        const passId = this.store.generateId("P", this.store.passes, "passId");

        const permit = new ParkingPermit(passId, "", today, expiry, "pending eligibility", tier, facultyAccess, v.vehicleId, member.userId, v.plateNumber);

        // Event 1: Eligibility verification (UC05)
        const eligible = member.applyForPermit(vehicleId, tier) && (!facultyAccess || member.memberType === "Staff");
        if (!eligible) {
            permit.status = "ineligible";
            this.store.passes.push(permit);
            this.store.saveAll();
            return { ok: false, permit, message: "Eligibility check failed: Faculty-tier permits require Staff status (UC05)." };
        }

        permit.status = "pending payment";

        // Event 2: Payment confirmation via hosted PCI-DSS gateway (UC16 / C4)
        const fee = this.store.getPermitFeeForTier(tier);
        const payRes = this.gateController.processPayment(member.userId, passId, "Permit", fee, simulatePaymentFailure);
        if (!payRes.ok) {
            this.store.passes.push(permit);
            this.store.saveAll();
            return { ok: false, permit, message: `Payment declined. Permit ${passId} stays in "pending payment" so you can retry or cancel.` };
        }

        permit.status = "active";
        const qr = permit.generateQR();
        this.store.passes.push(permit);

        const notif = this.store.logNotification(
            "Email/SMS",
            member.email,
            "Permit Issued",
            `Digital Parking Permit ${passId} (${tier}) is ACTIVE for plate ${v.plateNumber} until ${expiry}. QR: ${qr}`
        );

        this.store.saveAll();
        return {
            ok: true,
            permit,
            message: `Permit ${passId} activated until ${expiry}. QR Code: ${qr}`,
            notification: notif
        };
    }

    retryPendingPermit(member, passId, simulatePaymentFailure = false) {
        const pp = this.store.findPassById(passId);
        if (!(pp instanceof ParkingPermit) || pp.ownerId !== member.userId || pp.status !== "pending payment") {
            return { ok: false, message: "Pending-payment permit not found." };
        }
        const fee = this.store.getPermitFeeForTier(pp.permitTier);
        const payRes = this.gateController.processPayment(member.userId, pp.passId, "Permit", fee, simulatePaymentFailure);
        if (!payRes.ok) return { ok: false, message: "Payment retry declined. Permit remains in pending payment." };

        pp.status = "active";
        const qr = pp.generateQR();
        const notif = this.store.logNotification("Email/SMS", member.email, "Permit Issued", `Permit ${pp.passId} payment confirmed and activated. QR: ${qr}`);
        this.store.saveAll();
        return { ok: true, message: `Permit ${pp.passId} activated. QR: ${qr}`, notification: notif };
    }

    cancelPendingPermit(member, passId) {
        const pp = this.store.findPassById(passId);
        if (!(pp instanceof ParkingPermit) || pp.ownerId !== member.userId || pp.status !== "pending payment") {
            return { ok: false, message: "Pending-payment permit not found." };
        }
        pp.status = "cancelled";
        this.store.saveAll();
        return { ok: true, message: `Permit ${pp.passId} moved to "cancelled".` };
    }

    renewExpiredPermit(member, passId, simulatePaymentFailure = false) {
        this.store.refreshPermitExpirations();
        const pp = this.store.findPassById(passId);
        if (!(pp instanceof ParkingPermit) || pp.ownerId !== member.userId || (pp.status !== "expired" && pp.status !== "active")) {
            return { ok: false, message: "Permit not eligible for renewal." };
        }
        const days = pp.permitTier === "Semester" ? 120 : 365;
        const newExpiry = this.store.addDaysToDate(this.store.getCurrentDate(), days);
        pp.renewPermit(newExpiry);

        const fee = this.store.getPermitFeeForTier(pp.permitTier);
        const payRes = this.gateController.processPayment(member.userId, pp.passId, "Permit", fee, simulatePaymentFailure);
        if (!payRes.ok) {
            this.store.saveAll();
            return { ok: false, message: `Renewal payment failed. Permit ${pp.passId} stays in "pending payment".` };
        }

        pp.status = "active";
        const qr = pp.generateQR();
        const notif = this.store.logNotification("Email/SMS", member.email, "Permit Issued", `Permit ${pp.passId} renewed until ${newExpiry}. QR: ${qr}`);
        this.store.saveAll();
        return { ok: true, message: `Permit ${pp.passId} renewed until ${newExpiry}. New QR: ${qr}`, notification: notif };
    }

    // Visitor Passes (UC06, UC07)
    sponsorVisitorPass(staff, name, email, phone, rawPlate, days) {
        if (staff.memberType !== "Staff") return { ok: false, message: "Only Staff may sponsor official visitors (S8)." };
        const plate = this.store.normalizePlate(rawPlate);
        const dur = Math.max(1, Number(days) || 1);
        if (!String(name || "").trim() || !plate) return { ok: false, message: "Visitor name and license plate are required." };

        const visitorZone = this.store.findZoneById("Z6");
        if (visitorZone && visitorZone.getAvailableSpaces() === 0) {
            return { ok: false, message: "Visitor Lot (Z6) is currently full." };
        }

        const today = this.store.getCurrentDate();
        const expiry = this.store.addDaysToDate(today, dur);
        const visitorId = this.store.generateId("U", this.store.users, "userId");
        const token = `VIS-${Math.floor(1000 + Math.random() * 9000)}-${this.store.users.length + 1}`;
        this.store.users.push(new Visitor(visitorId, name.trim(), String(email || "").trim() || "guest@example.com", String(phone || "").trim() || "N/A", token, expiry, false));

        const passId = this.store.generateId("VP", this.store.passes, "passId");
        const vPass = new VisitorPass(passId, "", today, expiry, "pending", plate, false, visitorId, "");
        if (staff.sponsorVisitorPass(passId)) {
            vPass.approveByHost(staff.userId);
        }
        this.store.passes.push(vPass);

        const notif = this.store.logNotification(
            "Email/SMS",
            String(email || "").trim() || name.trim(),
            "Visitor Pass Issued",
            `Visitor Pass ${passId} sponsored by ${staff.fullName} for plate ${plate}. Token: ${token} | QR: ${vPass.qrCode}`
        );

        this.store.saveAll();
        return {
            ok: true,
            pass: vPass,
            token,
            message: `Sponsored Visitor Pass ${passId} issued for ${plate}. Token: ${token} | QR: ${vPass.qrCode}`,
            notification: notif
        };
    }

    requestVisitorPassSelfReg(visitor, rawPlate, days, simulatePaymentFailure = false) {
        const plate = this.store.normalizePlate(rawPlate);
        const dur = Math.max(1, Number(days) || 1);
        if (!visitor.requestPass(plate)) return { ok: false, message: "Please enter a valid license plate." };

        const visitorZone = this.store.findZoneById("Z6");
        if (visitorZone && visitorZone.getAvailableSpaces() === 0) {
            return { ok: false, message: "Visitor parking quota is full today. Please choose another date." };
        }

        const today = this.store.getCurrentDate();
        const expiry = this.store.addDaysToDate(today, dur);
        const passId = this.store.generateId("VP", this.store.passes, "passId");
        const fee = this.store.policies.visitorDailyFee * dur;

        const payRes = this.gateController.processPayment(visitor.userId, passId, "VisitorPass", fee, simulatePaymentFailure);
        if (!payRes.ok) return { ok: false, message: "Payment declined. No visitor pass was issued." };

        const vPass = new VisitorPass(passId, "", today, expiry, "active", plate, false, visitor.userId, "");
        const qr = vPass.generateQR();
        this.store.passes.push(vPass);

        const notif = this.store.logNotification(
            "Email/SMS",
            visitor.email,
            "Visitor Pass Issued",
            `Temporary Visitor Pass ${passId} is active for ${plate} until ${expiry}. QR: ${qr}`
        );

        this.store.saveAll();
        return {
            ok: true,
            pass: vPass,
            message: `Visitor Pass ${passId} is ACTIVE until ${expiry}. QR: ${qr}`,
            notification: notif
        };
    }

    // Admin Workflows (UC03, UC19, UC20, C5, X5)
    openVehicleForReview(vehicleId) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v || v.approvalStatus !== "pending") return { ok: false, message: "Pending vehicle not found." };
        v.updateApprovalStatus("under review");
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} (${v.plateNumber}) moved: pending → under review.` };
    }

    decideVehicleApproval(admin, vehicleId, approve, reason = "") {
        const v = this.store.findVehicleById(vehicleId);
        if (!v || (v.approvalStatus !== "pending" && v.approvalStatus !== "under review")) {
            return { ok: false, message: "Vehicle is not eligible for review." };
        }
        admin.approveVehicle(vehicleId, approve);
        v.updateApprovalStatus(approve ? "approved" : "rejected", approve ? "" : String(reason || "Documentation mismatch").trim());

        const owner = this.store.findUserById(v.ownerId);
        let notif = null;
        if (owner) {
            notif = this.store.logNotification(
                "Email/SMS",
                owner.email,
                "Vehicle Review",
                approve
                    ? `Vehicle ${v.plateNumber} (${v.vehicleId}) was APPROVED. You may now apply for a permit.`
                    : `Vehicle ${v.plateNumber} (${v.vehicleId}) was REJECTED. Reason: ${v.rejectionReason}`
            );
        }

        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} (${v.plateNumber}) marked "${v.approvalStatus}".`, notification: notif };
    }

    updateZoneCapacity(admin, zoneId, newCap) {
        const z = this.store.findZoneById(zoneId);
        const cap = Number(newCap);
        if (!z) return { ok: false, message: "Zone not found." };
        if (Number.isNaN(cap) || cap < 0 || cap < z.currentOccupancy) {
            return { ok: false, message: `Invalid capacity: cannot be below current occupancy (${z.currentOccupancy}).` };
        }
        admin.configureZoneCapacity(zoneId, cap);
        z.setTotalCapacity(cap);
        this.store.saveAll();
        return { ok: true, message: `${z.zoneName} capacity updated to ${cap}.` };
    }

    updatePolicies({ semesterPermitFee, annualPermitFee, facultyPermitFee, visitorDailyFee, defaultFineRate, anprConfidenceThreshold }) {
        const vals = [semesterPermitFee, annualPermitFee, facultyPermitFee, visitorDailyFee, defaultFineRate].map(Number);
        const thresh = Number(anprConfidenceThreshold);
        if (vals.some((v) => Number.isNaN(v) || v < 0)) {
            return { ok: false, message: "Fees and fine rates cannot be negative." };
        }
        if (Number.isNaN(thresh) || thresh < 0 || thresh > 100) {
            return { ok: false, message: "ANPR confidence threshold must be between 0% and 100%." };
        }
        this.store.policies.semesterPermitFee = vals[0];
        this.store.policies.annualPermitFee = vals[1];
        this.store.policies.facultyPermitFee = vals[2];
        this.store.policies.visitorDailyFee = vals[3];
        this.store.policies.defaultFineRate = vals[4];
        this.store.policies.anprConfidenceThreshold = thresh;
        this.store.syncGateThresholds();
        this.store.saveAll();
        return { ok: true, message: "Parking policies & ANPR threshold updated prospectively across all 6 gates." };
    }

    toggleGateOnline(gateId) {
        const g = this.store.findGateById(gateId);
        if (!g) return { ok: false, message: "Gate not found." };
        g.setOnline(!g.isOnline);
        this.store.saveAll();
        return { ok: true, message: `Gate ${g.gateId} is now ${g.isOnline ? "ONLINE" : "OFFLINE (Manual Guard Fallback)"}.` };
    }

    toggleZoneCounterOnline(zoneId) {
        const z = this.store.findZoneById(zoneId);
        if (!z) return { ok: false, message: "Zone not found." };
        z.counterOnline = !z.counterOnline;
        this.store.saveAll();
        return {
            ok: true,
            message: `${z.zoneName} gate counter is now ${z.counterOnline ? "ONLINE (Live)" : "OFFLINE (Estimated — UC10)"}.`
        };
    }

    toggleMemberSisStatus(ssoId) {
        const m = this.store.findMemberBySsoId(ssoId);
        if (!m) return { ok: false, message: "University member not found." };
        m.isActive = !m.isActive;
        let notif = null;
        if (!m.isActive) {
            this.store.deactivateMemberPermits(m.userId);
            notif = this.store.logNotification(
                "Email/SMS",
                m.email,
                "SIS/HR Deactivation",
                "Your university status changed to inactive; active parking permits have been deactivated."
            );
            this.store.saveAll();
            return { ok: true, message: `${m.fullName} marked INACTIVE in SIS/HR. All active permits deactivated.`, notification: notif };
        }
        this.store.saveAll();
        return { ok: true, message: `${m.fullName} marked ACTIVE in SIS/HR.` };
    }

    // UC20: CSV Export Generators
    generateOccupancyCsv() {
        const rows = [["ZoneID", "ZoneName", "Access", "Capacity", "Occupied", "Free", "UtilizationPct", "CounterStatus", "Entries", "Exits"]];
        this.store.zones.forEach((z) => {
            const entries = this.store.gateLogs.filter((l) => l.zoneId === z.zoneId && l.direction === "Entry" && (l.decision === "Approved" || l.decision === "Manual Override Approved")).length;
            const exits = this.store.gateLogs.filter((l) => l.zoneId === z.zoneId && l.direction === "Exit" && (l.decision === "Exit Granted" || l.decision === "Approved" || l.decision === "Manual Override Approved")).length;
            const util = z.totalCapacity ? ((z.currentOccupancy / z.totalCapacity) * 100).toFixed(1) : "0.0";
            rows.push([z.zoneId, `"${z.zoneName}"`, `"${z.accessLabel}"`, z.totalCapacity, z.currentOccupancy, z.getAvailableSpaces(), util, z.counterOnline ? "Live" : "Estimated", entries, exits]);
        });
        return rows.map((r) => r.join(",")).join("\n");
    }

    generateFinancialCsv() {
        const rows = [["TransactionID", "Date", "UserID", "Type", "ReferenceID", "AmountEGP", "RefundedEGP", "Status"]];
        this.store.transactions.forEach((t) => {
            rows.push([t.transactionId, t.paidAt, t.userId, t.paymentType, t.referenceId, t.amount.toFixed(2), t.refundedAmount.toFixed(2), `"${t.status}"`]);
        });
        return rows.map((r) => r.join(",")).join("\n");
    }

    // NFR6: Egyptian PDPL Law No. 151 of 2020 — purge closed visitor records
    purgeClosedVisitorRecords() {
        const today = this.store.getCurrentDate();
        const beforeCount = this.store.users.filter((u) => u instanceof Visitor).length;
        const retainedUsers = [];
        let purgedCount = 0;

        this.store.users.forEach((u) => {
            if (!(u instanceof Visitor)) {
                retainedUsers.push(u);
                return;
            }
            const passes = this.store.passes.filter((p) => p instanceof VisitorPass && p.visitorId === u.userId);
            const hasActivePass = passes.some((p) => p.status === "active" && today <= p.validUntil);
            const plates = passes.map((p) => p.temporaryPlate);
            const hasOpenCitation = this.store.citations.some(
                (c) => plates.includes(c.citedPlate) && (c.status === "issued (unpaid)" || c.status === "under appeal" || (c.status === "reduced" && !c.wasPaid))
            );
            const hasValidToken = u.isTokenValid(today);

            if (!hasActivePass && !hasOpenCitation && !hasValidToken) {
                purgedCount += 1;
            } else {
                retainedUsers.push(u);
            }
        });

        this.store.users = retainedUsers;
        this.store.saveAll();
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
