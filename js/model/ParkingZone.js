/**
 * @file ParkingZone.js
 * @description Domain model encapsulating parking lot capacity, live occupancy, and counter health.
 * @layer Model
 * @solid SRP (zone capacity & occupancy invariants only)
 * @trace UC10, UC19, FR04, FR11, NFR3, AT-07, AT-16
 *
 * Key public methods:
 * - getFreeSpaces()            : Returns remaining available spaces (>= 0).
 * - isAvailable()              : Returns true when at least one free space exists.
 * - incrementOccupancy(ts)     : Records a vehicle entry up to capacity.
 * - decrementOccupancy(ts)     : Records a vehicle exit down to zero.
 * - updateCapacity(newCap)     : Updates total capacity if >= current occupancy.
 * - setCounterOffline(offline) : Toggles sensor counter offline/online ("Estimated" tag).
 */
(function (SCPMS) {
    "use strict";

    class ParkingZone {
        #zoneId;
        #zoneName;
        #totalCapacity;
        #currentOccupancy;
        #isFacultyOnly;
        #accessLabel;
        #counterOnline;
        #lastUpdatedAt;

        constructor(zoneId, zoneName, totalCapacity, currentOccupancy, isFacultyOnly, accessLabel = "", counterOnline = true, lastUpdatedAt = "") {
            this.#zoneId = String(zoneId || "").trim();
            this.#zoneName = String(zoneName || "").trim();
            this.#totalCapacity = Math.max(0, Number(totalCapacity) || 0);
            this.#currentOccupancy = Math.max(0, Math.min(this.#totalCapacity, Number(currentOccupancy) || 0));
            this.#isFacultyOnly = Boolean(isFacultyOnly);
            this.#accessLabel = accessLabel || (this.#isFacultyOnly ? "Faculty Only" : "All Permits");
            this.#counterOnline = counterOnline !== false;
            this.#lastUpdatedAt = String(lastUpdatedAt || "");
        }

        get zoneId() { return this.#zoneId; }
        get zoneName() { return this.#zoneName; }
        get totalCapacity() { return this.#totalCapacity; }
        get currentOccupancy() { return this.#currentOccupancy; }
        get isFacultyOnly() { return this.#isFacultyOnly; }
        get accessLabel() { return this.#accessLabel; }
        get counterOnline() { return this.#counterOnline; }
        get lastUpdatedAt() { return this.#lastUpdatedAt; }

        getFreeSpaces() {
            return Math.max(0, this.#totalCapacity - this.#currentOccupancy);
        }

        isAvailable() {
            return this.getFreeSpaces() > 0;
        }

        incrementOccupancy(timestamp = "") {
            if (this.#currentOccupancy >= this.#totalCapacity) return false;
            this.#currentOccupancy += 1;
            if (timestamp) this.#lastUpdatedAt = timestamp;
            return true;
        }

        decrementOccupancy(timestamp = "") {
            if (this.#currentOccupancy <= 0) return false;
            this.#currentOccupancy -= 1;
            if (timestamp) this.#lastUpdatedAt = timestamp;
            return true;
        }

        updateCapacity(newCapacity) {
            const cap = Number(newCapacity);
            if (Number.isNaN(cap) || cap < 0 || cap < this.#currentOccupancy) return false;
            this.#totalCapacity = cap;
            return true;
        }

        setCounterOffline(isOffline) {
            this.#counterOnline = !Boolean(isOffline);
        }

        restoreSnapshot(occupancy, lastUpdatedAt) {
            this.#currentOccupancy = Math.max(0, Math.min(this.#totalCapacity, Number(occupancy) || 0));
            this.#lastUpdatedAt = String(lastUpdatedAt || "");
        }

        toJSON() {
            return {
                zoneId: this.#zoneId,
                zoneName: this.#zoneName,
                totalCapacity: this.#totalCapacity,
                currentOccupancy: this.#currentOccupancy,
                isFacultyOnly: this.#isFacultyOnly,
                accessLabel: this.#accessLabel,
                counterOnline: this.#counterOnline,
                lastUpdatedAt: this.#lastUpdatedAt
            };
        }
    }

    SCPMS.ParkingZone = ParkingZone;
})(window.SCPMS = window.SCPMS || {});
