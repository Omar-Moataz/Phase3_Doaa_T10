/**
 * @file CitationAppealController.js
 * @description Controller managing plate compliance checks, citations, fine payments, appeals, and supervisor adjudication.
 * @layer Controller
 * @solid SRP (citations & appeals only), DIP (uses IStorage, IPaymentMethod, PlateNormalizer, NotificationService)
 * @trace UC11, UC12, UC13, UC14, UC15, UC18, FR07–FR10, FR12, AT-11 to AT-14, AT-18
 *
 * Key public methods:
 * - getUserPlates(user)                                    : Returns plates owned by a member or visitor.
 * - lookupPlateStatus(rawPlate, zoneId)                    : Verifies whether a parked plate is authorized in a zone.
 * - issueCitation(officer, plate, zoneId, type, evidence)  : Blocks missing photo evidence and issues citation.
 * - payCitation(user, citationId, simulateFailure)         : Pays fine via hosted IPaymentMethod gateway.
 * - submitAppeal(user, citationId, reason)                 : Files appeal and blocks duplicate appeals.
 * - adjudicateAppeal(sup, appealId, dec, amt, justif.)     : Applies Uphold/Reduce/Waive with mandatory justification.
 */
(function (SCPMS) {
    "use strict";

    class CitationAppealController {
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

        getUserPlates(user) {
            const plates = [];
            if (!user) return plates;
            this.#store.vehicles.forEach((v) => {
                if (v.ownerId === user.userId) plates.push(v.plateNumber);
            });
            this.#store.passes.forEach((p) => {
                if (p instanceof SCPMS.VisitorPass && p.visitorId === user.userId) {
                    plates.push(p.temporaryPlate);
                }
            });
            return plates;
        }

        lookupPlateStatus(rawPlate, zoneId) {
            this.#store.refreshPermitExpirations();
            const plate = this.#normalizer.normalizePlate(rawPlate);
            if (!plate) return { ok: false, message: "Enter a plate number to check." };

            const zone = this.#store.findZoneById(zoneId);
            const today = this.#store.getCurrentDate();
            const pass = this.#store.findActivePassByPlate(plate, today);

            if (pass) {
                const check = pass.validateForZone(zone, today);
                if (check.allowed) {
                    return {
                        ok: true,
                        authorized: true,
                        plate,
                        pass,
                        message: `AUTHORIZED — Active ${pass.getPassType()} (${pass.passId}) valid until ${pass.validUntil}.`
                    };
                }
                return {
                    ok: true,
                    authorized: false,
                    plate,
                    pass,
                    message: `VIOLATION — ${check.reason}`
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
            const plate = this.#normalizer.normalizePlate(rawPlate);
            if (!plate || !officer.issueCitation(plate, violationType)) {
                return { ok: false, message: "License plate and violation type are required." };
            }
            if (!String(evidenceNote || "").trim()) {
                return { ok: false, message: "Photographic evidence reference is mandatory before issuing a citation (UC11)." };
            }

            const fine = this.#store.policies.defaultFineRate;
            const citId = this.#store.generateId("CIT", this.#store.citations, "citationId");
            const today = this.#store.getCurrentDate();

            this.#store.citations.unshift(
                new SCPMS.Citation(citId, today, plate, violationType.trim(), fine, "issued (unpaid)", officer.userId, zoneId, evidenceNote.trim(), false, fine)
            );

            const v = this.#store.findVehicleByPlate(plate);
            const owner = v ? this.#store.findUserById(v.ownerId) : null;
            const recipient = owner ? owner.email : `UNREGISTERED:${plate}`;
            const notif = this.#notifier.sendNotification(
                recipient,
                "Email/SMS",
                "Citation Issued",
                `Digital Citation ${citId} issued for ${plate} (${violationType.trim()}). Fine: ${fine.toFixed(2)} EGP. Evidence: ${evidenceNote.trim()}`
            );

            this.#storage.saveAll();
            return {
                ok: true,
                citationId: citId,
                message: `Citation ${citId} issued for ${plate} (${fine.toFixed(2)} EGP).`,
                notification: notif
            };
        }

        payCitation(user, citationId, simulateFailure = false) {
            const c = this.#store.findCitationById(citationId);
            if (!c) return { ok: false, message: "Citation not found." };
            if (!c.isPayable()) {
                return { ok: false, message: `Citation cannot be paid in status "${c.status}".` };
            }

            const txId = this.#store.generateId("TX", this.#store.transactions, "transactionId");
            const today = this.#store.getCurrentDate();
            const paid = this.#paymentMethod.pay(c.fineAmount, { simulateFailure, refId: c.citationId, paymentType: "Fine" });

            if (!paid) {
                this.#store.transactions.unshift(
                    new SCPMS.PaymentTransaction(txId, c.fineAmount, "Fine", "Failed", today, c.citationId, user.userId, 0)
                );
                this.#storage.saveAll();
                return { ok: false, txId, message: `Payment declined via ${this.#paymentMethod.getMethodName()}.` };
            }

            const tx = new SCPMS.PaymentTransaction(txId, c.fineAmount, "Fine", "Pending", today, c.citationId, user.userId, 0);
            tx.recordPayment();
            this.#store.transactions.unshift(tx);
            c.markPaid();
            this.#storage.saveAll();

            return {
                ok: true,
                txId,
                message: `Citation ${c.citationId} marked Paid. (Tx: ${txId}, ${c.fineAmount.toFixed(2)} EGP via ${this.#paymentMethod.getMethodName()})`
            };
        }

        submitAppeal(user, citationId, reason) {
            const c = this.#store.findCitationById(citationId);
            if (!c) return { ok: false, message: "Citation not found." };
            if (this.#store.findAppealByCitationId(citationId)) {
                return { ok: false, message: `Duplicate appeal blocked: Citation ${citationId} already has an appeal (AT-12).` };
            }

            const today = this.#store.getCurrentDate();
            if (!c.canAppeal(today)) {
                return { ok: false, message: `Citation cannot be appealed in status "${c.status}".` };
            }
            if (!String(reason || "").trim()) {
                return { ok: false, message: "Please provide a reason and supporting details for your appeal." };
            }

            const aplId = this.#store.generateId("APL", this.#store.appeals, "appealId");
            this.#store.appeals.unshift(new SCPMS.Appeal(aplId, today, reason.trim(), "Pending", "", citationId, ""));
            c.markUnderAppeal();
            this.#storage.saveAll();

            return { ok: true, appealId: aplId, message: `Appeal ${aplId} submitted for ${citationId}. Status: Pending Review.` };
        }

        adjudicateAppeal(supervisor, appealId, decision, reducedAmount, justification) {
            const appeal = this.#store.findAppealById(appealId);
            if (!appeal || !appeal.isPending()) return { ok: false, message: "Pending appeal not found." };

            const c = this.#store.findCitationById(appeal.citationId);
            if (!c) return { ok: false, message: "Linked citation not found." };
            if (!String(justification || "").trim()) {
                return { ok: false, message: "Mandatory justification is required to finalize an appeal (UC15)." };
            }

            const targetAmt = decision === "Waive" ? 0 : (decision === "Reduce" ? Number(reducedAmount) : c.fineAmount);
            if (!supervisor.reviewAppeal(appealId, decision, targetAmt)) {
                return { ok: false, message: "Invalid adjudication amount." };
            }

            if (!c.applyAdjudication(decision, targetAmt)) {
                return { ok: false, message: "Reduced amount must be >= 0 and less than the current fine." };
            }

            appeal.submitDecision(supervisor.userId, decision, justification);

            const v = this.#store.findVehicleByPlate(c.citedPlate);
            const owner = v ? this.#store.findUserById(v.ownerId) : null;
            const recipient = owner ? owner.email : c.citedPlate;
            const refundNote = c.wasPaid && (decision === "Reduce" || decision === "Waive")
                ? " Refund flagged for Finance Staff (UC17)."
                : "";
            const notif = this.#notifier.sendNotification(
                recipient,
                "Email/SMS",
                "Appeal Decision",
                `Appeal ${appealId} resolved: ${decision}. Updated fine for ${c.citationId}: ${c.fineAmount.toFixed(2)} EGP. Note: ${String(justification).trim()}`
            );

            this.#storage.saveAll();
            return {
                ok: true,
                message: `Appeal ${appealId} resolved (${decision}). Citation ${c.citationId} is now "${c.status}".${refundNote}`,
                notification: notif
            };
        }
    }

    SCPMS.CitationAppealController = CitationAppealController;
})(window.SCPMS = window.SCPMS || {});
