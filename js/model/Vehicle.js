/**
 * @file Vehicle.js
 * @description Domain model encapsulating vehicle details and approval state transitions.
 * @layer Model
 * @solid SRP (vehicle state machine only — no DOM or storage access)
 * @trace UC02, UC03, FR02, AT-04
 *
 * Key public methods:
 * - submitForReview()                 : Moves vehicle from pending to under review.
 * - approve()                         : Marks vehicle approved and clears rejection notes.
 * - reject(reason)                    : Marks vehicle rejected with a mandatory reason.
 * - resubmit(plate, type, makeModel)  : Resubmits a rejected vehicle back to pending.
 * - editDetails(plate, type, model)   : Updates details on an approved vehicle for re-review.
 * - toJSON()                          : Serializes private fields for JSON persistence.
 */
(function (SCPMS) {
    "use strict";

    class Vehicle {
        #vehicleId;
        #plateNumber;
        #vehicleType;
        #approvalStatus;
        #ownerId;
        #makeModel;
        #rejectionReason;

        constructor(vehicleId, plateNumber, vehicleType, approvalStatus, ownerId, makeModel = "Standard Vehicle", rejectionReason = "") {
            this.#vehicleId = String(vehicleId || "").trim();
            this.#plateNumber = String(plateNumber || "").trim();
            this.#vehicleType = String(vehicleType || "Car").trim();
            this.#approvalStatus = String(approvalStatus || "pending").trim();
            this.#ownerId = String(ownerId || "").trim();
            this.#makeModel = String(makeModel || "Standard Vehicle").trim();
            this.#rejectionReason = String(rejectionReason || "").trim();
        }

        get vehicleId() { return this.#vehicleId; }
        get plateNumber() { return this.#plateNumber; }
        get vehicleType() { return this.#vehicleType; }
        get approvalStatus() { return this.#approvalStatus; }
        get ownerId() { return this.#ownerId; }
        get makeModel() { return this.#makeModel; }
        get rejectionReason() { return this.#rejectionReason; }

        submitForReview() {
            if (this.#approvalStatus !== "pending") return false;
            this.#approvalStatus = "under review";
            return true;
        }

        approve() {
            if (this.#approvalStatus !== "pending" && this.#approvalStatus !== "under review") return false;
            this.#approvalStatus = "approved";
            this.#rejectionReason = "";
            return true;
        }

        reject(reason) {
            if (this.#approvalStatus !== "pending" && this.#approvalStatus !== "under review") return false;
            this.#approvalStatus = "rejected";
            this.#rejectionReason = String(reason || "Documentation mismatch").trim();
            return true;
        }

        resubmit(plateNumber, vehicleType, makeModel) {
            if (this.#approvalStatus !== "rejected") return false;
            const plate = String(plateNumber || "").trim();
            const type = String(vehicleType || "").trim();
            if (!plate || !type) return false;
            this.#plateNumber = plate;
            this.#vehicleType = type;
            if (String(makeModel || "").trim()) this.#makeModel = String(makeModel).trim();
            this.#approvalStatus = "pending";
            this.#rejectionReason = "";
            return true;
        }

        editDetails(plateNumber, vehicleType, makeModel) {
            const plate = String(plateNumber || "").trim();
            const type = String(vehicleType || "").trim();
            if (!plate || !type) return false;
            this.#plateNumber = plate;
            this.#vehicleType = type;
            if (String(makeModel || "").trim()) this.#makeModel = String(makeModel).trim();
            this.#approvalStatus = "pending";
            this.#rejectionReason = "";
            return true;
        }

        toJSON() {
            return {
                vehicleId: this.#vehicleId,
                plateNumber: this.#plateNumber,
                vehicleType: this.#vehicleType,
                approvalStatus: this.#approvalStatus,
                ownerId: this.#ownerId,
                makeModel: this.#makeModel,
                rejectionReason: this.#rejectionReason
            };
        }
    }

    SCPMS.Vehicle = Vehicle;
})(window.SCPMS = window.SCPMS || {});
