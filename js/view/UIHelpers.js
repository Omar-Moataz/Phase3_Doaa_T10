/**
 * @file UIHelpers.js
 * @description Shared pure UI rendering helpers: banners, modals, QR SVG, 2D animated barrier SVG, and formatters.
 * @layer View
 * @solid SRP (shared presentation utilities only — zero business logic)
 * @trace UI Theme, FR04, UC08, NFR6
 *
 * Key public methods:
 * - esc(str)                    : Escapes HTML special characters safely.
 * - money(val)                  : Formats numeric amounts as EGP currency strings.
 * - formatPlate(plate)          : Applies optional PDPL privacy masking via PlateNormalizer.
 * - formatApprovalStatus(s)     : Formats vehicle approval status in consistent Title Case.
 * - statusPill(status)          : Returns tinted rounded status pill HTML.
 * - renderQrSvg(code, size)     : Generates deterministic inline SVG QR code.
 * - renderBarrierSvg(outcome)   : Renders animated 2D gate barrier schematic SVG.
 * - renderParkingLotsCard()     : Builds shared Live Availability table HTML for all 6 lots.
 * - showBanner() / openModal()  : Controls flat dismissible banner and modal dialog chrome.
 */
(function (SCPMS) {
    "use strict";

    class UIHelpers {
        #store;
        #normalizer;

        constructor(store, normalizer) {
            this.#store = store;
            this.#normalizer = normalizer;
            this.banner = document.getElementById("statusBanner");
            this.bannerText = document.getElementById("statusBannerText");
            this.modalBackdrop = document.getElementById("modalBackdrop");
            this.modalTitle = document.getElementById("modalTitle");
            this.modalBody = document.getElementById("modalBody");
        }

        esc(str) {
            return String(str ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");
        }

        money(val) {
            return `${Number(val || 0).toFixed(2)} EGP`;
        }

        formatPlate(plate) {
            return this.#normalizer.maskPlate(plate, this.#store.privacyMaskPlates);
        }

        formatApprovalStatus(status) {
            const s = String(status || "").toLowerCase();
            if (s === "pending") return "Pending Approval";
            if (s === "approved") return "Approved";
            if (s === "under review") return "Under Review";
            if (s === "rejected") return "Rejected";
            return status;
        }

        statusPill(status) {
            const s = String(status || "").toLowerCase();
            if (["open", "active", "active / verified", "approved", "paid", "manual override approved", "waived", "pass", "online", "exit granted"].includes(s)) {
                return `<span class="pill pill-ok">${this.esc(status)}</span>`;
            }
            if (["faculty only", "limited", "pending", "pending approval", "under review", "pending payment", "pending eligibility", "under appeal", "pending guard review", "partially refunded", "guard review", "estimated"].includes(s)) {
                return `<span class="pill pill-warn">${this.esc(status)}</span>`;
            }
            if (["staff only", "visitor", "visitors", "reduced", "refunded", "info"].includes(s)) {
                return `<span class="pill pill-info">${this.esc(status)}</span>`;
            }
            if (["full", "denied", "rejected", "expired", "failed", "issued (unpaid)", "unpaid", "ineligible", "manual override denied", "fail", "offline", "inactive", "cancelled", "deactivated"].includes(s)) {
                return `<span class="pill pill-err">${this.esc(status)}</span>`;
            }
            return `<span class="pill pill-neutral">${this.esc(status)}</span>`;
        }

        showBanner(message, kind = "info") {
            this.banner.className = `status-banner ${kind}`;
            this.bannerText.textContent = message;
            this.banner.classList.remove("hidden");
        }

        clearBanner() {
            this.banner.classList.add("hidden");
        }

        openModal(title, html, onBind) {
            this.modalTitle.textContent = title;
            this.modalBody.innerHTML = html;
            this.modalBackdrop.classList.remove("hidden");
            if (onBind) onBind(this.modalBody);
        }

        closeModal() {
            this.modalBackdrop.classList.add("hidden");
            this.modalBody.innerHTML = "";
        }

        bindFillLinks(container) {
            container.querySelectorAll("[data-fill-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const el = document.getElementById(btn.dataset.fillId);
                    if (el) {
                        el.value = btn.dataset.fillVal;
                        el.focus();
                    }
                });
            });
        }

        renderQrSvg(codeText, size = 98) {
            const dim = 21;
            const text = String(codeText || "SCPMS");
            let hash = 2166136261;
            for (let i = 0; i < text.length; i++) {
                hash ^= text.charCodeAt(i);
                hash = Math.imul(hash, 16777619);
            }

            const isFinder = (r, c) => {
                const inCorner = (rr, cc) => rr >= 0 && rr < 7 && cc >= 0 && cc < 7;
                const draw = (rr, cc) => rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4);
                if (inCorner(r, c)) return draw(r, c);
                if (inCorner(r, c - (dim - 7))) return draw(r, c - (dim - 7));
                if (inCorner(r - (dim - 7), c)) return draw(r - (dim - 7), c);
                return null;
            };

            let rects = "";
            for (let r = 0; r < dim; r++) {
                for (let c = 0; c < dim; c++) {
                    const finder = isFinder(r, c);
                    const dark = finder !== null ? finder : (((Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 28) & 1) === 1);
                    if (dark) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#1E2421"/>`;
                }
            }
            return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" aria-label="QR Code ${this.esc(text)}"><rect width="${dim}" height="${dim}" fill="#FFFFFF"/>${rects}</svg>`;
        }

        renderBarrierSvg(outcome) {
            if (outcome === "approved") {
                return `
                    <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Barrier Open">
                        <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                        <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                        <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                        <circle cx="43" cy="76" r="4" fill="#10B981" stroke="#047857" stroke-width="1"/>
                        <g class="barrier-arm-group barrier-open-anim" style="transform-origin: 46px 76px;">
                            <rect x="46" y="72" width="76" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                            <rect x="58" y="72.5" width="10" height="7" fill="#10B981"/>
                            <rect x="78" y="72.5" width="10" height="7" fill="#10B981"/>
                            <rect x="98" y="72.5" width="10" height="7" fill="#10B981"/>
                        </g>
                        <g class="barrier-car-pass">
                            <rect x="118" y="88" width="42" height="14" rx="3" fill="#14452F" stroke="#0F3524" stroke-width="1"/>
                            <rect x="125" y="82" width="24" height="8" rx="2" fill="#14452F"/>
                            <circle cx="127" cy="103" r="3.5" fill="#1E2421"/>
                            <circle cx="151" cy="103" r="3.5" fill="#1E2421"/>
                        </g>
                        <path d="M188 92 L188 46 M183 52 L188 45 L193 52" fill="none" stroke="#047857" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                `;
            }
            if (outcome === "flagged") {
                return `
                    <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Manual Guard Review">
                        <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                        <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                        <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                        <circle class="barrier-guard-lamp" cx="43" cy="76" r="4" fill="#D97706" stroke="#B45309" stroke-width="1" style="transform-origin: 43px 76px;"/>
                        <rect x="46" y="72" width="102" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                        <rect x="60" y="72.5" width="12" height="7" fill="#D97706"/>
                        <rect x="86" y="72.5" width="12" height="7" fill="#D97706"/>
                        <rect x="112" y="72.5" width="12" height="7" fill="#D97706"/>
                        <text x="158" y="80" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B45309">GUARD</text>
                    </svg>
                `;
            }
            if (outcome === "denied") {
                return `
                    <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Barrier Closed — Access Denied">
                        <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                        <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                        <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                        <circle cx="43" cy="76" r="4" fill="#DC2626" stroke="#B91C1C" stroke-width="1"/>
                        <g class="barrier-arm-group barrier-deny-anim" style="transform-origin: 46px 76px;">
                            <rect x="46" y="72" width="102" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                            <rect x="60" y="72.5" width="12" height="7" fill="#DC2626"/>
                            <rect x="86" y="72.5" width="12" height="7" fill="#DC2626"/>
                            <rect x="112" y="72.5" width="12" height="7" fill="#DC2626"/>
                        </g>
                        <text x="158" y="80" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B91C1C">LOCKED</text>
                    </svg>
                `;
            }
            return `
                <svg viewBox="0 0 240 124" width="240" height="124" aria-label="Barrier Standby">
                    <line x1="20" y1="110" x2="220" y2="110" stroke="#94A3B8" stroke-width="1.5"/>
                    <rect x="64" y="94" width="110" height="12" rx="2" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
                    <rect x="34" y="66" width="18" height="44" rx="2" fill="#E2E8F0" stroke="#334155" stroke-width="1.5"/>
                    <circle cx="43" cy="76" r="4" fill="#94A3B8" stroke="#475569" stroke-width="1"/>
                    <rect x="46" y="72" width="102" height="8" rx="2" fill="#FFFFFF" stroke="#1E2421" stroke-width="1.3"/>
                    <rect x="60" y="72.5" width="12" height="7" fill="#94A3B8"/>
                    <rect x="86" y="72.5" width="12" height="7" fill="#94A3B8"/>
                    <rect x="112" y="72.5" width="12" height="7" fill="#94A3B8"/>
                </svg>
            `;
        }

        renderParkingLotsCard() {
            return `
                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">Campus Parking Lots &mdash; Live Availability</h2>
                        <span class="pill pill-ok">Updated on event (&lt; 1s NFR3)</span>
                    </div>
                    <div class="table-wrap">
                        <table class="ruled">
                            <thead>
                                <tr>
                                    <th>Lot</th>
                                    <th>Access</th>
                                    <th>Free / Capacity</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${this.#store.zones.map((z) => {
                                    const free = z.getFreeSpaces();
                                    const pct = z.totalCapacity > 0 ? Math.round((free / z.totalCapacity) * 100) : 0;
                                    const fillClass = free === 0 ? "full" : (pct <= 25 ? "warn" : "");
                                    let badge = "Open";
                                    if (!z.counterOnline) badge = "Estimated";
                                    else if (free === 0) badge = "Full";
                                    else if (z.accessLabel === "Faculty Only") badge = "Faculty Only";
                                    else if (z.accessLabel === "Staff Only") badge = "Staff Only";
                                    else if (z.accessLabel === "Visitors") badge = "Visitor";
                                    else if (pct <= 25) badge = "Limited";

                                    return `
                                        <tr>
                                            <td><strong>${this.esc(z.zoneName)}</strong></td>
                                            <td>${this.esc(z.accessLabel)}</td>
                                            <td class="occ-cell">
                                                <div class="occ-num">${free} / ${z.totalCapacity}</div>
                                                <div class="occ-track"><div class="occ-fill ${fillClass}" style="width:${Math.min(100, pct)}%;"></div></div>
                                            </td>
                                            <td>
                                                ${this.statusPill(badge)}
                                                ${!z.counterOnline ? `<div class="small muted mono" style="margin-top:3px;">As of ${this.esc(z.lastUpdatedAt || "last sync")}</div>` : ""}
                                            </td>
                                        </tr>
                                    `;
                                }).join("")}
                            </tbody>
                        </table>
                    </div>
                    <p class="table-note">Occupancy counts updated via gate entry-minus-exit counters. Last action refresh: <span class="mono">${this.esc(this.#store.getCurrentTime())}</span>.</p>
                </div>
            `;
        }
    }

    SCPMS.UIHelpers = UIHelpers;
})(window.SCPMS = window.SCPMS || {});
