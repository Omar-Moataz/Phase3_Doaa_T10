# Smart Campus Parking & Permit Management System (SCPMS) — Phase 3

A **100% Web-Only, Offline-Ready Cairo University Institutional Web Portal** (`scpms.html`) built with **modular Vanilla JavaScript (zero CORS, zero build step)**, demonstrating **all 4 OOP principles**, **all 5 SOLID principles**, **strict MVC separation**, **local JSON/CSV persistence**, and **18 automated acceptance tests (`AT-01`–`AT-18`)** for the Cairo University (FCAI) Software Engineering Course Project (Team 10).

---

## Team Members

| # | Name | ID |
|---|---|---|
| 1 | Youssef Saber Abdelrahim Mohamed | 20255084 |
| 2 | Adham Ahmed Hamdy Kotb | 20256007 |
| 3 | Youssef Ahmed Ibrahim Metwally | 20256014 |
| 4 | Omar Moataz Abdel Moneim Sayed | 20255019 |
| 5 | Mostafa Gamal Attia Elashkar | 20255034 |

---

## 1. Quick Start (Double-Click Offline Launch)

No server, compiler, or Node.js installation is required:

```powershell
# Double-click scpms.html in the project root, or run:
start scpms.html
```

- All 40 modular JavaScript files register cleanly on the single `window.SCPMS` namespace (zero `<script type="module">`, zero CORS errors on `file://`).
- Open **[CODE_TRACE_AND_TA_GUIDE.md](CODE_TRACE_AND_TA_GUIDE.md)** for instant **"When X Happens → Exact File & Method Chain"** tracing during TA defense.

---

## 2. Project Structure (1 File per Class / 1 File per Feature)

```text
Phase3_Doaa_T10/
├── scpms.html                    # Root entry point (double-click to open; inline SVG favicon)
├── css/
│   └── style.css                 # Cairo University Heritage Green & Academic Gold theme
├── README.md                     # Project overview, team table, OOP/SOLID map, and run guide
├── CODE_TRACE_AND_TA_GUIDE.md    # Instant TA defense trace table & Phase 3 rubric matrix
├── TEST_IDS.txt                  # Quick Notepad-friendly test IDs cheat sheet
├── TEST_IDS_AND_DEMO_GUIDE.md    # Detailed demo scenarios & AT-01–AT-18 matrix
├── WEBSITE_USER_GUIDE.txt        # Step-by-step portal user guide
├── tests/                        # Python unittest automated acceptance suite
│   ├── __init__.py
│   └── test_acceptance.py        # Runs AT-01–AT-18 + OOP/CORS audit via headless Edge/Chrome
└── js/                           # 40 modular JS files (strict JSDoc headers, window.SCPMS)
    ├── app.js                    # Composition Root — Dependency Injection (DIP) & boot
    ├── interfaces/               # 2 abstract SOLID contracts (ISP & DIP)
    │   ├── IStorage.js
    │   └── IPaymentMethod.js
    ├── model/                    # 17 domain classes (native #private fields, zero DOM/storage)
    │   ├── User.js               # Abstract base class
    │   ├── UniversityMember.js   # extends User (Student S1 / Staff S2 & S8)
    │   ├── Visitor.js            # extends User (S3 single-use token)
    │   ├── EnforcementOfficer.js # extends User (S4 badge & zone)
    │   ├── SecuritySupervisor.js # extends User (S7 appeal adjudication)
    │   ├── ParkingAdministrator.js # extends User (S5 policies & approvals)
    │   ├── FinanceStaff.js       # extends User (S6 refunds & ledger)
    │   ├── Vehicle.js            # Vehicle approval state machine
    │   ├── AccessPass.js         # Abstract base class
    │   ├── ParkingPermit.js      # extends AccessPass
    │   ├── VisitorPass.js        # extends AccessPass
    │   ├── ParkingZone.js        # Capacity, occupancy & offline counter state
    │   ├── Gate.js               # Barrier, ANPR/QR verification & offline mode
    │   ├── GateLog.js            # Gate audit log & manual override transitions
    │   ├── Citation.js           # Citation fine, appeal & refund states
    │   ├── Appeal.js             # Appeal submission & supervisor decision
    │   └── PaymentTransaction.js # PCI-DSS ledger (zero card digits)
    ├── service/                  # 4 focused single-responsibility services
    │   ├── CardPaymentService.js # extends IPaymentMethod (OCP)
    │   ├── PlateNormalizer.js    # Latin/Arabic plate normalization (A8) & PDPL masking
    │   ├── NotificationService.js# Automated Email/SMS log (UC18 / X6)
    │   └── ReportExporter.js     # CSV report builder & offline CSV/JSON downloads
    ├── storage/                  # 2 persistence modules (Local JSON Data Management)
    │   ├── SeedData.js           # Default Phase 3 seed dataset
    │   └── LocalStorageStore.js  # extends IStorage (localStorage + exportJson/importJson)
    ├── controller/               # 7 feature-domain controllers (MVC)
    │   ├── AuthController.js
    │   ├── VehicleController.js
    │   ├── PermitController.js
    │   ├── GateController.js
    │   ├── CitationAppealController.js
    │   ├── AdminFinanceController.js
    │   └── NfrComplianceController.js
    ├── view/                     # 6 pure UI screen modules (zero business logic)
    │   ├── UIHelpers.js
    │   ├── AuthView.js
    │   ├── RoleDashboardView.js
    │   ├── GateConsoleView.js
    │   ├── NfrSecurityView.js
    │   └── TestRunnerView.js
    └── tests/
        └── AcceptanceTestSuite.js # xUnit-style suite: AT-01 through AT-18
```

---

## 3. OOP & SOLID Highlights

- **Encapsulation:** Native JS private fields (`#field`) with getters and validated state-transition methods in all 17 models, paired with explicit `toJSON()` serializers.
- **Abstraction:** `User`, `AccessPass`, `IStorage`, and `IPaymentMethod` throw on direct instantiation (`new.target`) and enforce overridden methods.
- **Inheritance & Polymorphism:** Controllers and `app.js` operate on base abstractions (`User.getDashboardTabs()`, `User.authenticate()`, `AccessPass.validateForZone()`, `IStorage`, `IPaymentMethod`).
- **Role-Based Access Control (RBAC / `NFR4`):** Student, Staff, Visitor, Supervisor, and Finance sessions see strictly their own permitted tabs. `Gate Console`, `NFR & Security`, and `System Tests` are available from the **Sign-In evaluation header** and the **Parking Administrator (`adm501`)** portal (plus `Gate Console` for **Officer `off301`**).

---

## 4. Pre-Seeded Accounts (`NFR5` — Zero Local Passwords)

- **Student (Active):** `stu101` *(Approved `V1` / `ABC123`, Active `P1`, Pending `V3` / `CAI909`, Unpaid `CIT1`)*
- **Student (Inactive):** `stu999` *(Tests `AT-02` SIS/HR access denial)*
- **Staff / Visitor Host:** `stf201` *(Approved `V2` / `STF456`, Expired Faculty Permit `P2`)*
- **Visitor One-Time Token:** `VIS-TOKEN-01` *(Single-use — tests `AT-03`)*
- **Enforcement Officer / Gate Guard:** `off301`
- **Security Supervisor:** `sup401`
- **Parking Administrator:** `adm501` *(Includes **Export Database JSON**, **Import Database JSON**, and Occupancy CSV)*
- **Finance Staff (`S6`):** `fin601` *(Includes Financial CSV)*

---

## 5. Automated & Manual Testing

- **Automated Acceptance Suite (`AT-01`–`AT-18`):**
  - **In-Browser:** Open `scpms.html` → click **System Tests** in the header (or log in as `adm501`) → click **Run All 18 Acceptance Tests**. All 18 tests run inside an isolated `localStorage` sandbox (`setUp()` / `tearDown()`) without modifying your live demo state.
  - **Python CLI (`unittest`):** Run `tests/test_acceptance.py` directly from the project root (zero external Python packages required; launches headless Edge/Chrome against `scpms.html?autorun_tests=1`):
    ```powershell
    python -m unittest discover -s tests -v
    # (Or if python is not on PATH: C:\msys64\mingw64\bin\python.exe -m unittest discover -s tests -v)
    ```
    Executes **19 tests** (`AT-01`–`AT-18` + OOP abstraction & zero-CORS audit).
- **Manual Testing & JSON Backup:** Follow `TEST_IDS_AND_DEMO_GUIDE.md` and `WEBSITE_USER_GUIDE.txt` to test every role, gate scenario, offline mode, NFR1 500-tx benchmark, PDPL purge, CSV reports, and JSON backup/restore.
