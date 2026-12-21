/**
 * @file VehicleController.js
 * @description Controller managing vehicle registration, admin review, approval, rejection, resubmission, and edits.
 * @layer Controller
 * @solid SRP (vehicle workflow only), DIP (uses IStorage and PlateNormalizer abstractions)
 * @trace UC02, UC03, FR02, Assumption A8, AT-04
 *
 * Key public methods:
 * - registerVehicle(member, plate, type, model)           : Normalizes plate and registers a pending vehicle.
 * - startVehicleReview(vehicleId)                         : Moves a pending vehicle to "under review".
 * - approveVehicle(admin, vehicleId)                      : Approves a vehicle and notifies owner.
 * - rejectVehicle(admin, vehicleId, reason)               : Rejects a vehicle with reason and notifies owner.
 * - resubmitVehicle(member, vId, plate, type, model)      : Resubmits a rejected vehicle back to pending.
 * - editVehicle(member, vId, plate, type, model)          : Edits an approved vehicle and resets to pending.
 */
(function (SCPMS) {
    "use strict";

    class VehicleController {
        #store;
        #storage;
        #normalizer;
        #notifier;

        constructor(store, storage, normalizer, notifier) {
            this.#store = store;
            this.#storage = storage;
            this.#normalizer = normalizer;
            this.#notifier = notifier;
        }

        registerVehicle(member, rawPlate, vehicleType, makeModel = "Standard Vehicle") {
            const plate = this.#normalizer.normalizePlate(rawPlate);
            if (!member || !member.registerVehicle(plate, vehicleType)) {
                return { ok: false, message: "Valid plate number and vehicle type are required." };
            }
            if (this.#store.findVehicleByPlate(plate)) {
                return { ok: false, message: `Plate ${plate} is already registered.` };
            }

            const vId = this.#store.generateId("V", this.#store.vehicles, "vehicleId");
            const model = String(makeModel || "").trim() || (vehicleType === "Motorcycle" ? "Standard Motorcycle" : "Sedan");
            const vehicle = new SCPMS.Vehicle(vId, plate, vehicleType, "pending", member.userId, model, "");
            this.#store.vehicles.push(vehicle);
            this.#storage.saveAll();

            return { ok: true, vehicle, message: `Vehicle ${vId} (${plate}) submitted with status: pending.` };
        }

        startVehicleReview(vehicleId) {
            const v = this.#store.findVehicleById(vehicleId);
            if (!v || !v.submitForReview()) {
                return { ok: false, message: "Pending vehicle not found." };
            }
            this.#storage.saveAll();
            return { ok: true, message: `Vehicle ${v.vehicleId} (${v.plateNumber}) moved: pending → under review.` };
        }

        approveVehicle(admin, vehicleId) {
            const v = this.#store.findVehicleById(vehicleId);
            if (!v || !admin.approveVehicle(vehicleId, true) || !v.approve()) {
                return { ok: false, message: "Vehicle is not eligible for approval." };
            }

            const owner = this.#store.findUserById(v.ownerId);
            let notif = null;
            if (owner) {
                notif = this.#notifier.sendNotification(
                    owner.email,
                    "Email/SMS",
                    "Vehicle Review",
                    `Vehicle ${v.plateNumber} (${v.vehicleId}) was APPROVED. You may now apply for a permit.`
                );
            }

            this.#storage.saveAll();
            return { ok: true, message: `Vehicle ${v.vehicleId} (${v.plateNumber}) marked "approved".`, notification: notif };
        }

        rejectVehicle(admin, vehicleId, reason = "") {
            const v = this.#store.findVehicleById(vehicleId);
            if (!v || !admin.approveVehicle(vehicleId, false) || !v.reject(reason)) {
                return { ok: false, message: "Vehicle is not eligible for rejection." };
            }

            const owner = this.#store.findUserById(v.ownerId);
            let notif = null;
            if (owner) {
                notif = this.#notifier.sendNotification(
                    owner.email,
                    "Email/SMS",
                    "Vehicle Review",
                    `Vehicle ${v.plateNumber} (${v.vehicleId}) was REJECTED. Reason: ${v.rejectionReason}`
                );
            }

            this.#storage.saveAll();
            return { ok: true, message: `Vehicle ${v.vehicleId} (${v.plateNumber}) marked "rejected".`, notification: notif };
        }

        resubmitVehicle(member, vehicleId, rawPlate, vehicleType, makeModel = "") {
            const v = this.#store.findVehicleById(vehicleId);
            const plate = this.#normalizer.normalizePlate(rawPlate);
            if (!v || v.ownerId !== member.userId || v.approvalStatus !== "rejected") {
                return { ok: false, message: "Rejected vehicle not found." };
            }
            if (!v.resubmit(plate, vehicleType, makeModel)) {
                return { ok: false, message: "Plate and vehicle type are required." };
            }
            this.#storage.saveAll();
            return { ok: true, message: `Vehicle ${v.vehicleId} (${plate}) corrected and resubmitted (status: pending).` };
        }

        editVehicle(member, vehicleId, rawPlate, vehicleType, makeModel = "") {
            const v = this.#store.findVehicleById(vehicleId);
            const plate = this.#normalizer.normalizePlate(rawPlate);
            if (!v || v.ownerId !== member.userId || v.approvalStatus !== "approved") {
                return { ok: false, message: "Approved vehicle not found." };
            }
            if (!v.editDetails(plate, vehicleType, makeModel)) {
                return { ok: false, message: "Plate and vehicle type are required." };
            }
            this.#storage.saveAll();
            return { ok: true, message: `Vehicle ${v.vehicleId} updated and reset to "pending" for admin re-approval.` };
        }
    }

    SCPMS.VehicleController = VehicleController;
})(window.SCPMS = window.SCPMS || {});
