/**
 * @file PlateNormalizer.js
 * @description Utility service for license plate normalization (Assumption A8) and PDPL masking (NFR6).
 * @layer Service
 * @solid SRP (single responsibility — plate string normalization and privacy masking)
 * @trace Assumption A8, UC02, UC08, NFR6, AT-04
 *
 * Key public methods:
 * - normalizePlate(rawPlate)   : Strips spaces/dashes, uppercases Latin, maps Arabic letters & Arabic-Indic digits.
 * - maskPlate(plate, enabled)  : Masks leading characters when PDPL privacy mode is active.
 */
(function (SCPMS) {
    "use strict";

    const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
    const ARABIC_LETTERS = {
        "ا": "A", "أ": "A", "إ": "A", "آ": "A",
        "ب": "B", "ت": "T", "ث": "TH", "ج": "G",
        "ح": "H", "خ": "KH", "د": "D", "ذ": "Z",
        "ر": "R", "ز": "Z", "س": "S", "ش": "SH",
        "ص": "S", "ض": "D", "ط": "T", "ظ": "Z",
        "ع": "E", "غ": "GH", "ف": "F", "ق": "Q",
        "ك": "K", "ل": "L", "م": "M", "ن": "N",
        "ه": "H", "و": "W", "ي": "Y", "ى": "Y"
    };

    class PlateNormalizer {
        normalizePlate(rawPlate) {
            let out = "";
            const str = String(rawPlate || "").trim();
            for (let i = 0; i < str.length; i++) {
                const ch = str[i];
                const dIdx = ARABIC_DIGITS.indexOf(ch);
                if (dIdx >= 0) {
                    out += String(dIdx);
                } else if (ARABIC_LETTERS[ch]) {
                    out += ARABIC_LETTERS[ch];
                } else if (/[a-zA-Z0-9]/.test(ch)) {
                    out += ch.toUpperCase();
                }
            }
            return out;
        }

        maskPlate(plate, enabled = false) {
            const p = String(plate || "");
            if (!enabled || p.length <= 3) return p;
            return `${"*".repeat(p.length - 3)}${p.slice(-3)}`;
        }
    }

    SCPMS.PlateNormalizer = PlateNormalizer;
})(window.SCPMS = window.SCPMS || {});
