# Smart Campus Parking & Permit Management System (SCPMS) — Phase 3

A clean, readable **C++17** console-based prototype (`scpms.exe`) paired with an offline-ready **Cairo University Institutional Web Portal** (`web/scpms.html`), implementing **MVC architecture**, **OOP**, all **5 SOLID principles**, local **CSV persistence**, and **automated acceptance tests** for the Cairo University (FCAI) Software Engineering Course Project (Team 10).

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

## 1. Feature Parity Summary (`scpms.exe` & `web/scpms.html`)

| Capability | C++17 Console (`scpms.exe`) | Web Portal (`web/scpms.html`) |
|---|---|---|
| **Domain Classes (Section 11)** | Exact 16 classes + `FinanceStaff` (`S6`) | Exact 16 classes + `FinanceStaff` (`S6`) |
| **Use Cases & FRs** | `UC01`–`UC20`, `FR01`–`FR12` | `UC01`–`UC20`, `FR01`–`FR12` |
| **State Machines** | Vehicle, ParkingPermit, Citation & Appeal | Vehicle, ParkingPermit, Citation & Appeal |
| **Dynamic Account Creation (`UC01`)** | All 7 roles persisted to `data/users.csv` / `finance_accounts.csv` | All 7 roles persisted in `localStorage` |
| **Plate Normalization (`A8`)** | Strips spaces/dashes, uppercases Latin letters | Strips spaces/dashes, normalizes Arabic/Latin digits & letters |
| **SIS/HR Active/Inactive Toggle (`NFR5`)** | Blocks login & deactivates active permits | Blocks login & deactivates active permits |
| **Gate & Counter Offline Mode (`NFR2`/`UC10`)** | Manual guard fallback + `[Estimated]` zone tag | Manual guard fallback + `Estimated` pill & timestamp |
| **NFR & Compliance Tools** | `<chrono>` latency, 500-tx benchmark, PCI-DSS/RBAC audit, PDPL purge | `NFR & Security` tab: live latency, 500-tx benchmark, PDPL masking & purge |
| **CSV Report Exports (`UC20`)** | Writes `data/report_occupancy.csv` & `data/report_finance.csv` | One-click browser CSV downloads |
| **Acceptance Tests (`AT-01`–`AT-18`)** | Python `unittest` suite (`6` core CLI tests in `tests/`) | In-browser **System Tests** tab (`18/18 PASS`) |

---

## 2. Exact 45-File C++17 Project Structure (`src/`)

```text
FundmentalsProject/
├── build.bat                         # One-click C++17 compile script (-Wall -Wextra)
├── scpms.exe                         # Compiled C++17 console application
├── README.md                         # Project documentation & SOLID map
├── TEST_IDS.txt                      # Quick Notepad-friendly test IDs cheat sheet
├── TEST_IDS_AND_DEMO_GUIDE.md        # Detailed test IDs & acceptance matrix
├── WEBSITE_USER_GUIDE.txt            # Step-by-step web portal user guide
├── data/                             # Local CSV persistence files
├── tests/                            # Isolated Python unittest acceptance suite
│   └── test_acceptance.py
├── web/                              # Offline Cairo University institutional web portal
│   ├── scpms.html                    # Main web entry point (double-click to open)
│   ├── css/style.css                 # Heritage Green & Academic Gold theme + micro-animations
│   └── js/                           # models.js, controllers.js, view.js, tests.js
└── src/                              # Exact 45 C++17 source files
    ├── main.cpp                      # (1) Wires DataStore (IStorage*) & CardPayment (IPaymentMethod*)
    ├── interfaces/                   # (2) Pure virtual interfaces (ISP & DIP)
    │   ├── IStorage.h
    │   └── IPaymentMethod.h
    ├── service/                      # (2) Concrete payment method strategy (OCP)
    │   └── CardPayment.h / CardPayment.cpp
    ├── storage/                      # (2) Fixed-size arrays, CSV persistence, PDPL purge, CSV export
    │   └── DataStore.h / DataStore.cpp
    ├── view/                         # (2) Console UI (cin/cout menus & formatting only)
    │   └── ConsoleView.h / ConsoleView.cpp
    ├── controller/                   # (4) 2 focused MVC controllers using IStorage* & IPaymentMethod*
    │   ├── PermitController.h / PermitController.cpp
    │   └── GateEnforcementController.h / GateEnforcementController.cpp
    └── model/                        # (32) Exact 16 Class Diagram domain classes (.h + .cpp each)
        ├── User.h / User.cpp
        ├── UniversityMember.h / UniversityMember.cpp
        ├── Visitor.h / Visitor.cpp
        ├── EnforcementOfficer.h / EnforcementOfficer.cpp
        ├── SecuritySupervisor.h / SecuritySupervisor.cpp
        ├── ParkingAdministrator.h / ParkingAdministrator.cpp
        ├── Vehicle.h / Vehicle.cpp
        ├── AccessPass.h / AccessPass.cpp
        ├── ParkingPermit.h / ParkingPermit.cpp
        ├── VisitorPass.h / VisitorPass.cpp
        ├── ParkingZone.h / ParkingZone.cpp
        ├── Gate.h / Gate.cpp
        ├── GateLog.h / GateLog.cpp
        ├── Citation.h / Citation.cpp
        ├── Appeal.h / Appeal.cpp
        └── PaymentTransaction.h / PaymentTransaction.cpp
```

---

## 3. SOLID & MVC Architecture Map

| Principle | Where Implemented | How It Works |
|---|---|---|
| **S — Single Responsibility** | `src/model/*`, `src/storage/DataStore.*`, `src/view/ConsoleView.*`, `src/controller/*` | Each of the 16 domain models manages only its own state (no `cin`/`cout`, no file I/O). `DataStore` owns persistence, PDPL purge, and CSV export. `ConsoleView` owns console I/O. `PermitController` owns auth, account creation, vehicles, permits, visitors, and admin policies. `GateEnforcementController` owns gates, availability, NFR benchmarks, citations, appeals, payments, and finance. |
| **O — Open/Closed** | `src/interfaces/IPaymentMethod.h`, `src/service/CardPayment.*`, `src/model/User.h`, `src/model/AccessPass.h` | New payment methods, user roles, or pass types can be added via new subclasses without editing controller checkout logic (`paymentMethod->pay(amount)` with zero `if/else` on payment type). |
| **L — Liskov Substitution** | `src/model/AccessPass.h`, `src/model/User.h`, `src/storage/DataStore.cpp`, `src/controller/GateEnforcementController.cpp` | `ParkingPermit*` and `VisitorPass*` substitute seamlessly anywhere `AccessPass*` is expected, and all 5 `User` subclasses substitute cleanly for `User*`. |
| **I — Interface Segregation** | `src/interfaces/IStorage.h`, `src/interfaces/IPaymentMethod.h` | Minimal, focused interfaces (`IStorage` for persistence only; `IPaymentMethod` for checkout only). |
| **D — Dependency Inversion** | `src/main.cpp`, `src/controller/PermitController.*`, `src/controller/GateEnforcementController.*` | Concrete `DataStore` and `CardPayment` are instantiated once in `main.cpp` and injected into controllers as `IStorage*` and `IPaymentMethod*`. |

---

## 4. Build, Run & Test Commands

```powershell
# 1. Compile the C++17 console application (0 errors, 0 warnings):
.\build.bat

# 2. Run the C++17 console application:
.\scpms.exe

# 3. Launch the offline Cairo University Web Portal:
start web\scpms.html

# 4. Run the isolated Python unittest acceptance suite (AT-01, AT-02, AT-07..AT-10):
C:\msys64\mingw64\bin\python.exe -m unittest discover -s tests -v
# (Or if python is on PATH: python -m unittest discover -s tests -v)
```

In the web portal, open the **System Tests** tab and click **Run All 18 Acceptance Tests** to execute `AT-01` through `AT-18` in an isolated sandbox without altering your demo state.

---

## 5. Pre-Seeded Sample Accounts

- **Student (Active):** `stu101` *(Approved Vehicle `V1` / Plate `ABC123`, Active Permit `P1`)*
- **Student (Inactive):** `stu999` *(tests FR01 / AT-02 inactive SSO denial)*
- **Staff / Visitor Host:** `stf201` *(Approved Vehicle `V2` / Plate `STF456`, Expired Permit `P2`)*
- **Visitor One-Time Token:** `VIS-TOKEN-01`
- **Enforcement Officer / Gate Guard:** `off301`
- **Security Supervisor:** `sup401`
- **Parking Administrator:** `adm501`
- **Finance Staff (S6):** `fin601`

*(You can also create new accounts for any of the 7 roles directly from the main menu in `scpms.exe` option `5` or via `+ Create a new account` in `web/scpms.html`.)*

### C++ Console Menu Walkthrough (`scpms.exe`)

- **Main Menu:** `1` University SSO Login · `2` Visitor Token Login · `3` Simulate Gate Entry/Exit · `4` View Demo Login IDs · `5` Create New Account (`UC01`) · `6` NFR & Compliance Tools (`NFR1` 500-tx benchmark, `NFR2/UC10` gate & counter toggle, `NFR4` PCI-DSS/RBAC audit, `NFR6` PDPL purge)
- **Admin Menu (`adm501`):** `1` Review Vehicles · `2` Configure Policies & Gate/Counter Online-Offline · `3` Occupancy Report · `4` SIS/HR Status Toggle · `5` Live Availability · `6` Export Occupancy CSV (`data/report_occupancy.csv`) · `7` NFR & Compliance Tools
- **Finance Menu (`fin601`):** `1` Transaction Logs · `2` Process Refund · `3` Financial Report · `4` Export Financial CSV (`data/report_finance.csv`)

---

## 6. Strict C++ Coding Style Rules Verified

- Standard C++17 (`g++ -std=c++17 -Wall -Wextra`) with zero external libraries.
- Fixed-size arrays, raw base-class pointers, `int` counters, `#ifndef / #define / #endif` guards, and `using namespace std;` in `.cpp` files.
- **Zero** occurrences of `vector`, `map`, `unique_ptr`, `shared_ptr`, `size_t`, or `this->` across `src/`.
