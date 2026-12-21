/**
 * @file IStorage.js
 * @description Abstract storage contract defining persistence and JSON backup operations.
 * @layer Interface
 * @solid ISP (Interface Segregation — persistence methods only), DIP (Dependency Inversion — controllers depend on this abstraction)
 * @trace UC01–UC20, Local JSON Data Management (5 pts)
 *
 * Key public methods:
 * - loadAll()            : Hydrates in-memory domain objects from storage.
 * - saveAll()            : Persists current domain state as structured JSON.
 * - resetToSeed()        : Restores default Phase 3 evaluation seed data.
 * - exportJson()         : Serializes the current database to a formatted JSON string.
 * - importJson(jsonText) : Validates and restores database state from a JSON string.
 */
(function (SCPMS) {
    "use strict";

    class IStorage {
        constructor() {
            if (new.target === IStorage) {
                throw new Error("IStorage is an abstract interface and cannot be instantiated directly.");
            }
        }

        loadAll() {
            throw new Error("IStorage.loadAll() must be implemented by a concrete subclass.");
        }

        saveAll() {
            throw new Error("IStorage.saveAll() must be implemented by a concrete subclass.");
        }

        resetToSeed() {
            throw new Error("IStorage.resetToSeed() must be implemented by a concrete subclass.");
        }

        exportJson() {
            throw new Error("IStorage.exportJson() must be implemented by a concrete subclass.");
        }

        importJson(jsonText) {
            throw new Error("IStorage.importJson() must be implemented by a concrete subclass.");
        }
    }

    SCPMS.IStorage = IStorage;
})(window.SCPMS = window.SCPMS || {});
