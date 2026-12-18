/* ============================================================
   SCPMS Model Layer — 16 Domain Classes (Section 11 Class Diagram)
   + CardPayment Strategy (OCP/DIP) + LocalStorageAdapter + DataStore
   ============================================================ */

class User {
    constructor(userId, fullName, email, phoneNumber) {
        this.userId = userId;
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
    }

    updateContactInfo(email, phone) {
        this.email = email;
        this.phoneNumber = phone;
    }

    getRole() {
        return "User";
    }
}

class UniversityMember extends User {
    constructor(userId, fullName, email, phoneNumber, ssoId, memberType, department, isActive) {
        super(userId, fullName, email, phoneNumber);
        this.classType = "UniversityMember";
        this.ssoId = ssoId;
        this.memberType = memberType; // "Student" or "Staff"
        this.department = department;
        this.isActive = isActive;
    }

    registerVehicle(plateNumber, vehicleType) {
        return this.isActive && Boolean(plateNumber) && Boolean(vehicleType);
    }

    applyForPermit(vehicleId, permitTier) {
        return this.isActive && Boolean(vehicleId) && Boolean(permitTier);
    }

    sponsorVisitorPass(passId) {
        return this.isActive && this.memberType === "Staff" && Boolean(passId);
    }

    payFine(citationId) {
        return Boolean(citationId);
    }

    submitAppeal(citationId, reason) {
        return Boolean(citationId) && Boolean(reason);
    }

    isActiveMember() {
        return this.isActive;
    }

    getRole() {
        return this.memberType;
    }
}

class Visitor extends User {
    constructor(userId, fullName, email, phoneNumber, oneTimeToken, tokenExpiresAt) {
        super(userId, fullName, email, phoneNumber);
        this.classType = "Visitor";
        this.oneTimeToken = oneTimeToken;
        this.tokenExpiresAt = tokenExpiresAt;
    }

    requestPass(plateNumber) {
        return Boolean(plateNumber);
    }

    payFine(citationId) {
        return Boolean(citationId);
    }

    submitAppeal(citationId, reason) {
        return Boolean(citationId) && Boolean(reason);
    }

    isTokenValid(currentDate) {
        return Boolean(this.oneTimeToken) && Boolean(this.tokenExpiresAt) && currentDate <= this.tokenExpiresAt;
    }

    getRole() {
        return "Visitor";
    }
}

class EnforcementOfficer extends User {
    constructor(userId, fullName, email, phoneNumber, badgeNumber, assignedZone) {
        super(userId, fullName, email, phoneNumber);
        this.classType = "EnforcementOfficer";
        this.badgeNumber = badgeNumber;
        this.assignedZone = assignedZone;
    }

    issueCitation(plateNumber, violationType) {
        return Boolean(plateNumber) && Boolean(violationType);
    }

    getAssignedZone() {
        return this.assignedZone;
    }

    getRole() {
        return "EnforcementOfficer";
    }
}

class SecuritySupervisor extends User {
    constructor(userId, fullName, email, phoneNumber, shift) {
        super(userId, fullName, email, phoneNumber);
        this.classType = "SecuritySupervisor";
        this.shift = shift;
    }

    reviewAppeal(appealId, decision, adjustedFine) {
        return Boolean(appealId) && Boolean(decision) && adjustedFine >= 0;
    }

    getRole() {
        return "SecuritySupervisor";
    }
}

class ParkingAdministrator extends User {
    constructor(userId, fullName, email, phoneNumber, adminLevel) {
        super(userId, fullName, email, phoneNumber);
        this.classType = "ParkingAdministrator";
        this.adminLevel = adminLevel;
    }

    approveVehicle(vehicleId, approved) {
        return Boolean(vehicleId) && typeof approved === "boolean";
    }

    configureZoneCapacity(zoneId, capacity) {
        return Boolean(zoneId) && capacity >= 0;
    }

    getRole() {
        return "ParkingAdministrator";
    }
}

class Vehicle {
    constructor(vehicleId, plateNumber, vehicleType, approvalStatus, ownerId) {
        this.vehicleId = vehicleId;
        this.plateNumber = plateNumber;
        this.vehicleType = vehicleType;
        this.approvalStatus = approvalStatus; // "pending", "under review", "approved", "rejected"
        this.ownerId = ownerId;
    }

    updateApprovalStatus(status) {
        this.approvalStatus = status;
    }
}

class AccessPass {
    constructor(passId, qrCode, validFrom, validUntil, status) {
        this.passId = passId;
        this.qrCode = qrCode;
        this.validFrom = validFrom;
        this.validUntil = validUntil;
        this.status = status;
    }

    generateQR() {
        this.qrCode = `QR-${this.passId}-${this.validUntil}`;
        return this.qrCode;
    }

    isValidAt(currentDate) {
        if (this.status !== "active") return false;
        return currentDate >= this.validFrom && currentDate <= this.validUntil;
    }

    deactivate() {
        this.status = "deactivated";
    }

    getPassType() {
        return "AccessPass";
    }

    getAuthorizedPlate() {
        return "";
    }

    allowsFacultyZone() {
        return false;
    }
}

class ParkingPermit extends AccessPass {
    constructor(passId, qrCode, validFrom, validUntil, status, permitTier, facultyZoneAccess, vehicleId, ownerId, plateNumber) {
        super(passId, qrCode, validFrom, validUntil, status);
        this.passType = "ParkingPermit";
        this.permitTier = permitTier;
        this.facultyZoneAccess = facultyZoneAccess;
        this.vehicleId = vehicleId;
        this.ownerId = ownerId;
        this.plateNumber = plateNumber;
    }

    renewPermit(newExpiry) {
        if (this.status !== "expired" || !newExpiry) return false;
        this.validUntil = newExpiry;
        this.status = "pending payment";
        return true;
    }

    getPassType() {
        return "ParkingPermit";
    }

    getAuthorizedPlate() {
        return this.plateNumber;
    }

    allowsFacultyZone() {
        return this.facultyZoneAccess;
    }
}

class VisitorPass extends AccessPass {
    constructor(passId, qrCode, validFrom, validUntil, status, temporaryPlate, isHostSponsored, visitorId, sponsorHostId) {
        super(passId, qrCode, validFrom, validUntil, status);
        this.passType = "VisitorPass";
        this.temporaryPlate = temporaryPlate;
        this.isHostSponsored = isHostSponsored;
        this.visitorId = visitorId;
        this.sponsorHostId = sponsorHostId;
    }

    approveByHost(hostId) {
        this.isHostSponsored = true;
        this.sponsorHostId = hostId;
        this.status = "active";
        this.generateQR();
    }

    getPassType() {
        return "VisitorPass";
    }

    getAuthorizedPlate() {
        return this.temporaryPlate;
    }

    allowsFacultyZone() {
        return false;
    }
}

class ParkingZone {
    constructor(zoneId, zoneName, totalCapacity, currentOccupancy, isFacultyOnly) {
        this.zoneId = zoneId;
        this.zoneName = zoneName;
        this.totalCapacity = totalCapacity;
        this.currentOccupancy = currentOccupancy;
        this.isFacultyOnly = isFacultyOnly;
    }

    getAvailableSpaces() {
        return Math.max(0, this.totalCapacity - this.currentOccupancy);
    }

    recordEntry() {
        if (this.currentOccupancy < this.totalCapacity) {
            this.currentOccupancy += 1;
        }
    }

    recordExit() {
        if (this.currentOccupancy > 0) {
            this.currentOccupancy -= 1;
        }
    }

    setTotalCapacity(capacity) {
        if (capacity >= this.currentOccupancy && capacity >= 0) {
            this.totalCapacity = capacity;
        }
    }
}

class Gate {
    constructor(gateId, locationName, direction, isOnline, confidenceThreshold, zoneId) {
        this.gateId = gateId;
        this.locationName = locationName;
        this.direction = direction; // "Entry" or "Exit"
        this.isOnline = isOnline;
        this.confidenceThreshold = confidenceThreshold;
        this.zoneId = zoneId;
        this.barrierOpen = false;
    }

    verifyPlate(plateNumber, confidence) {
        return this.isOnline && Boolean(plateNumber) && confidence >= this.confidenceThreshold;
    }

    verifyQR(qrCode) {
        return this.isOnline && Boolean(qrCode);
    }

    openBarrier() {
        this.barrierOpen = true;
    }

    setOnline(online) {
        this.isOnline = online;
    }
}

class GateLog {
    constructor(logId, timestamp, capturedPlate, confidenceScore, decision, flaggedForReview, gateId, zoneId, passId, direction) {
        this.logId = logId;
        this.timestamp = timestamp;
        this.capturedPlate = capturedPlate;
        this.confidenceScore = confidenceScore;
        this.decision = decision;
        this.flaggedForReview = flaggedForReview;
        this.gateId = gateId;
        this.zoneId = zoneId;
        this.passId = passId;
        this.direction = direction;
    }

    flagForGuardReview() {
        this.flaggedForReview = true;
        this.decision = "Pending Guard Review";
    }

    isFlagged() {
        return this.flaggedForReview;
    }
}

class Citation {
    constructor(citationId, issuedAt, citedPlate, violationType, fineAmount, status, officerId, zoneId, evidenceNote, wasPaid, originalFineAmount) {
        this.citationId = citationId;
        this.issuedAt = issuedAt;
        this.citedPlate = citedPlate;
        this.violationType = violationType;
        this.fineAmount = fineAmount;
        this.status = status; // "issued (unpaid)", "paid", "under appeal", "reduced", "waived", "refunded"
        this.officerId = officerId;
        this.zoneId = zoneId;
        this.evidenceNote = evidenceNote;
        this.wasPaid = wasPaid;
        this.originalFineAmount = originalFineAmount;
    }

    canAppeal(currentDate) {
        if (this.status !== "issued (unpaid)" && this.status !== "paid") return false;
        return Boolean(currentDate) && currentDate >= this.issuedAt;
    }

    adjustFine(newAmount) {
        if (newAmount >= 0) this.fineAmount = newAmount;
    }

    markAsPaid() {
        this.status = "paid";
        this.wasPaid = true;
    }
}

class Appeal {
    constructor(appealId, submittedAt, reason, decision, reviewerJustification, citationId, reviewerId) {
        this.appealId = appealId;
        this.submittedAt = submittedAt;
        this.reason = reason;
        this.decision = decision; // "Pending", "Uphold", "Reduce", "Waive"
        this.reviewerJustification = reviewerJustification;
        this.citationId = citationId;
        this.reviewerId = reviewerId;
    }

    isPending() {
        return this.decision === "Pending";
    }

    recordDecision(decision, justification) {
        this.decision = decision;
        this.reviewerJustification = justification;
    }
}

class PaymentTransaction {
    constructor(transactionId, amount, paymentType, status, paidAt, referenceId, userId, refundedAmount) {
        this.transactionId = transactionId;
        this.amount = amount;
        this.paymentType = paymentType; // "Permit", "VisitorPass", "Fine"
        this.status = status;           // "Pending", "Paid", "Failed", "Refunded", "Partially Refunded"
        this.paidAt = paidAt;
        this.referenceId = referenceId;
        this.userId = userId;
        this.refundedAmount = refundedAmount || 0;
    }

    processPayment() {
        if (this.amount < 0) {
            this.status = "Failed";
            return false;
        }
        this.status = "Paid";
        return true;
    }

    refund(refundAmount) {
        if (this.status !== "Paid" && this.status !== "Partially Refunded") return false;
        if (refundAmount <= 0 || this.refundedAmount + refundAmount > this.amount + 0.001) return false;
        this.refundedAmount += refundAmount;
        if (this.refundedAmount >= this.amount - 0.001) {
            this.refundedAmount = this.amount;
            this.status = "Refunded";
        } else {
            this.status = "Partially Refunded";
        }
        return true;
    }
}

/* --- Payment Strategy (OCP & DIP) --- */
class CardPayment {
    pay(amount, simulateFailure = false) {
        if (simulateFailure || amount < 0) return false;
        return true;
    }

    getMethodName() {
        return "Bank Card (Hosted PCI-DSS Gateway)";
    }
}

/* --- Storage Adapter (DIP: LocalStorage Persistence) --- */
class LocalStorageAdapter {
    constructor(storageKey = "scpms_web_state_v2") {
        this.storageKey = storageKey;
    }

    loadRaw() {
        try {
            const raw = localStorage.getItem(this.storageKey);
            return raw ? JSON.parse(raw) : null;
        } catch (err) {
            return null;
        }
    }

    saveRaw(payload) {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(payload));
        } catch (err) {
            console.warn("LocalStorage save skipped:", err);
        }
    }

    clear() {
        try {
            localStorage.removeItem(this.storageKey);
        } catch (err) {
            console.warn("LocalStorage clear skipped:", err);
        }
    }
}

/* --- DataStore (In-Memory State + Persistence + Seed Data) --- */
class DataStore {
    constructor(storageAdapter) {
        this.storage = storageAdapter;
        this.users = [];
        this.financeAccounts = [];
        this.vehicles = [];
        this.passes = [];
        this.zones = [];
        this.gates = [];
        this.gateLogs = [];
        this.citations = [];
        this.appeals = [];
        this.transactions = [];
        this.policies = {
            semesterPermitFee: 500,
            annualPermitFee: 900,
            facultyPermitFee: 700,
            visitorDailyFee: 50,
            defaultFineRate: 200,
            anprConfidenceThreshold: 85
        };
    }

    normalizePlate(raw) {
        return String(raw || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    }

    getCurrentDate() {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    getCurrentDateTime() {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        return `${this.getCurrentDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    addDaysToDate(dateStr, days) {
        const parts = dateStr.split("-").map(Number);
        const dt = new Date(parts[0], parts[1] - 1, parts[2] + days);
        const pad = (n) => String(n).padStart(2, "0");
        return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    }

    generateId(prefix, nextNum) {
        return `${prefix}${nextNum}`;
    }

    loadAll() {
        const data = this.storage.loadRaw();
        if (!data) {
            this.seedDefaultData();
            this.saveAll();
            return;
        }
        this.policies = data.policies || this.policies;
        this.users = (data.users || []).map((u) => {
            if (u.classType === "UniversityMember") {
                return new UniversityMember(u.userId, u.fullName, u.email, u.phoneNumber, u.ssoId, u.memberType, u.department, u.isActive);
            }
            if (u.classType === "Visitor") {
                return new Visitor(u.userId, u.fullName, u.email, u.phoneNumber, u.oneTimeToken, u.tokenExpiresAt);
            }
            if (u.classType === "EnforcementOfficer") {
                return new EnforcementOfficer(u.userId, u.fullName, u.email, u.phoneNumber, u.badgeNumber, u.assignedZone);
            }
            if (u.classType === "SecuritySupervisor") {
                return new SecuritySupervisor(u.userId, u.fullName, u.email, u.phoneNumber, u.shift);
            }
            return new ParkingAdministrator(u.userId, u.fullName, u.email, u.phoneNumber, u.adminLevel);
        });
        this.financeAccounts = data.financeAccounts || [];
        this.vehicles = (data.vehicles || []).map((v) => new Vehicle(v.vehicleId, v.plateNumber, v.vehicleType, v.approvalStatus, v.ownerId));
        this.passes = (data.passes || []).map((p) => {
            if (p.passType === "ParkingPermit") {
                return new ParkingPermit(p.passId, p.qrCode, p.validFrom, p.validUntil, p.status, p.permitTier, p.facultyZoneAccess, p.vehicleId, p.ownerId, p.plateNumber);
            }
            return new VisitorPass(p.passId, p.qrCode, p.validFrom, p.validUntil, p.status, p.temporaryPlate, p.isHostSponsored, p.visitorId, p.sponsorHostId);
        });
        this.zones = (data.zones || []).map((z) => new ParkingZone(z.zoneId, z.zoneName, z.totalCapacity, z.currentOccupancy, z.isFacultyOnly));
        this.gates = (data.gates || []).map((g) => new Gate(g.gateId, g.locationName, g.direction, g.isOnline, g.confidenceThreshold, g.zoneId));
        this.gateLogs = (data.gateLogs || []).map((l) => new GateLog(l.logId, l.timestamp, l.capturedPlate, l.confidenceScore, l.decision, l.flaggedForReview, l.gateId, l.zoneId, l.passId, l.direction));
        this.citations = (data.citations || []).map((c) => new Citation(c.citationId, c.issuedAt, c.citedPlate, c.violationType, c.fineAmount, c.status, c.officerId, c.zoneId, c.evidenceNote, c.wasPaid, c.originalFineAmount));
        this.appeals = (data.appeals || []).map((a) => new Appeal(a.appealId, a.submittedAt, a.reason, a.decision, a.reviewerJustification, a.citationId, a.reviewerId));
        this.transactions = (data.transactions || []).map((t) => new PaymentTransaction(t.transactionId, t.amount, t.paymentType, t.status, t.paidAt, t.referenceId, t.userId, t.refundedAmount));
        this.refreshPermitExpirations();
    }

    saveAll() {
        this.storage.saveRaw({
            policies: this.policies,
            users: this.users,
            financeAccounts: this.financeAccounts,
            vehicles: this.vehicles,
            passes: this.passes,
            zones: this.zones,
            gates: this.gates,
            gateLogs: this.gateLogs,
            citations: this.citations,
            appeals: this.appeals,
            transactions: this.transactions
        });
    }

    resetDemoData() {
        this.storage.clear();
        this.seedDefaultData();
        this.saveAll();
    }

    seedDefaultData() {
        const today = this.getCurrentDate();
        const now = this.getCurrentDateTime();
        const nextYear = this.addDaysToDate(today, 365);
        const lastYearStart = this.addDaysToDate(today, -400);
        const lastYearEnd = this.addDaysToDate(today, -35);

        this.policies = {
            semesterPermitFee: 500,
            annualPermitFee: 900,
            facultyPermitFee: 700,
            visitorDailyFee: 50,
            defaultFineRate: 200,
            anprConfidenceThreshold: 85
        };

        this.users = [
            new UniversityMember("U1", "Ahmed Ali", "ahmed.ali@cu.edu.eg", "01000000001", "stu101", "Student", "Computer Science", true),
            new UniversityMember("U2", "Omar Graduated", "omar.grad@cu.edu.eg", "01000000002", "stu999", "Student", "Information Systems", false),
            new UniversityMember("U3", "Dr. Mona Hassan", "mona.hassan@cu.edu.eg", "01000000003", "stf201", "Staff", "Software Engineering", true),
            new Visitor("U4", "Khaled Guest", "khaled.guest@gmail.com", "01000000004", "VIS-TOKEN-01", nextYear),
            new EnforcementOfficer("U5", "Officer Tarek", "tarek.sec@cu.edu.eg", "01000000005", "off301", "Z1"),
            new SecuritySupervisor("U6", "Supervisor Hany", "hany.sup@cu.edu.eg", "01000000006", "Morning"),
            new ParkingAdministrator("U7", "Admin Sara", "sara.admin@cu.edu.eg", "01000000007", "Senior")
        ];

        this.financeAccounts = [
            { accountId: "F1", ssoId: "fin601", fullName: "Nadia Finance", email: "nadia.fin@cu.edu.eg", isActive: true }
        ];

        this.vehicles = [
            new Vehicle("V1", "ABC123", "Car", "approved", "U1"),
            new Vehicle("V2", "STF456", "Car", "approved", "U3"),
            new Vehicle("V3", "CAI909", "Motorcycle", "pending", "U1")
        ];

        this.passes = [
            new ParkingPermit("P1", "QR-P1-ACTIVE", today, nextYear, "active", "Semester", false, "V1", "U1", "ABC123"),
            new ParkingPermit("P2", `QR-P2-${lastYearEnd}`, lastYearStart, lastYearEnd, "expired", "Faculty", true, "V2", "U3", "STF456")
        ];

        this.zones = [
            new ParkingZone("Z1", "Zone A — Main Engineering Lot", 200, 50, false),
            new ParkingZone("Z2", "Zone B — Faculty & Staff Lot", 100, 20, true),
            new ParkingZone("Z3", "Zone C — Visitor East Lot", 80, 10, false)
        ];

        this.gates = [
            new Gate("G1", "North Main Entry", "Entry", true, 85, "Z1"),
            new Gate("G2", "North Main Exit", "Exit", true, 85, "Z1"),
            new Gate("G3", "Faculty Entry Gate", "Entry", true, 85, "Z2"),
            new Gate("G4", "Visitor Entry Gate", "Entry", true, 85, "Z3")
        ];

        this.gateLogs = [
            new GateLog("LOG1", now, "ABC123", 96, "Approved", false, "G1", "Z1", "P1", "Entry")
        ];

        this.citations = [
            new Citation("CIT1", today, "ABC123", "Parked in Faculty-Only Zone", 200, "issued (unpaid)", "U5", "Z2", "photo_z2_lot.jpg", false, 200)
        ];

        this.appeals = [];

        this.transactions = [
            new PaymentTransaction("TX1", 500, "Permit", "Paid", today, "P1", "U1", 0)
        ];
    }

    refreshPermitExpirations() {
        const today = this.getCurrentDate();
        let changed = false;
        this.passes.forEach((p) => {
            if (p.status === "active" && today > p.validUntil) {
                p.status = "expired";
                changed = true;
            }
        });
        if (changed) this.saveAll();
    }

    deactivateMemberPermits(memberId) {
        this.passes.forEach((p) => {
            if (p instanceof ParkingPermit && p.ownerId === memberId && p.status === "active") {
                p.deactivate();
            }
        });
        this.saveAll();
    }

    getPermitFeeForTier(tier) {
        if (tier === "Annual") return this.policies.annualPermitFee;
        if (tier === "Faculty") return this.policies.facultyPermitFee;
        return this.policies.semesterPermitFee;
    }

    syncGateThresholds() {
        this.gates.forEach((g) => {
            g.confidenceThreshold = this.policies.anprConfidenceThreshold;
        });
    }

    // Lookups
    findUserById(id) { return this.users.find((u) => u.userId === id) || null; }
    findMemberBySsoId(sso) { return this.users.find((u) => u instanceof UniversityMember && (u.ssoId === sso || u.userId === sso)) || null; }
    findVisitorByToken(token) { return this.users.find((u) => u instanceof Visitor && u.oneTimeToken === token) || null; }
    findFinanceBySsoId(sso) { return this.financeAccounts.find((f) => f.ssoId === sso || f.accountId === sso) || null; }
    findOperationalUserByLogin(loginId) {
        return this.users.find((u) => {
            if (u.userId === loginId) return true;
            if (u instanceof EnforcementOfficer && u.badgeNumber === loginId) return true;
            if (u instanceof SecuritySupervisor && loginId === "sup401" && u.userId === "U6") return true;
            if (u instanceof ParkingAdministrator && loginId === "adm501" && u.userId === "U7") return true;
            return false;
        }) || null;
    }

    findVehicleById(id) { return this.vehicles.find((v) => v.vehicleId === id) || null; }
    findVehicleByPlate(plate) { return this.vehicles.find((v) => v.plateNumber === plate) || null; }
    findPassById(id) { return this.passes.find((p) => p.passId === id) || null; }
    findActivePassByPlate(plate, date) { return this.passes.find((p) => p.getAuthorizedPlate() === plate && p.isValidAt(date)) || null; }
    findActivePassByQR(qr, date) { return this.passes.find((p) => p.qrCode === qr && p.isValidAt(date)) || null; }
    findZoneById(id) { return this.zones.find((z) => z.zoneId === id) || null; }
    findGateById(id) { return this.gates.find((g) => g.gateId === id) || null; }
    findGateLogById(id) { return this.gateLogs.find((l) => l.logId === id) || null; }
    findCitationById(id) { return this.citations.find((c) => c.citationId === id) || null; }
    findAppealById(id) { return this.appeals.find((a) => a.appealId === id) || null; }
    findAppealByCitationId(citId) { return this.appeals.find((a) => a.citationId === citId) || null; }
    findTransactionById(id) { return this.transactions.find((t) => t.transactionId === id) || null; }
    findPaidTransactionByRef(refId) {
        return this.transactions.find((t) => t.referenceId === refId && (t.status === "Paid" || t.status === "Partially Refunded")) || null;
    }
}
