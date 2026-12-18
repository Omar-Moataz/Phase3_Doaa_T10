/* ============================================================
   SCPMS Controller Layer (MVC + SOLID)
   - GateEnforcementController: Gate Simulator (UC08/UC09), Live Occupancy (FR04),
     Citations & Appeals (FR07-FR09), Polymorphic Payments & Finance (FR10)
   - PermitController: SSO/Token Auth (FR01), Vehicles & Permits (FR02),
     Visitor Passes (FR03), Admin Vehicle Review & Policy Config (FR11)
   ============================================================ */

class GateEnforcementController {
    constructor(store, paymentMethod) {
        this.store = store;
        this.paymentMethod = paymentMethod;
    }

    processPayment(userId, refId, paymentType, amount, simulateFailure = false) {
        const txId = this.store.generateId("TX", this.store.transactions.length + 1);
        const today = this.store.getCurrentDate();
        const paid = this.paymentMethod.pay(amount, simulateFailure);

        if (!paid) {
            this.store.transactions.push(
                new PaymentTransaction(txId, amount, paymentType, "Failed", today, refId, userId, 0)
            );
            this.store.saveAll();
            return { ok: false, txId, message: `Payment declined via ${this.paymentMethod.getMethodName()}.` };
        }

        const tx = new PaymentTransaction(txId, amount, paymentType, "Pending", today, refId, userId, 0);
        tx.processPayment();
        this.store.transactions.push(tx);
        this.store.saveAll();
        return { ok: true, txId, message: `Payment confirmed (${amount.toFixed(2)} EGP) via ${this.paymentMethod.getMethodName()}. Tx: ${txId}` };
    }

    getUserPlates(user) {
        const plates = [];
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

    simulateGateEvent({ gateId, directionOverride, method, plateInput, qrInput, confidence }) {
        this.store.refreshPermitExpirations();
        const gate = this.store.findGateById(gateId);
        if (!gate) return { ok: false, outcome: "denied", message: "Selected gate not found." };

        const zone = this.store.findZoneById(gate.zoneId);
        if (!zone) return { ok: false, outcome: "denied", message: "Associated zone not found." };

        const direction = directionOverride || gate.direction;
        const now = this.store.getCurrentDateTime();
        const today = this.store.getCurrentDate();
        const logId = this.store.generateId("LOG", this.store.gateLogs.length + 1);
        const normalizedPlate = this.store.normalizePlate(plateInput);

        // Offline gate reverts to manual guard operation (Phase 1 NFR2 / C5)
        if (!gate.isOnline) {
            const log = new GateLog(logId, now, normalizedPlate || "OFFLINE", 0, "Pending Guard Review", true, gate.gateId, zone.zoneId, "", direction);
            log.flagForGuardReview();
            this.store.gateLogs.unshift(log);
            this.store.saveAll();
            return {
                ok: false,
                outcome: "flagged",
                plate: log.capturedPlate,
                log,
                message: `Gate ${gate.gateId} is OFFLINE (NFR2/C5). Routed to Gate Guard for manual verification (${logId}).`
            };
        }

        // Exit Flow (UC08)
        if (direction === "Exit") {
            const exitPlate = normalizedPlate || "EXIT-VEHICLE";
            gate.openBarrier();
            zone.recordExit();
            const log = new GateLog(logId, now, exitPlate, 100, "Approved", false, gate.gateId, zone.zoneId, "", "Exit");
            this.store.gateLogs.unshift(log);
            this.store.saveAll();
            return {
                ok: true,
                outcome: "approved",
                plate: exitPlate,
                log,
                message: `EXIT APPROVED at ${gate.gateId}. Barrier opened! ${zone.zoneName} now has ${zone.getAvailableSpaces()} free spaces.`
            };
        }

        // Entry Flow (ANPR or QR) — LSP via AccessPass
        let pass = null;
        let capturedPlate = normalizedPlate;
        const score = Number(confidence);

        if (method === "ANPR") {
            if (!capturedPlate) {
                return { ok: false, outcome: "denied", message: "Please enter a vehicle license plate." };
            }
            if (!gate.verifyPlate(capturedPlate, score)) {
                const log = new GateLog(logId, now, capturedPlate, score, "Pending Guard Review", true, gate.gateId, zone.zoneId, "", "Entry");
                log.flagForGuardReview();
                this.store.gateLogs.unshift(log);
                this.store.saveAll();
                return {
                    ok: false,
                    outcome: "flagged",
                    plate: capturedPlate,
                    log,
                    message: `Low ANPR confidence (${score}% < ${gate.confidenceThreshold}% threshold). Barrier kept CLOSED and flagged for Gate Guard (${logId}).`
                };
            }
            pass = this.store.findActivePassByPlate(capturedPlate, today);
        } else {
            const qr = String(qrInput || "").trim();
            if (!gate.verifyQR(qr)) {
                return { ok: false, outcome: "denied", message: "Please enter a valid QR token." };
            }
            pass = this.store.findActivePassByQR(qr, today);
            capturedPlate = pass ? pass.getAuthorizedPlate() : "UNKNOWN-QR";
        }

        if (!pass) {
            const log = new GateLog(logId, now, capturedPlate, method === "ANPR" ? score : 100, "Denied", false, gate.gateId, zone.zoneId, "", "Entry");
            this.store.gateLogs.unshift(log);
            this.store.saveAll();
            return {
                ok: false,
                outcome: "denied",
                plate: capturedPlate,
                log,
                message: `ACCESS DENIED for ${capturedPlate}: No active permit or visitor pass found. Barrier stays CLOSED.`
            };
        }

        if (zone.isFacultyOnly && !pass.allowsFacultyZone()) {
            const log = new GateLog(logId, now, capturedPlate, method === "ANPR" ? score : 100, "Denied", false, gate.gateId, zone.zoneId, pass.passId, "Entry");
            this.store.gateLogs.unshift(log);
            this.store.saveAll();
            return {
                ok: false,
                outcome: "denied",
                plate: capturedPlate,
                log,
                message: `ACCESS DENIED: Pass ${pass.passId} is not authorized for Faculty-Only ${zone.zoneName}.`
            };
        }

        if (zone.getAvailableSpaces() === 0) {
            const log = new GateLog(logId, now, capturedPlate, method === "ANPR" ? score : 100, "Denied", false, gate.gateId, zone.zoneId, pass.passId, "Entry");
            this.store.gateLogs.unshift(log);
            this.store.saveAll();
            return {
                ok: false,
                outcome: "denied",
                plate: capturedPlate,
                log,
                message: `ACCESS DENIED: ${zone.zoneName} is FULL (0 spaces available).`
            };
        }

        gate.openBarrier();
        zone.recordEntry();
        const log = new GateLog(logId, now, capturedPlate, method === "ANPR" ? score : 100, "Approved", false, gate.gateId, zone.zoneId, pass.passId, "Entry");
        this.store.gateLogs.unshift(log);
        this.store.saveAll();

        return {
            ok: true,
            outcome: "approved",
            plate: capturedPlate,
            log,
            message: `ENTRY APPROVED for ${capturedPlate} (${pass.getPassType()} ${pass.passId}). Barrier opened! ${zone.zoneName} free spaces: ${zone.getAvailableSpaces()}.`
        };
    }

    reviewFlaggedGateLog(officer, logId, approve) {
        const log = this.store.findGateLogById(logId);
        if (!log || !log.isFlagged()) {
            return { ok: false, message: "Flagged gate log not found." };
        }
        const gate = this.store.findGateById(log.gateId);
        const zone = this.store.findZoneById(log.zoneId);

        if (approve) {
            if (gate) gate.openBarrier();
            if (zone) {
                if (log.direction === "Exit") zone.recordExit();
                else zone.recordEntry();
            }
            log.decision = "Manual Override Approved";
        } else {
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
                message: `VIOLATION — Pass ${pass.passId} is NOT authorized for Faculty-Only zone ${zone.zoneId}.`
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
        if (!plate || !violationType.trim()) {
            return { ok: false, message: "License plate and violation type are required." };
        }
        if (!evidenceNote.trim()) {
            return { ok: false, message: "Photographic evidence reference is mandatory (UC11)." };
        }

        const fine = this.store.policies.defaultFineRate;
        const citId = this.store.generateId("CIT", this.store.citations.length + 1);
        const today = this.store.getCurrentDate();

        this.store.citations.unshift(
            new Citation(citId, today, plate, violationType.trim(), fine, "issued (unpaid)", officer.userId, zoneId, evidenceNote.trim(), false, fine)
        );
        this.store.saveAll();

        const v = this.store.findVehicleByPlate(plate);
        const owner = v ? this.store.findUserById(v.ownerId) : null;
        const notification = owner
            ? { recipient: owner.email, text: `Digital Citation ${citId} issued for ${plate} (${violationType}). Fine: ${fine.toFixed(2)} EGP.` }
            : { recipient: plate, text: `Unregistered plate ${plate} cited (${citId}) and flagged for security follow-up.` };

        return { ok: true, message: `Citation ${citId} issued for ${plate} (${fine.toFixed(2)} EGP).`, notification };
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
        return { ok: true, message: `Citation ${c.citationId} paid! (${payRes.message})` };
    }

    submitAppeal(user, citationId, reason) {
        const c = this.store.findCitationById(citationId);
        if (!c) return { ok: false, message: "Citation not found." };
        if (this.store.findAppealByCitationId(citationId)) {
            return { ok: false, message: `Duplicate appeal blocked: Citation ${citationId} already has an appeal.` };
        }
        const today = this.store.getCurrentDate();
        if (!c.canAppeal(today)) {
            return { ok: false, message: `Citation cannot be appealed in status "${c.status}".` };
        }
        if (!reason.trim()) {
            return { ok: false, message: "Please provide a reason and supporting details for your appeal." };
        }

        const aplId = this.store.generateId("APL", this.store.appeals.length + 1);
        this.store.appeals.unshift(new Appeal(aplId, today, reason.trim(), "Pending", "", citationId, ""));
        c.status = "under appeal";
        this.store.saveAll();
        return { ok: true, message: `Appeal ${aplId} submitted for ${citationId}. Status: Pending Review.` };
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

        this.store.saveAll();

        const v = this.store.findVehicleByPlate(c.citedPlate);
        const owner = v ? this.store.findUserById(v.ownerId) : null;
        const recipient = owner ? owner.email : c.citedPlate;
        const refundNote = c.wasPaid && (decision === "Reduce" || decision === "Waive")
            ? " Refund flagged for Finance Staff (UC17)."
            : "";

        return {
            ok: true,
            message: `Appeal ${appealId} resolved (${decision}). Citation ${c.citationId} is now "${c.status}".${refundNote}`,
            notification: {
                recipient,
                text: `Appeal ${appealId} decision: ${decision}. Updated fine: ${c.fineAmount.toFixed(2)} EGP. Note: ${justification.trim()}`
            }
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

        return { ok: false, message: "Invalid University SSO credentials." };
    }

    loginVisitorToken(token) {
        const visitor = this.store.findVisitorByToken(String(token || "").trim());
        if (!visitor || !visitor.isTokenValid(this.store.getCurrentDate())) {
            return { ok: false, message: "Invalid or expired one-time visitor link token (AT-03)." };
        }
        return { ok: true, user: visitor, roleType: "Visitor", message: `One-Time Token Verified: ${visitor.fullName} (Visitor)` };
    }

    registerVehicle(member, rawPlate, vehicleType) {
        const plate = this.store.normalizePlate(rawPlate);
        if (!member.registerVehicle(plate, vehicleType)) {
            return { ok: false, message: "Valid plate number and vehicle type are required." };
        }
        if (this.store.findVehicleByPlate(plate)) {
            return { ok: false, message: `Plate ${plate} is already registered.` };
        }
        const vId = this.store.generateId("V", this.store.vehicles.length + 1);
        this.store.vehicles.push(new Vehicle(vId, plate, vehicleType, "pending", member.userId));
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${vId} (${plate}) submitted with status: pending.` };
    }

    resubmitRejectedVehicle(member, vehicleId, rawPlate, vehicleType) {
        const v = this.store.findVehicleById(vehicleId);
        const plate = this.store.normalizePlate(rawPlate);
        if (!v || v.ownerId !== member.userId || v.approvalStatus !== "rejected") {
            return { ok: false, message: "Rejected vehicle not found." };
        }
        if (!plate || !vehicleType) return { ok: false, message: "Plate and vehicle type are required." };
        v.plateNumber = plate;
        v.vehicleType = vehicleType;
        v.updateApprovalStatus("pending");
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} corrected and resubmitted (status: pending).` };
    }

    updateApprovedVehicleStaff(staff, vehicleId, rawPlate, vehicleType) {
        if (staff.memberType !== "Staff") return { ok: false, message: "Only Staff may update approved vehicle records." };
        const v = this.store.findVehicleById(vehicleId);
        const plate = this.store.normalizePlate(rawPlate);
        if (!v || v.ownerId !== staff.userId || v.approvalStatus !== "approved") {
            return { ok: false, message: "Approved vehicle not found." };
        }
        if (!plate || !vehicleType) return { ok: false, message: "Plate and vehicle type are required." };
        v.plateNumber = plate;
        v.vehicleType = vehicleType;
        v.updateApprovalStatus("pending");
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} updated and returned to "pending" for admin re-review.` };
    }

    applyForPermit(member, vehicleId, tier, simulatePaymentFailure = false) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v || v.ownerId !== member.userId || v.approvalStatus !== "approved") {
            return { ok: false, message: "Select an approved vehicle first." };
        }

        const facultyAccess = tier === "Faculty";
        const days = tier === "Semester" ? 120 : 365;
        const today = this.store.getCurrentDate();
        const expiry = this.store.addDaysToDate(today, days);
        const passId = this.store.generateId("P", this.store.passes.length + 1);

        const permit = new ParkingPermit(passId, "", today, expiry, "pending eligibility", tier, facultyAccess, v.vehicleId, member.userId, v.plateNumber);

        // Event 1: Eligibility verification (UC05)
        const eligible = member.applyForPermit(vehicleId, tier) && (!facultyAccess || member.memberType === "Staff");
        if (!eligible) {
            permit.status = "ineligible";
            this.store.passes.push(permit);
            this.store.saveAll();
            return { ok: false, message: "Eligibility check failed (Faculty tier is Staff-only). Permit marked ineligible." };
        }

        permit.status = "pending payment";

        // Event 2: Payment confirmation (UC16)
        const fee = this.store.getPermitFeeForTier(tier);
        const payRes = this.gateController.processPayment(member.userId, passId, "Permit", fee, simulatePaymentFailure);
        if (!payRes.ok) {
            this.store.passes.push(permit);
            this.store.saveAll();
            return { ok: false, message: `Payment failed! Permit ${passId} stays in "pending payment" so you can retry.` };
        }

        permit.status = "active";
        const qr = permit.generateQR();
        this.store.passes.push(permit);
        this.store.saveAll();

        return {
            ok: true,
            message: `Permit ${passId} activated! QR Code: ${qr}`,
            notification: { recipient: member.email, text: `Digital Parking Permit ${passId} (${tier}) is now ACTIVE. QR: ${qr}` }
        };
    }

    retryPendingPermit(member, passId, simulatePaymentFailure = false) {
        const pp = this.store.findPassById(passId);
        if (!(pp instanceof ParkingPermit) || pp.ownerId !== member.userId || pp.status !== "pending payment") {
            return { ok: false, message: "Pending-payment permit not found." };
        }
        const fee = this.store.getPermitFeeForTier(pp.permitTier);
        const payRes = this.gateController.processPayment(member.userId, pp.passId, "Permit", fee, simulatePaymentFailure);
        if (!payRes.ok) return { ok: false, message: "Payment retry failed. Permit remains in pending payment." };

        pp.status = "active";
        const qr = pp.generateQR();
        this.store.saveAll();
        return {
            ok: true,
            message: `Permit ${pp.passId} activated! QR: ${qr}`,
            notification: { recipient: member.email, text: `Permit ${pp.passId} payment confirmed and activated. QR: ${qr}` }
        };
    }

    renewExpiredPermit(member, passId, simulatePaymentFailure = false) {
        this.store.refreshPermitExpirations();
        const pp = this.store.findPassById(passId);
        if (!(pp instanceof ParkingPermit) || pp.ownerId !== member.userId || pp.status !== "expired") {
            return { ok: false, message: "Expired permit not found." };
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
        this.store.saveAll();
        return {
            ok: true,
            message: `Permit ${pp.passId} renewed until ${newExpiry}! New QR: ${qr}`,
            notification: { recipient: member.email, text: `Permit ${pp.passId} renewed until ${newExpiry}. QR: ${qr}` }
        };
    }

    sponsorVisitorPass(staff, name, email, phone, rawPlate, days) {
        if (staff.memberType !== "Staff") return { ok: false, message: "Only Staff may sponsor visitors." };
        const plate = this.store.normalizePlate(rawPlate);
        const dur = Math.max(1, Number(days) || 1);
        if (!name.trim() || !plate) return { ok: false, message: "Visitor name and license plate are required." };

        const visitorZone = this.store.findZoneById("Z3");
        if (visitorZone && visitorZone.getAvailableSpaces() === 0) {
            return { ok: false, message: "Visitor East Lot (Z3) is currently full." };
        }

        const today = this.store.getCurrentDate();
        const expiry = this.store.addDaysToDate(today, dur);
        const visitorId = this.store.generateId("U", this.store.users.length + 1);
        const token = `VIS-TOKEN-${this.store.users.length + 1}`;
        this.store.users.push(new Visitor(visitorId, name.trim(), email.trim() || "guest@example.com", phone.trim() || "N/A", token, expiry));

        const passId = this.store.generateId("VP", this.store.passes.length + 1);
        const vPass = new VisitorPass(passId, "", today, expiry, "pending", plate, false, visitorId, "");
        if (staff.sponsorVisitorPass(passId)) {
            vPass.approveByHost(staff.userId);
        }
        this.store.passes.push(vPass);
        this.store.saveAll();

        return {
            ok: true,
            message: `Sponsored Visitor Pass ${passId} issued! Portal Token: ${token} | QR: ${vPass.qrCode}`,
            notification: { recipient: email.trim() || name, text: `Visitor Pass ${passId} sponsored by ${staff.fullName}. Token: ${token} | QR: ${vPass.qrCode}` }
        };
    }

    requestVisitorPassSelfReg(visitor, rawPlate, days, simulatePaymentFailure = false) {
        const plate = this.store.normalizePlate(rawPlate);
        const dur = Math.max(1, Number(days) || 1);
        if (!visitor.requestPass(plate)) return { ok: false, message: "Please enter a valid license plate." };

        const visitorZone = this.store.findZoneById("Z3");
        if (visitorZone && visitorZone.getAvailableSpaces() === 0) {
            return { ok: false, message: "Visitor parking quota is full today." };
        }

        const today = this.store.getCurrentDate();
        const expiry = this.store.addDaysToDate(today, dur);
        const passId = this.store.generateId("VP", this.store.passes.length + 1);
        const fee = this.store.policies.visitorDailyFee * dur;

        const payRes = this.gateController.processPayment(visitor.userId, passId, "VisitorPass", fee, simulatePaymentFailure);
        if (!payRes.ok) return { ok: false, message: "Payment declined. No visitor pass was issued." };

        const vPass = new VisitorPass(passId, "", today, expiry, "active", plate, false, visitor.userId, "");
        const qr = vPass.generateQR();
        this.store.passes.push(vPass);
        this.store.saveAll();

        return {
            ok: true,
            message: `Visitor Pass ${passId} is ACTIVE until ${expiry}! QR: ${qr}`,
            notification: { recipient: visitor.email, text: `Your Visitor Pass ${passId} is active until ${expiry}. QR: ${qr}` }
        };
    }

    // Admin workflows (UC03, FR11)
    openVehicleForReview(vehicleId) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v || v.approvalStatus !== "pending") return { ok: false, message: "Pending vehicle not found." };
        v.updateApprovalStatus("under review");
        this.store.saveAll();
        return { ok: true, message: `Vehicle ${v.vehicleId} (${v.plateNumber}) moved: pending → under review.` };
    }

    decideVehicleApproval(admin, vehicleId, approve) {
        const v = this.store.findVehicleById(vehicleId);
        if (!v || (v.approvalStatus !== "pending" && v.approvalStatus !== "under review")) {
            return { ok: false, message: "Vehicle not eligible for review." };
        }
        admin.approveVehicle(vehicleId, approve);
        v.updateApprovalStatus(approve ? "approved" : "rejected");
        this.store.saveAll();

        const owner = this.store.findUserById(v.ownerId);
        return {
            ok: true,
            message: `Vehicle ${v.vehicleId} (${v.plateNumber}) marked "${v.approvalStatus}".`,
            notification: owner ? { recipient: owner.email, text: `Your vehicle ${v.plateNumber} registration was ${v.approvalStatus}.` } : null
        };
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
        return { ok: true, message: "Parking policies & ANPR threshold updated prospectively across all gates." };
    }

    toggleGateOnline(gateId) {
        const g = this.store.findGateById(gateId);
        if (!g) return { ok: false, message: "Gate not found." };
        g.setOnline(!g.isOnline);
        this.store.saveAll();
        return { ok: true, message: `Gate ${g.gateId} is now ${g.isOnline ? "ONLINE" : "OFFLINE (Manual Guard Fallback)"}.` };
    }

    toggleMemberSisStatus(ssoId) {
        const m = this.store.findMemberBySsoId(ssoId);
        if (!m) return { ok: false, message: "University member not found." };
        m.isActive = !m.isActive;
        if (!m.isActive) {
            this.store.deactivateMemberPermits(m.userId);
            this.store.saveAll();
            return {
                ok: true,
                message: `${m.fullName} marked INACTIVE in SIS/HR. All active permits deactivated.`,
                notification: { recipient: m.email, text: "Your university status changed to inactive; active parking permits have been deactivated." }
            };
        }
        this.store.saveAll();
        return { ok: true, message: `${m.fullName} marked ACTIVE in SIS/HR.` };
    }
}
