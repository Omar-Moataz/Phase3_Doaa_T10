/**
 * @file NotificationService.js
 * @description Service managing automated Email/SMS notification logs (Integration X6).
 * @layer Service
 * @solid SRP (notification dispatch & audit log only)
 * @trace UC18, FR12, Integration X6, AT-18
 *
 * Key public methods:
 * - sendNotification(recipientId, channel, subject, message) : Appends a timestamped notification entry and returns it.
 */
(function (SCPMS) {
    "use strict";

    class NotificationService {
        #store;

        constructor(store) {
            this.#store = store;
        }

        sendNotification(recipientId, channel, subject, message) {
            const id = this.#store.generateId("NTF", this.#store.notifications, "id");
            const entry = {
                id,
                timestamp: this.#store.getCurrentDateTime(),
                channel: channel || "Email/SMS",
                recipient: String(recipientId || "Unknown"),
                eventType: String(subject || "Notification"),
                message: String(message || "")
            };
            this.#store.notifications.unshift(entry);
            return entry;
        }
    }

    SCPMS.NotificationService = NotificationService;
})(window.SCPMS = window.SCPMS || {});
