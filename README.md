# Smart Campus Parking & Permit Management System (SCPMS) — Phase 3

A simple, readable **C++17** console-based prototype implementing **MVC architecture**, **OOP**, all **5 SOLID principles**, and **local CSV persistence** for the Cairo University (FCAI) Software Engineering Course Project (Team 10).

---

## 1. Project Structure (Exact 45 Source Files in `src/`)

```text
FundmentalsProject/
├── build.bat                         # One-click C++17 compile script
├── README.md                         # Project documentation & SOLID mapping
├── data/                             # Local CSV persistence files (auto-seeded on first run)
└── src/                              # 45 source files total
    ├── main.cpp                      # (1) Wires concrete dependencies (DataStore, CardPayment) via interfaces
    ├── interfaces/                   # (2) Pure virtual abstract interfaces (ISP & DIP)
    │   ├── IStorage.h
    │   └── IPaymentMethod.h
    ├── service/                      # (2) Concrete payment method service (OCP)
    │   └── CardPayment.h / CardPayment.cpp
    ├── storage/                      # (2) Fixed-size array storage + CSV persistence implementing IStorage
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

## 2. How All 5 SOLID Principles Are Implemented

| Principle | Where Implemented | How It Works |
|---|---|---|
| **S — Single Responsibility Principle (SRP)** | `src/model/*`, `src/storage/DataStore.*`, `src/view/ConsoleView.*`, `src/controller/*` | Each of the 16 domain classes manages only its own attributes and state transitions (no file I/O, no `cin`/`cout`). `DataStore` handles storage & CSV persistence. `ConsoleView` handles console I/O only. `PermitController` handles auth/vehicles/permits/visitors/admin policies, and `GateEnforcementController` handles gates/availability/citations/appeals/payments/finance. |
| **O — Open/Closed Principle (OCP)** | `src/interfaces/IPaymentMethod.h`, `src/service/CardPayment.*`, `src/model/User.h`, `src/model/AccessPass.h` | New payment methods (e.g., `FawryPayment`), user roles, or pass types can be added by creating new subclasses without modifying existing controller logic (`GateEnforcementController::processPayment` calls `paymentMethod->pay(amount)` with zero `if/else` chains on payment type). |
| **L — Liskov Substitution Principle (LSP)** | `src/model/AccessPass.h` (`ParkingPermit`, `VisitorPass`), `src/model/User.h` (5 subclasses), `src/controller/GateEnforcementController.cpp`, `src/storage/DataStore.cpp` | `ParkingPermit*` and `VisitorPass*` substitute seamlessly anywhere `AccessPass*` is expected (`findActivePassByPlate`, `findActivePassByQR`, gate entry verification). All 5 `User` subclasses substitute cleanly anywhere `User*` is used. |
| **I — Interface Segregation Principle (ISP)** | `src/interfaces/IStorage.h`, `src/interfaces/IPaymentMethod.h` | Small, focused interfaces (`IStorage` for persistence only; `IPaymentMethod` for checkout only) instead of a bloated monolithic interface. |
| **D — Dependency Inversion Principle (DIP)** | `src/main.cpp`, `src/controller/PermitController.*`, `src/controller/GateEnforcementController.*` | Controllers depend on abstract interfaces (`IStorage*`, `IPaymentMethod*`) injected via their constructors rather than instantiating concrete classes internally. Concrete objects (`DataStore`, `CardPayment`) are created once in `main.cpp` and injected. |

---

## 3. Build & Run Instructions

Requires `g++` supporting C++17 (e.g., MinGW-W64 GCC). Zero external libraries needed.

```powershell
# Compile using build.bat:
.\build.bat

# Or compile directly:
g++ -std=c++17 -Wall -Wextra -Isrc src/main.cpp src/model/*.cpp src/service/*.cpp src/storage/*.cpp src/view/*.cpp src/controller/*.cpp -o scpms.exe

# Run:
.\scpms.exe
```

---

## 4. Pre-Seeded Sample Accounts (Demo & Testing)

On first launch, `DataStore` automatically seeds `data/` with sample users, vehicles, permits, zones (`Z1`, `Z2`, `Z3`), and gates (`G1`–`G4`):

- **Student (Active):** `stu101` *(Approved Vehicle `V1` / Plate `ABC123`, Active Permit `P1`)*
- **Student (Inactive):** `stu999` *(tests FR01 / AT-02 inactive SSO denial)*
- **Staff / Visitor Host:** `stf201` *(Approved Vehicle `V2` / Plate `STF456`, Expired Permit `P2`)*
- **Visitor One-Time Token:** `VIS-TOKEN-01`
- **Enforcement Officer / Gate Guard:** `off301`
- **Security Supervisor:** `sup401`
- **Parking Administrator:** `adm501`
- **Finance Staff (S6 — separate actor):** `fin601`

---

## 5. Interactive Web Prototype (`web/`)

In addition to the 45-file C++17 console application, an offline-ready visual web prototype (pure HTML5, CSS3, and Vanilla JS following MVC + SOLID) is available in `web/`:

- `web/index.html` — Application shell
- `web/css/style.css` — Cairo University FCAI inspired responsive dashboard styles & barrier animations
- `web/js/models.js` — 16 domain classes, `CardPayment` strategy, `LocalStorageAdapter`, and seeded `DataStore`
- `web/js/controllers.js` — `PermitController` and `GateEnforcementController`
- `web/js/view.js` — Responsive role portals, offline SVG QR pass cards, and interactive ANPR/QR Gate Simulator

**How to open:** Double-click `web/index.html` (or open it directly in Chrome/Edge/Firefox). No server, Node.js, or internet connection is required. State persists automatically in `localStorage`, and you can restore the initial seeded data anytime via the **Reset Demo Data** button in the top navbar.

---

## 6. Automated Acceptance Tests (+10 Bonus — `tests/`)

Automated acceptance tests for 6 core Section 10 test cases (**AT-01, AT-02, AT-07, AT-08, AT-09, AT-10**) are implemented in `tests/test_acceptance.py` using Python's built-in `unittest` module (zero external dependencies). Each test copies `scpms.exe` and `data/` into an isolated temporary folder so your project's `data/*.csv` files are never modified.

```powershell
# Run all acceptance tests (using python on PATH or MSYS2 Python):
python -m unittest discover -s tests -v

# If using MSYS2 Python on Windows:
C:\msys64\mingw64\bin\python.exe -m unittest discover -s tests -v
```


