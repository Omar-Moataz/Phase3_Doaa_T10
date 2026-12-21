/**
 * @file PermitController.js
 * @description Controller managing ParkingPermit and VisitorPass issuance, renewal, retry, cancellation, and sponsorship.
 * @layer Controller
 * @solid SRP (permit & visitor pass workflows only), DIP (uses IStorage and IPaymentMethod abstractions), OCP
 * @trace UC04, UC05, UC06, UC07, UC16, UC18, FR02, FR03, FR10, FR12, AT-04, AT-05, AT-06
 *
 * Key public methods:
 * - applyForPermit(member, vehicleId, tier, simFail)           : Verifies eligibility, processes payment, activates QR permit.
 * - retryPendingPermit(member, passId, simFail)                : Retries payment for a pending-payment permit.
 * - cancelPendingPermit(member, passId)                        : Cancels a pending-payment permit.
 * - renewPermit(member, passId, simFail)                       : Renews an expired or active permit with payment confirmation.
 * - requestVisitorPass(visitor, rawPlate, days, simFail)       : Issues a paid temporary VisitorPass QR.
 * - sponsorVisitorPass(staff, name, email, phone, plate, days) : Issues a host-sponsored VisitorPass & single-use token.
 */
(function (SCPMS) {
    "use strict";

    class PermitController {
        #store;
        #storage;
        #paymentMethod;
        #normalizer;
        #notifier;

        constructor(store, storage, paymentMethod, normalizer, notifier) {
            this.#store = store;
            this.#storage = storage;
            this.#paymentMethod = paymentMethod;
            this.#normalizer = normalizer;
            this.#notifier = notifier;
        }

        _processHostedPayment(userId, refId, paymentType, amount, simulateFailure = false) {
            const txId = this.#store.generateId("TX", this.#store.transactions, "transactionId");
            const today = this.#store.getCurrentDate();
            const paid = this.#paymentMethod.pay(amount, { simulateFailure, refId, paymentType });

            if (!paid) {
                this.#store.transactions.unshift(
                    new SCPMS.PaymentTransaction(txId, amount, paymentType, "Failed", today, refId, userId, 0)
                );
                this.#storage.saveAll();
                return { ok: false, txId, message: `Payment declined via ${this.#paymentMethod.getMethodName()}.` };
            }

            const tx = new SCPMS.PaymentTransaction(txId, amount, paymentType, "Pending", today, refId, userId, 0);
            tx.recordPayment();
            this.#store.transactions.unshift(tx);
            this.#storage.saveAll();
            return {
                ok: true,
                txId,
                message: `Payment confirmed (${Number(amount).toFixed(2)} EGP) via ${this.#paymentMethod.getMethodName()}. Tx: ${txId}`
            };
        }

        applyForPermit(member, vehicleId, tier, simulatePaymentFailure = false) {
            const v = this.#store.findVehicleById(vehicleId);
            if (!v || v.ownerId !== member.userId || v.approvalStatus !== "approved") {
                return { ok: false, message: "Select an approved vehicle first (UC04 precondition)." };
            }

            const facultyAccess = tier === "Faculty";
            const days = tier === "Semester" ? 120 : 365;
            const today = this.#store.getCurrentDate();
            const expiry = this.#store.addDaysToDate(today, days);
            const passId = this.#store.generateId("P", this.#store.passes, "passId");

            const permit = new SCPMS.ParkingPermit(passId, "", today, expiry, "pending eligibility", tier, facultyAccess, v.vehicleId, member.userId, v.plateNumber);

            const eligible = member.applyForPermit(vehicleId, tier) && (!facultyAccess || member.memberType === "Staff");
            if (!eligible) {
                permit.markIneligible();
                this.#store.passes.push(permit);
                this.#storage.saveAll();
                return { ok: false, permit, message: "Eligibility check failed: Faculty-tier permits require Staff status (UC05)." };
            }

            permit.markPendingPayment();

            const fee = this.#store.getPermitFeeForTier(tier);
            const payRes = this._processHostedPayment(member.userId, passId, "Permit", fee, simulatePaymentFailure);
            if (!payRes.ok) {
                this.#store.passes.push(permit);
                this.#storage.saveAll();
                return { ok: false, permit, message: `Payment declined. Permit ${passId} stays in "pending payment" so you can retry or cancel.` };
            }

            const qr = permit.activate();
            this.#store.passes.push(permit);

            const notif = this.#notifier.sendNotification(
                member.email,
                "Email/SMS",
                "Permit Issued",
                `Digital Parking Permit ${passId} (${tier}) is ACTIVE for plate ${v.plateNumber} until ${expiry}. QR: ${qr}`
            );

            this.#storage.saveAll();
            return {
                ok: true,
                permit,
                message: `Permit ${passId} activated until ${expiry}. QR Code: ${qr}`,
                notification: notif
            };
        }

        retryPendingPermit(member, passId, simulatePaymentFailure = false) {
            const pp = this.#store.findPassById(passId);
            if (!(pp instanceof SCPMS.ParkingPermit) || pp.ownerId !== member.userId || pp.status !== "pending payment") {
                return { ok: false, message: "Pending-payment permit not found." };
            }
            const fee = this.#store.getPermitFeeForTier(pp.permitTier);
            const payRes = this._processHostedPayment(member.userId, pp.passId, "Permit", fee, simulatePaymentFailure);
            if (!payRes.ok) return { ok: false, message: "Payment retry declined. Permit remains in pending payment." };

            const qr = pp.activate();
            const notif = this.#notifier.sendNotification(
                member.email,
                "Email/SMS",
                "Permit Issued",
                `Permit ${pp.passId} payment confirmed and activated. QR: ${qr}`
            );
            this.#storage.saveAll();
            return { ok: true, message: `Permit ${pp.passId} activated. QR: ${qr}`, notification: notif };
        }

        cancelPendingPermit(member, passId) {
            const pp = this.#store.findPassById(passId);
            if (!(pp instanceof SCPMS.ParkingPermit) || pp.ownerId !== member.userId || !pp.markCancelled()) {
                return { ok: false, message: "Pending-payment permit not found." };
            }
            this.#storage.saveAll();
            return { ok: true, message: `Permit ${pp.passId} moved to "cancelled".` };
        }

        renewPermit(member, passId, simulatePaymentFailure = false) {
            this.#store.refreshPermitExpirations();
            const pp = this.#store.findPassById(passId);
            if (!(pp instanceof SCPMS.ParkingPermit) || pp.ownerId !== member.userId || (pp.status !== "expired" && pp.status !== "active")) {
                return { ok: false, message: "Permit not eligible for renewal." };
            }

            const days = pp.permitTier === "Semester" ? 120 : 365;
            const newExpiry = this.#store.addDaysToDate(this.#store.getCurrentDate(), days);
            pp.renew(newExpiry);

            const fee = this.#store.getPermitFeeForTier(pp.permitTier);
            const payRes = this._processHostedPayment(member.userId, pp.passId, "Permit", fee, simulatePaymentFailure);
            if (!payRes.ok) {
                this.#storage.saveAll();
                return { ok: false, message: `Renewal payment failed. Permit ${pp.passId} stays in "pending payment".` };
            }

            const qr = pp.activate();
            const notif = this.#notifier.sendNotification(
                member.email,
                "Email/SMS",
                "Permit Issued",
                `Permit ${pp.passId} renewed until ${newExpiry}. QR: ${qr}`
            );
            this.#storage.saveAll();
            return { ok: true, message: `Permit ${pp.passId} renewed until ${newExpiry}. New QR: ${qr}`, notification: notif };
        }

        sponsorVisitorPass(staff, name, email, phone, rawPlate, days, visitPurpose = "Official Host Visit") {
            if (!(staff instanceof SCPMS.UniversityMember) || staff.memberType !== "Staff") {
                return { ok: false, message: "Only Staff may sponsor official visitors (S8)." };
            }
            const plate = this.#normalizer.normalizePlate(rawPlate);
            const dur = Math.max(1, Number(days) || 1);
            if (!String(name || "").trim() || !plate) {
                return { ok: false, message: "Visitor name and license plate are required." };
            }

            const visitorZone = this.#store.findZoneById("Z6");
            if (visitorZone && !visitorZone.isAvailable()) {
                return { ok: false, message: "Visitor Lot (Z6) is currently full." };
            }

            const today = this.#store.getCurrentDate();
            const expiry = this.#store.addDaysToDate(today, dur);
            const visitorId = this.#store.generateId("U", this.#store.users, "userId");
            const token = `VIS-${Math.floor(1000 + Math.random() * 9000)}-${this.#store.users.length + 1}`;
            this.#store.users.push(new SCPMS.Visitor(visitorId, name.trim(), String(email || "").trim() || "guest@example.com", String(phone || "").trim() || "N/A", token, expiry, false));

            const passId = this.#store.generateId("VP", this.#store.passes, "passId");
            const vPass = new SCPMS.VisitorPass(passId, "", today, expiry, "pending", plate, false, visitorId, "", visitPurpose);
            if (staff.sponsorVisitorPass(passId)) {
                vPass.approveByHost(staff.userId);
            }
            this.#store.passes.push(vPass);

            const notif = this.#notifier.sendNotification(
                String(email || "").trim() || name.trim(),
                "Email/SMS",
                "Visitor Pass Issued",
                `Visitor Pass ${passId} sponsored by ${staff.fullName} for plate ${plate}. Token: ${token} | QR: ${vPass.qrCode}`
            );

            this.#storage.saveAll();
            return {
                ok: true,
                pass: vPass,
                token,
                message: `Sponsored Visitor Pass ${passId} issued for ${plate}. Token: ${token} | QR: ${vPass.qrCode}`,
                notification: notif
            };
        }

        requestVisitorPass(visitor, rawPlate, days, simulatePaymentFailure = false) {
            const plate = this.#normalizer.normalizePlate(rawPlate);
            const dur = Math.max(1, Number(days) || 1);
            if (!visitor || !visitor.requestPass(plate)) {
                return { ok: false, message: "Please enter a valid license plate." };
            }

            const visitorZone = this.#store.findZoneById("Z6");
            if (visitorZone && !visitorZone.isAvailable()) {
                return { ok: false, message: "Visitor parking quota is full today. Please choose another date." };
            }

            const today = this.#store.getCurrentDate();
            const expiry = this.#store.addDaysToDate(today, dur);
            const passId = this.#store.generateId("VP", this.#store.passes, "passId");
            const fee = this.#store.policies.visitorDailyFee * dur;

            const payRes = this._processHostedPayment(visitor.userId, passId, "VisitorPass", fee, simulatePaymentFailure);
            if (!payRes.ok) {
                return { ok: false, message: "Payment declined. No visitor pass was issued." };
            }

            const vPass = new SCPMS.VisitorPass(passId, "", today, expiry, "active", plate, false, visitor.userId, "", "Self-Registered Visit");
            const qr = vPass.generateQR();
            this.#store.passes.push(vPass);

            const notif = this.#notifier.sendNotification(
                visitor.email,
                "Email/SMS",
                "Visitor Pass Issued",
                `Temporary Visitor Pass ${passId} is active for ${plate} until ${expiry}. QR: ${qr}`
            );

            this.#storage.saveAll();
            return {
                ok: true,
                pass: vPass,
                message: `Visitor Pass ${passId} is ACTIVE until ${expiry}. QR: ${qr}`,
                notification: notif
            };
        }
    }

    SCPMS.PermitController = PermitController;
})(window.SCPMS = window.SCPMS || {});
