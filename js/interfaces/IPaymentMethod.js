/**
 * @file IPaymentMethod.js
 * @description Abstract payment gateway strategy contract (zero card storage per PCI-DSS).
 * @layer Interface
 * @solid OCP (Open/Closed — add new gateways like Fawry without editing controllers), ISP, DIP
 * @trace UC16, UC17, FR10, Constraint C4, NFR4
 *
 * Key public methods:
 * - pay(amount, meta)    : Processes a hosted payment transaction.
 * - refund(amount, meta) : Processes a refund for a settled transaction.
 * - getMethodName()      : Returns the human-readable gateway name.
 */
(function (SCPMS) {
    "use strict";

    class IPaymentMethod {
        constructor() {
            if (new.target === IPaymentMethod) {
                throw new Error("IPaymentMethod is an abstract interface and cannot be instantiated directly.");
            }
        }

        pay(amount, meta) {
            throw new Error("IPaymentMethod.pay() must be implemented by a concrete subclass.");
        }

        refund(amount, meta) {
            throw new Error("IPaymentMethod.refund() must be implemented by a concrete subclass.");
        }

        getMethodName() {
            throw new Error("IPaymentMethod.getMethodName() must be implemented by a concrete subclass.");
        }
    }

    SCPMS.IPaymentMethod = IPaymentMethod;
})(window.SCPMS = window.SCPMS || {});
