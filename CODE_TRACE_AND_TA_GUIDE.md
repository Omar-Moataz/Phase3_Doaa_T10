# SCPMS — Code Trace & TA Defense Guide (100% Web-Only Modular Architecture)

Use this guide during the **Phase 3 Software Engineering TA Defense** to trace any user action straight to the exact file, class, and method in seconds.

---

## 1. "When X Happens → Exact File & Function Chain" Trace Table

| User Action / Scenario | Exact File & Method Execution Chain |
| :--- | :--- |
| **Gate opens via ANPR or QR (`UC08`, `AT-08`)** | `js/view/GateConsoleView.js::render()` → `js/controller/GateController.js::processGateCheck()` → `js/service/PlateNormalizer.js::normalizePlate()` → `js/controller/GateController.js::handleVehicleEntry()` → `js/model/AccessPass.js::validateForZone()` (overridden in `ParkingPermit.js` / `VisitorPass.js`) → `js/model/Gate.js::openBarrier()` → `js/model/ParkingZone.js::incrementOccupancy()` → `js/model/GateLog.js` → `js/storage/LocalStorageStore.js::saveAll()` |
| **Gate exit & live free-space update (`AT-07`)** | `js/view/GateConsoleView.js::render()` → `js/controller/GateController.js::processGateCheck()` → `js/controller/GateController.js::handleVehicleExit()` → `js/model/Gate.js::openBarrier()` → `js/model/ParkingZone.js::decrementOccupancy()` → `js/model/GateLog.js` → `js/storage/LocalStorageStore.js::saveAll()` |
| **Low-confidence ANPR / offline gate guard review (`UC09`, `AT-10`)** | `js/view/GateConsoleView.js::render()` → `js/controller/GateController.js::processGateCheck()` → `js/model/Gate.js::verifyPlate()` → `js/model/GateLog.js::flagForManualReview()` → `js/view/RoleDashboardView.js::renderEnforcement()` → `js/controller/GateController.js::resolveManualGuardReview()` → `js/model/GateLog.js::approveManualOverride()` / `js/model/GateLog.js::denyManualOverride()` → `js/storage/LocalStorageStore.js::saveAll()` |
| **Create new user & SIS/HR deactivation (`UC01`, `AT-01`, `AT-02`)** | `js/view/AuthView.js::openCreateAccountModal()` → `js/controller/AuthController.js::createAccount()` → `js/service/NotificationService.js::sendNotification()` (Visitor token) → `js/storage/LocalStorageStore.js::saveAll()` · Deactivation: `js/view/RoleDashboardView.js::renderAdminPolicies()` → `js/controller/AuthController.js::toggleSisHrStatus()` → `js/model/UniversityMember.js::deactivateAccount()` → `js/storage/LocalStorageStore.js::deactivateMemberPermits()` → `js/model/AccessPass.js::deactivate()` |
| **Register, review, approve, reject & resubmit vehicle (`UC02`, `UC03`, `AT-04`)** | Register: `js/view/RoleDashboardView.js::renderVehiclesPermits()` → `js/controller/VehicleController.js::registerVehicle()` → `js/service/PlateNormalizer.js::normalizePlate()` → `js/model/Vehicle.js` · Review/Decide: `js/view/RoleDashboardView.js::renderAdminPolicies()` → `js/controller/VehicleController.js::startVehicleReview()` → `js/model/Vehicle.js::submitForReview()` · `js/controller/VehicleController.js::approveVehicle()` → `js/model/Vehicle.js::approve()` · `js/controller/VehicleController.js::rejectVehicle()` → `js/model/Vehicle.js::reject()` · Resubmit/Edit: `js/controller/VehicleController.js::resubmitVehicle()` → `js/model/Vehicle.js::resubmit()` · `js/controller/VehicleController.js::editVehicle()` → `js/model/Vehicle.js::editDetails()` |
| **Apply / renew permit & PCI-DSS checkout / decline (`UC04`, `UC05`, `UC16`, `AT-14`)** | `js/view/RoleDashboardView.js::renderVehiclesPermits()` → `js/controller/PermitController.js::applyForPermit()` / `js/controller/PermitController.js::renewPermit()` → `js/model/ParkingPermit.js::markPendingPayment()` → `js/service/CardPaymentService.js::pay()` → `js/model/PaymentTransaction.js::recordPayment()` → `js/model/ParkingPermit.js::activate()` → `js/service/NotificationService.js::sendNotification()` → `js/storage/LocalStorageStore.js::saveAll()` |
| **Visitor one-time link self-registration & staff sponsorship (`UC06`, `UC07`, `AT-03`, `AT-05`, `AT-06`)** | Token Login: `js/view/AuthView.js::render()` → `js/controller/AuthController.js::loginVisitorToken()` → `js/model/Visitor.js::authenticate()` → `js/model/Visitor.js::validateOneTimeToken()` → `js/model/Visitor.js::consumeToken()` · Self-Reg: `js/controller/PermitController.js::requestVisitorPass()` → `js/service/CardPaymentService.js::pay()` → `js/model/VisitorPass.js` · Sponsor: `js/controller/PermitController.js::sponsorVisitorPass()` → `js/model/UniversityMember.js::sponsorVisitorPass()` → `js/model/VisitorPass.js::approveByHost()` |
| **Citation photo check, pay, appeal, adjudication & refund (`UC11`–`UC17`, `AT-11`–`AT-15`)** | Issue: `js/view/RoleDashboardView.js::renderEnforcement()` → `js/controller/CitationAppealController.js::lookupPlateStatus()` / `js/controller/CitationAppealController.js::issueCitation()` → `js/model/EnforcementOfficer.js::issueCitation()` → `js/model/Citation.js` · Pay: `js/controller/CitationAppealController.js::payCitation()` → `js/model/Citation.js::markPaid()` · Appeal: `js/controller/CitationAppealController.js::submitAppeal()` → `js/model/Citation.js::markUnderAppeal()` → `js/model/Appeal.js` · Adjudicate: `js/view/RoleDashboardView.js::renderAppealsReview()` → `js/controller/CitationAppealController.js::adjudicateAppeal()` → `js/model/Citation.js::applyAdjudication()` → `js/model/Appeal.js::submitDecision()` · Refund: `js/view/RoleDashboardView.js::renderFinanceRefunds()` → `js/controller/AdminFinanceController.js::processRefund()` → `js/service/CardPaymentService.js::refund()` → `js/model/PaymentTransaction.js::recordRefund()` → `js/model/Citation.js::markRefunded()` |
| **Zone capacity, policy rates, CSV/JSON backup, 500-tx benchmark & PDPL purge (`UC19`, `UC20`, `NFR1`, `NFR6`, `AT-16`, `AT-17`)** | Capacity/Rates: `js/controller/AdminFinanceController.js::updateZoneCapacity()` → `js/model/ParkingZone.js::updateCapacity()` · `js/controller/AdminFinanceController.js::updateSystemRates()` → `js/storage/LocalStorageStore.js::syncGateThresholds()` · CSV: `js/service/ReportExporter.js::generateOccupancyReport()` / `js/service/ReportExporter.js::generateFinancialReport()` → `js/service/ReportExporter.js::downloadCsv()` · JSON: `js/storage/LocalStorageStore.js::exportJson()` / `js/storage/LocalStorageStore.js::importJson()` → `js/service/ReportExporter.js::downloadJson()` · NFR1/NFR6: `js/view/NfrSecurityView.js::render()` → `js/controller/NfrComplianceController.js::runPeakLoadBenchmark()` / `js/controller/NfrComplianceController.js::togglePlatePrivacyMask()` / `js/controller/NfrComplianceController.js::purgeClosedVisitorRecords()` |

---

## 2. Complete Modular File Directory Map (40 JS Files)

### Root Files
- `scpms.html` — Offline web entry point (double-click to open; loads CSS + all 40 JS files in dependency order on `window.SCPMS`).
- `css/style.css` — Cairo University Heritage Green (`#14452F`), Academic Gold (`#B8902E`), warm paper (`#FAF9F6`), responsive layout & lightweight event-driven animations.

### `js/interfaces/` (2 files)
- `js/interfaces/IStorage.js` — Abstract persistence contract (`loadAll`, `saveAll`, `resetToSeed`, `exportJson`, `importJson`).
- `js/interfaces/IPaymentMethod.js` — Abstract payment strategy contract (`pay`, `refund`, `getMethodName`).

### `js/model/` (17 files — zero DOM, zero `localStorage`)
- `js/model/User.js` — Abstract base class for all authenticated users.
- `js/model/UniversityMember.js` — Student (`S1`) and Staff/Faculty Host (`S2`/`S8`) model with SIS/HR active status.
- `js/model/Visitor.js` — External Visitor (`S3`) model with single-use expiring token.
- `js/model/EnforcementOfficer.js` — Officer/Gate Guard (`S4`) model with badge number and assigned zone.
- `js/model/SecuritySupervisor.js` — Security Supervisor (`S7`) model for appeal adjudication.
- `js/model/ParkingAdministrator.js` — Parking Administrator (`S5`) model with full admin tabs.
- `js/model/FinanceStaff.js` — Finance Staff (`S6`) model for ledger auditing and refunds.
- `js/model/Vehicle.js` — Vehicle registration details and approval state machine.
- `js/model/AccessPass.js` — Abstract base class for digital campus passes.
- `js/model/ParkingPermit.js` — Member parking permit state machine (`pending eligibility` → `pending payment` → `active` / `expired` / `cancelled` / `deactivated`).
- `js/model/VisitorPass.js` — Temporary visitor pass (paid self-registration or staff-sponsored).
- `js/model/ParkingZone.js` — Lot capacity, live occupancy, and sensor counter online/offline state.
- `js/model/Gate.js` — Physical barrier gate state, ANPR confidence check, QR check, and offline mode.
- `js/model/GateLog.js` — Gate access audit log and manual guard override transitions.
- `js/model/Citation.js` — Digital violation citation with fine and appeal/payment/refund transitions.
- `js/model/Appeal.js` — Citation appeal record and supervisor decision.
- `js/model/PaymentTransaction.js` — Hosted payment & refund ledger record (strictly zero card digits).

### `js/service/` (4 files)
- `js/service/CardPaymentService.js` — Simulated PCI-DSS payment gateway extending `IPaymentMethod`.
- `js/service/PlateNormalizer.js` — Latin/Arabic license plate normalizer (`A8`) and PDPL plate masking (`NFR6`).
- `js/service/NotificationService.js` — Logs automated Email/SMS notifications (`UC18` / `X6`).
- `js/service/ReportExporter.js` — Generates occupancy/financial CSV reports (`UC20`) and triggers offline CSV/JSON downloads.

### `js/storage/` (2 files)
- `js/storage/SeedData.js` — Default Phase 3 seed dataset (`U1`–`U7`, `F1`, `V1`–`V3`, `P1`–`P2`, `Z1`–`Z6`, `G1`–`G6`, `CIT1`, `TX1`).
- `js/storage/LocalStorageStore.js` — Concrete `IStorage` JSON persistence engine with `exportJson()`, `importJson()`, and entity lookups.

### `js/controller/` (7 files)
- `js/controller/AuthController.js` — SSO login, single-use visitor token login, account creation, SIS/HR toggle, contact updates, logout.
- `js/controller/VehicleController.js` — Vehicle registration, review, approval, rejection, resubmission, and edits.
- `js/controller/PermitController.js` — Permit application, retry, cancel, renew, visitor self-registration, and staff sponsorship.
- `js/controller/GateController.js` — Gate ANPR/QR verification, entry/exit occupancy updates, manual guard overrides, offline toggles.
- `js/controller/CitationAppealController.js` — Plate status lookup, citation issuance, fine payment, appeal submission, and adjudication.
- `js/controller/AdminFinanceController.js` — Zone capacities, policy rates, refunds, financial summaries, and CSV report orchestration.
- `js/controller/NfrComplianceController.js` — 500-tx peak-load benchmark (`NFR1`), PDPL plate masking, and closed visitor purge (`NFR6`).

### `js/view/` (6 files — pure UI rendering)
- `js/view/UIHelpers.js` — Shared banners, modals, QR SVG, animated 2D barrier SVG, status pills, live availability card.
- `js/view/AuthView.js` — Sign-In screen, Visitor Token tab, Demo Accounts table, and Create Account modal.
- `js/view/RoleDashboardView.js` — All 7 role dashboards (including Admin CSV & JSON backup/restore buttons).
- `js/view/GateConsoleView.js` — Gate Hardware Console simulator, barrier animation, latency telemetry, and logs.
- `js/view/NfrSecurityView.js` — `NFR & Security` monitor, benchmark UI, gate toggles, PDPL controls, and notification log.
- `js/view/TestRunnerView.js` — `System Tests` tab displaying live 18/18 results and animated progress bar.

### `js/tests/`, Python CLI & Bootstrap
- `js/tests/AcceptanceTestSuite.js` — xUnit-style automated acceptance suite executing `AT-01`–`AT-18` in an isolated sandbox.
- `tests/test_acceptance.py` — Standard-library Python `unittest` runner executing `AT-01`–`AT-18` plus OOP abstraction & zero-CORS checks via headless Edge/Chrome (`python -m unittest discover -s tests -v`).
- `js/app.js` — Composition Root (DIP) wiring dependencies on `DOMContentLoaded` and rendering polymorphic role navigation.

---

## 3. Phase 3 Rubric & OOP / SOLID Defense Matrix

| Rubric Criterion | Exact Evidence (Files & Methods) |
| :--- | :--- |
| **Encapsulation** | Native private fields (`#field`) in all 17 models — e.g., `js/model/ParkingZone.js` (`#currentOccupancy`, `incrementOccupancy()`, `updateCapacity()`), `js/model/Citation.js` (`#fineAmount`, `applyAdjudication()`), `js/model/PaymentTransaction.js` (`#refundedAmount`, `recordRefund()`). Explicit `toJSON()` on every model controls serialization. |
| **Abstraction** | `js/model/User.js`, `js/model/AccessPass.js`, `js/interfaces/IStorage.js`, and `js/interfaces/IPaymentMethod.js` throw on direct instantiation (`new.target`) and declare abstract methods subclasses must override. |
| **Inheritance** | 6 roles extend `User` (`UniversityMember`, `Visitor`, `EnforcementOfficer`, `SecuritySupervisor`, `ParkingAdministrator`, `FinanceStaff`); 2 passes extend `AccessPass` (`ParkingPermit`, `VisitorPass`); `CardPaymentService` extends `IPaymentMethod`; `LocalStorageStore` extends `IStorage`. |
| **Polymorphism** | `js/app.js` calls `getDashboardTabs()` and `getDefaultView()` directly on `#currentUser`; `js/controller/AuthController.js::loginSSO()` calls `user.authenticate()`; `js/controller/GateController.js::handleVehicleEntry()` calls `pass.validateForZone()` on any `AccessPass`. |
| **MVC Architecture** | Models: `js/model/*` (zero DOM/`localStorage`) · Views: `js/view/*` (zero business logic) · Controllers: `js/controller/*` (1 controller per feature domain). |
| **S — Single Responsibility** | Each domain class, service (`PlateNormalizer`, `NotificationService`, `ReportExporter`), controller (7 files), and screen view (6 files) owns one clear responsibility. |
| **O — Open/Closed** | Add new payment gateways (e.g., `FawryPaymentService`) by extending `js/interfaces/IPaymentMethod.js`, or new user/pass types by extending `User` / `AccessPass` without editing controller logic. |
| **L — Liskov Substitution** | Any `User` subclass substitutes seamlessly in `AuthController` and `app.js`; `ParkingPermit` and `VisitorPass` substitute cleanly in `GateController`. |
| **I — Interface Segregation** | Minimal focused contracts: `js/interfaces/IStorage.js` (persistence only) and `js/interfaces/IPaymentMethod.js` (payments/refunds only). |
| **D — Dependency Inversion** | `js/app.js` instantiates `LocalStorageStore` and `CardPaymentService` once and injects them into controllers. |
| **Data Management (5 pts)** | Structured JSON persistence in `localStorage` via `js/storage/LocalStorageStore.js`, plus Admin **Export Database JSON**, **Import Database JSON**, and CSV report downloads (`js/service/ReportExporter.js`). |
| **Automated Testing (+10 Bonus)** | `js/tests/AcceptanceTestSuite.js` (`setUp()`, `tearDown()`, `assertEqual()`, `assertTrue()`, `runAll()`) runs all 18 tests (`AT-01`–`AT-18`) in the **System Tests** tab, and `tests/test_acceptance.py` runs all 18 tests + OOP/CORS audit via `python -m unittest discover -s tests -v`. |
