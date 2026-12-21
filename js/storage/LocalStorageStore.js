/**
 * @file LocalStorageStore.js
 * @description Concrete IStorage implementation persisting structured JSON in localStorage with backup/restore.
 * @layer Storage
 * @solid SRP (JSON persistence & entity lookups), LSP (substitutable for IStorage), DIP
 * @trace UC01–UC20, Local JSON Data Management (5 pts)
 *
 * Key public methods:
 * - loadAll()            : Loads and hydrates all domain models from localStorage (or seeds defaults).
 * - saveAll()            : Serializes all models via toJSON() and writes to localStorage.
 * - resetToSeed()        : Clears storage and restores default SeedData.
 * - exportJson()         : Returns formatted JSON backup string of the entire database.
 * - importJson(jsonText) : Validates and loads database state from a JSON string.
 * - find*By*(key)        : Clean lookup helpers for users, vehicles, passes, zones, gates, citations, appeals, transactions.
 */
(function (SCPMS) {
    "use strict";

    class LocalStorageStore extends SCPMS.IStorage {
        #storageKey;

        constructor(storageKey = "scpms_web_state_v4") {
            super();
            this.#storageKey = storageKey;
            this.users = [];
            this.vehicles = [];
            this.passes = [];
            this.zones = [];
            this.gates = [];
            this.gateLogs = [];
            this.citations = [];
            this.appeals = [];
            this.transactions = [];
            this.notifications = [];
            this.privacyMaskPlates = false;
            this.policies = {
                semesterPermitFee: 500,
                annualPermitFee: 900,
                facultyPermitFee: 700,
                visitorDailyFee: 50,
                defaultFineRate: 200,
                anprConfidenceThreshold: 85
            };
        }

        get storageKey() { return this.#storageKey; }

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

        getCurrentTime() {
            const d = new Date();
            const pad = (n) => String(n).padStart(2, "0");
            return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        }

        addDaysToDate(dateStr, days) {
            const parts = String(dateStr).split("-").map(Number);
            const dt = new Date(parts[0], parts[1] - 1, parts[2] + days);
            const pad = (n) => String(n).padStart(2, "0");
            return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
        }

        generateId(prefix, collection, idField) {
            let maxNum = 0;
            const regex = new RegExp(`^${prefix}(\\d+)$`);
            for (let i = 0; i < collection.length; i++) {
                const match = String(collection[i][idField] || "").match(regex);
                if (match) {
                    const n = Number(match[1]);
                    if (n > maxNum) maxNum = n;
                }
            }
            return `${prefix}${maxNum + 1}`;
        }

        _buildPayload() {
            return {
                policies: { ...this.policies },
                privacyMaskPlates: this.privacyMaskPlates,
                users: this.users.map((u) => (typeof u.toJSON === "function" ? u.toJSON() : u)),
                vehicles: this.vehicles.map((v) => v.toJSON()),
                passes: this.passes.map((p) => p.toJSON()),
                zones: this.zones.map((z) => z.toJSON()),
                gates: this.gates.map((g) => g.toJSON()),
                gateLogs: this.gateLogs.map((l) => l.toJSON()),
                citations: this.citations.map((c) => c.toJSON()),
                appeals: this.appeals.map((a) => a.toJSON()),
                transactions: this.transactions.map((t) => t.toJSON()),
                notifications: this.notifications.slice()
            };
        }

        _hydrate(data) {
            this.policies = data.policies ? { ...this.policies, ...data.policies } : { ...this.policies };
            this.privacyMaskPlates = Boolean(data.privacyMaskPlates);

            this.users = (data.users || []).map((u) => {
                if (u.classType === "UniversityMember") {
                    const active = u.sisStatus ? u.sisStatus === "Active" : u.isActive !== false;
                    return new SCPMS.UniversityMember(u.userId, u.fullName, u.email, u.phoneNumber, u.ssoId, u.memberType, u.faculty || u.department, active);
                }
                if (u.classType === "Visitor") {
                    const used = u.tokenUsed !== undefined ? u.tokenUsed : u.tokenConsumed;
                    return new SCPMS.Visitor(u.userId, u.fullName, u.email, u.phoneNumber, u.oneTimeToken, u.tokenExpiresAt, used);
                }
                if (u.classType === "EnforcementOfficer") {
                    return new SCPMS.EnforcementOfficer(u.userId, u.fullName, u.email, u.phoneNumber, u.badgeNumber, u.assignedZoneId || u.assignedZone);
                }
                if (u.classType === "SecuritySupervisor") {
                    return new SCPMS.SecuritySupervisor(u.userId, u.fullName, u.email, u.phoneNumber, u.supervisorCode || u.ssoId || "sup401", u.shift);
                }
                if (u.classType === "FinanceStaff") {
                    return new SCPMS.FinanceStaff(u.userId, u.fullName, u.email, u.phoneNumber, u.ssoId, u.department, u.isActive !== false);
                }
                return new SCPMS.ParkingAdministrator(u.userId, u.fullName, u.email, u.phoneNumber, u.loginId || u.ssoId || "adm501", u.adminLevel);
            });

            this.vehicles = (data.vehicles || []).map((v) =>
                new SCPMS.Vehicle(v.vehicleId, v.plateNumber, v.vehicleType, v.approvalStatus, v.ownerId, v.makeModel, v.rejectionReason)
            );

            this.passes = (data.passes || []).map((p) => {
                if (p.passType === "ParkingPermit") {
                    return new SCPMS.ParkingPermit(p.passId, p.qrCode, p.validFrom, p.validUntil, p.status, p.permitTier, p.facultyZoneAccess, p.vehicleId, p.ownerId, p.plateNumber);
                }
                const sponsored = p.isSponsored !== undefined ? p.isSponsored : p.isHostSponsored;
                return new SCPMS.VisitorPass(p.passId, p.qrCode, p.validFrom, p.validUntil, p.status, p.temporaryPlate, sponsored, p.visitorId, p.hostMemberId || p.sponsorHostId, p.visitPurpose);
            });

            this.zones = (data.zones || []).map((z) =>
                new SCPMS.ParkingZone(z.zoneId, z.zoneName, z.totalCapacity, z.currentOccupancy, z.isFacultyOnly, z.accessLabel, z.counterOnline, z.lastUpdatedAt)
            );

            this.gates = (data.gates || []).map((g) =>
                new SCPMS.Gate(g.gateId, g.locationName, g.direction, g.isOnline, g.confidenceThreshold, g.zoneId)
            );

            this.gateLogs = (data.gateLogs || []).map((l) =>
                new SCPMS.GateLog(l.logId, l.timestamp, l.capturedPlate, l.confidenceScore, l.decision, l.flaggedForReview, l.gateId, l.zoneId, l.passId, l.direction, l.latencyMs, l.mode)
            );

            this.citations = (data.citations || []).map((c) =>
                new SCPMS.Citation(c.citationId, c.issuedAt, c.citedPlate, c.violationType, c.fineAmount, c.status, c.officerId, c.zoneId, c.evidenceNote, c.wasPaid, c.originalFineAmount)
            );

            this.appeals = (data.appeals || []).map((a) =>
                new SCPMS.Appeal(a.appealId, a.submittedAt, a.reason, a.decision, a.reviewerJustification, a.citationId, a.reviewerId)
            );

            this.transactions = (data.transactions || []).map((t) =>
                new SCPMS.PaymentTransaction(t.transactionId, t.amount, t.paymentType, t.status, t.paidAt, t.referenceId, t.userId, t.refundedAmount)
            );

            this.notifications = Array.isArray(data.notifications) ? data.notifications.slice() : [];
        }

        loadAll() {
            let parsed = null;
            try {
                const raw = localStorage.getItem(this.#storageKey);
                parsed = raw ? JSON.parse(raw) : null;
            } catch (err) {
                parsed = null;
            }
            if (!parsed || !Array.isArray(parsed.users)) {
                this.resetToSeed();
                return;
            }
            this._hydrate(parsed);
            this.refreshPermitExpirations();
        }

        saveAll() {
            try {
                localStorage.setItem(this.#storageKey, JSON.stringify(this._buildPayload()));
            } catch (err) {
                // Storage quota/privacy mode fallback
            }
        }

        resetToSeed() {
            this.clearRaw();
            const today = this.getCurrentDate();
            const payload = SCPMS.SeedData.createSeedPayload({
                today,
                now: this.getCurrentDateTime(),
                nextYear: this.addDaysToDate(today, 365),
                lastYearStart: this.addDaysToDate(today, -400),
                lastYearEnd: this.addDaysToDate(today, -35)
            });
            this._hydrate(payload);
            this.saveAll();
        }

        exportJson() {
            return JSON.stringify(this._buildPayload(), null, 2);
        }

        importJson(jsonText) {
            try {
                const parsed = JSON.parse(String(jsonText || ""));
                const required = ["users", "vehicles", "passes", "zones", "gates"];
                if (!parsed || required.some((k) => !Array.isArray(parsed[k]))) {
                    return { ok: false, message: "Invalid JSON database file: missing required SCPMS collections." };
                }
                this._hydrate(parsed);
                this.refreshPermitExpirations();
                this.saveAll();
                return { ok: true, message: `Imported database successfully (${this.users.length} users, ${this.vehicles.length} vehicles, ${this.passes.length} passes).` };
            } catch (err) {
                return { ok: false, message: `Failed to parse JSON file: ${err.message}` };
            }
        }

        snapshotRaw() {
            try {
                return localStorage.getItem(this.#storageKey);
            } catch (err) {
                return null;
            }
        }

        restoreRaw(raw) {
            try {
                if (raw !== null && raw !== undefined) localStorage.setItem(this.#storageKey, raw);
                else localStorage.removeItem(this.#storageKey);
            } catch (err) {
                // Ignore restore errors
            }
        }

        clearRaw() {
            try {
                localStorage.removeItem(this.#storageKey);
            } catch (err) {
                // Ignore
            }
        }

        refreshPermitExpirations() {
            const today = this.getCurrentDate();
            let changed = false;
            this.passes.forEach((p) => {
                if (p.expireIfPast(today)) changed = true;
            });
            if (changed) this.saveAll();
        }

        deactivateMemberPermits(memberId) {
            this.passes.forEach((p) => {
                if (p instanceof SCPMS.ParkingPermit && p.ownerId === memberId && p.status === "active") {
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
                g.setConfidenceThreshold(this.policies.anprConfidenceThreshold);
            });
        }

        // Lookups
        findUserById(id) { return this.users.find((u) => u.userId === id) || null; }
        findUserByLoginId(loginId) {
            const id = String(loginId || "").trim();
            if (!id) return null;
            return this.users.find((u) => {
                if (u instanceof SCPMS.Visitor) return false;
                if (u.userId === id) return true;
                if (u instanceof SCPMS.UniversityMember && u.ssoId === id) return true;
                if (u instanceof SCPMS.EnforcementOfficer && u.badgeNumber === id) return true;
                if (u instanceof SCPMS.SecuritySupervisor && u.supervisorCode === id) return true;
                if (u instanceof SCPMS.ParkingAdministrator && u.loginId === id) return true;
                if (u instanceof SCPMS.FinanceStaff && u.ssoId === id) return true;
                return false;
            }) || null;
        }
        findMemberBySsoId(sso) {
            return this.users.find((u) => u instanceof SCPMS.UniversityMember && (u.ssoId === sso || u.userId === sso)) || null;
        }
        findVisitorByToken(token) {
            return this.users.find((u) => u instanceof SCPMS.Visitor && u.oneTimeToken === token) || null;
        }
        findVehicleById(id) { return this.vehicles.find((v) => v.vehicleId === id) || null; }
        findVehicleByPlate(plate) { return this.vehicles.find((v) => v.plateNumber === plate) || null; }
        findPassById(id) { return this.passes.find((p) => p.passId === id) || null; }
        findActivePassByPlate(plate, date) {
            return this.passes.find((p) => p.getAuthorizedPlate() === plate && p.isValid(date)) || null;
        }
        findActivePassByQR(qr, date) {
            return this.passes.find((p) => p.qrCode === qr && p.isValid(date)) || null;
        }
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

    SCPMS.LocalStorageStore = LocalStorageStore;
})(window.SCPMS = window.SCPMS || {});
