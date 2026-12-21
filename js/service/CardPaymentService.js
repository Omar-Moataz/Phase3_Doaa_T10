/**
 * @file CardPaymentService.js
 * @description Concrete hosted PCI-DSS payment gateway implementation (zero card storage).
 * @layer Service
 * @solid OCP (new gateways like Fawry can extend IPaymentMethod without editing controllers), LSP, DIP
 * @trace UC16, UC17, FR10, Constraint C4, NFR4, AT-14, AT-15
 *
 * Key public methods:
 * - pay(amount, meta)    : Simulates hosted checkout; honors meta.simulateFailure.
 * - refund(amount, meta) : Simulates hosted refund confirmation.
 * - getMethodName()      : Returns gateway display description.
 */
(function (SCPMS) {
    "use strict";

    class CardPaymentService extends SCPMS.IPaymentMethod {
        pay(amount, meta = {}) {
            if (meta && meta.simulateFailure) return false;
            return !Number.isNaN(Number(amount)) && Number(amount) >= 0;
        }

        refund(amount, meta = {}) {
            if (meta && meta.simulateFailure) return false;
            return !Number.isNaN(Number(amount)) && Number(amount) > 0;
        }

        getMethodName() {
            return "Hosted PCI-DSS Payment Gateway (Zero Card Storage)";
        }
    }

    SCPMS.CardPaymentService = CardPaymentService;
})(window.SCPMS = window.SCPMS || {});
