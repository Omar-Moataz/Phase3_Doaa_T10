# SCPMS — Test IDs, Seeded Credentials & Demo Cheat Sheet

Quick reference for testing and demonstrating the **Smart Campus Parking & Permit Management System (SCPMS)** — both the **C++17 Console Application (`scpms.exe`)** and the **Web Prototype (`web/scpms.html`)**.

---

## 1. Seeded Accounts (SSO IDs & Visitor Token)

Zero local passwords are stored (NFR5). Use these IDs directly to sign in:

| Role | Actor ID | Full Name | Login Credential | Status | Purpose / What to Demo |
| :--- | :---: | :--- | :--- | :---: | :--- |
| **Student** | S1 | Ahmed Ali | `stu101` | **Active** | Active permit (`P1`), approved car (`ABC123`), pending motorcycle (`CAI909`), unpaid citation (`CIT1`) |
| **Inactive Student** | S1 | Omar Graduated | `stu999` | **Inactive** | Tests **AT-02 (FR01)** automated access denial for graduated/inactive SIS accounts |
| **Faculty / Staff** | S2 / S8 | Dr. Mona Hassan | `stf201` | **Active** | Expired faculty permit (`P2` — test renewal), Faculty-only permits, Sponsor Visitor (`FR03`) |
| **External Visitor** | S3 | Khaled Guest | `VIS-TOKEN-01` | **Active** | Visitor One-Time Token login (**AT-03**), self-register & pay for temporary visitor pass (**AT-06**) |
| **Enforcement Officer / Gate Guard** | S4 | Officer Tarek | `off301` | **Active** | Plate lookup (**FR07**), issue digital citation (**AT-11**), approve/deny flagged low-confidence gate reads (**AT-10**) |
| **Security Supervisor** | S7 | Supervisor Hany | `sup401` | **Active** | Review pending appeals and Uphold / Reduce / Waive fines with mandatory justification (**AT-13**) |
| **Parking Administrator** | S5 | Admin Sara | `adm501` | **Active** | Approve/reject pending vehicle `V3` (`CAI909`), update capacities/fees/ANPR threshold (**AT-16**), toggle Gate Online/Offline (**C5**), toggle SIS/HR status |
| **Finance Staff** | S6 | Nadia Finance | `fin601` | **Active** | View transaction logs, process refunds on appealed paid citations (**UC17 / AT-15**), revenue breakdown |

> **Invalid Visitor Token for Negative Testing:** `EXPIRED-999`

---

## 2. Seeded Vehicles, Permits & QR Codes

### Vehicles
| Vehicle ID | Plate Number | Type | Owner | Approval Status |
| :---: | :---: | :--- | :--- | :---: |
| `V1` | `ABC123` | Car | `U1` (Ahmed Ali / `stu101`) | **Approved** |
| `V2` | `STF456` | Car | `U3` (Dr. Mona Hassan / `stf201`) | **Approved** |
| `V3` | `CAI909` | Motorcycle | `U1` (Ahmed Ali / `stu101`) | **Pending** (Admin `adm501` can approve/reject) |

### Permits & QR Tokens
| Pass ID | Type / Tier | Plate | QR Code | Faculty Zone Access | Status |
| :---: | :--- | :---: | :--- | :---: | :---: |
| `P1` | ParkingPermit (`Semester`) | `ABC123` | `QR-P1-ACTIVE` | No (General zones only) | **Active** |
| `P2` | ParkingPermit (`Faculty`) | `STF456` | `QR-P2-<expired-date>` | Yes | **Expired** (ready to test renewal) |

### Useful Sample Inputs for Gate Simulator
| Scenario | Method | Plate / QR Input | Gate | Confidence | Expected Result |
| :--- | :---: | :--- | :---: | :---: | :--- |
| Valid Entry (**AT-08**) | ANPR | `ABC123` | `G1` (Entry) | `95%` | **Approved** — Barrier opens, Zone `Z1` free spaces `150 -> 149` |
| Valid Exit (**AT-07**) | ANPR | `ABC123` | `G2` (Exit) | `100%` | **Approved** — Barrier opens, Zone `Z1` free spaces `149 -> 150` |
| Valid QR Scan (**AT-08**) | QR | `QR-P1-ACTIVE` | `G1` (Entry) | `100%` | **Approved** — Barrier opens |
| Unauthorized Plate (**AT-09**) | ANPR | `UNREG999` | `G1` (Entry) | `95%` | **Denied** — Barrier stays closed |
| Expired Permit (**AT-09**) | ANPR | `STF456` | `G1` (Entry) | `95%` | **Denied** — Expired permit |
| Wrong Zone (Faculty-Only) | ANPR | `ABC123` | `G3` (Entry, Z2) | `95%` | **Denied** — Student permit not allowed in Faculty-Only `Z2` |
| Low ANPR Confidence (**AT-10**) | ANPR | `ABC123` | `G1` (Entry) | `60%` | **Pending Guard Review** — Flagged for `off301` manual override |
| Invalid QR Code | QR | `QR-INVALID-000` | `G1` (Entry) | `100%` | **Denied** — Barrier stays closed |

---

## 3. Seeded Parking Zones, Gates, Citations & Policies

### Parking Zones
| Zone ID | Zone Name | Capacity | Initial Occupancy | Initial Free | Restriction |
| :---: | :--- | :---: | :---: | :---: | :--- |
| `Z1` | Zone A — Main Engineering Lot | 200 | 50 | **150** | General Campus |
| `Z2` | Zone B — Faculty & Staff Lot | 100 | 20 | **80** | **Faculty-Only** |
| `Z3` | Zone C — Visitor East Lot | 80 | 10 | **70** | General / Visitors |

### Controlled Gates
| Gate ID | Location | Direction | Zone | Default Status | ANPR Threshold |
| :---: | :--- | :---: | :---: | :---: | :---: |
| `G1` | North Main Entry | Entry | `Z1` | Online | `85%` |
| `G2` | North Main Exit | Exit | `Z1` | Online | `85%` |
| `G3` | Faculty Entry Gate | Entry | `Z2` | Online | `85%` |
| `G4` | Visitor Entry Gate | Entry | `Z3` | Online | `85%` |

### Seeded Citation, Log & Transaction
- **Citation `CIT1`:** Plate `ABC123`, Violation: `Parked in Faculty-Only Zone`, Fine: `200.00 EGP`, Status: `issued (unpaid)`, Evidence: `photo_z2_lot.jpg` (ready to test **AT-12** appeal & **AT-13** supervisor review, or **AT-14** fine payment).
- **Gate Log `LOG1`:** Plate `ABC123`, Gate `G1`, Zone `Z1`, Confidence `96%`, Decision `Approved`, Pass `P1`.
- **Transaction `TX1`:** `500.00 EGP`, Type `Permit`, Ref `P1`, User `U1`, Status `Paid`.

### Default Configurable Policies (`FR11`)
- Semester Permit Fee: `500 EGP` (120 days)
- Annual Permit Fee: `900 EGP` (365 days)
- Faculty Permit Fee: `700 EGP` (365 days, Staff only)
- Visitor Daily Fee: `50 EGP / day`
- Default Fine Rate: `200 EGP`
- ANPR Confidence Threshold: `85%`

---

## 4. Automated Acceptance Test IDs (Section 10 Matrix)

| Test ID | Requirement | Test Description | Python CLI Suite (`tests/test_acceptance.py`) | Web Suite (`web/js/tests.js`) |
| :---: | :---: | :--- | :---: | :---: |
| **AT-01** | `FR01` | Active member (`stu101`) logs in via University SSO | `test_AT01_active_member_sso_login` | Included (`PASS`) |
| **AT-02** | `FR01` | Inactive account (`stu999`) is denied system access | `test_AT02_inactive_account_denied` | Included (`PASS`) |
| **AT-07** | `FR04` | Live occupancy decrements on `ABC123` entry (`150 -> 149`) and increments on exit (`149 -> 150`) | `test_AT07_live_occupancy_entry_and_exit` | Included (`PASS`) |
| **AT-08** | `FR05` | High-confidence (`95% >= 85%`) entry for `ABC123` opens barrier and logs `Approved` | `test_AT08_automated_gate_entry_valid_permit` | Included (`PASS`) |
| **AT-09** | `FR05` | Unregistered plate (`UNREG999`) keeps barrier closed and logs `Denied` | `test_AT09_unauthorized_vehicle_denied_gate_entry` | Included (`PASS`) |
| **AT-10** | `FR06` | Low-confidence ANPR (`60% < 85%`) keeps barrier closed and flags GateLog for Guard review | `test_AT10_low_confidence_anpr_manual_guard_fallback` | Included (`PASS`) |
| **AT-12 & AT-13** | `FR08–FR09` | Student (`stu101`) appeals unpaid `CIT1` (`200 EGP`); Supervisor (`sup401`) reduces fine to `100 EGP` with justification | Manual via CLI | Included (`PASS`) |

---

## 5. Non-Functional Requirements (Timing & SLA Targets)

| NFR ID | Requirement Target (Phase 1 & 2) | Where to Verify in Web Portal |
| :---: | :--- | :--- |
| **NFR1** | Gate validation `<= 1.5s` (peak: 500 tx / 15 min across 6 gates); Page load `< 2s` (100 concurrent users) | Top utility bar (`Render: X.X ms (<2s NFR1)`) & Gate Simulator SLA bar (`NFR1 Gate SLA <= 1.5s`) |
| **NFR2 / A11** | Campus lots open `07:30 AM – 05:00 PM` (`99.8%` uptime); Web Portal `24/7` (`99.5%` monthly uptime); Offline gates revert to manual Guard (**C5**) | Top utility bar live clock (`Lots OPEN/CLOSED (07:30–17:00) • Portal 24/7`) & `Gates Status` toggle |
| **NFR3 / UC10** | Lot occupancy updates `<= 5s` after gate event; Live free-space refresh every `1s`; Offline counter shows `ESTIMATED` | `Live Campus Parking Availability` (`GATE COUNTER FEED • 1S SYNC`, live `Last synced:` clock, and `ESTIMATED` badge when a zone gate is set `OFFLINE`) |
| **Glossary 4.1** | Digital QR code rolling `60-second` display validity window | Active Digital Permit / Visitor Pass QR cards (`60s QR Window: XXs` live countdown) |
| **NFR4 / NFR5** | Zero local passwords (SSO + One-Time Token), RBAC, PCI-DSS hosted payments (no card numbers stored) | Login screen & Finance/Payment checkout flows |

---

## 6. How to Run Everything

- **Compile C++17 Console App:**
  ```bat
  build.bat
  ```
- **Run C++17 Console App:**
  ```bat
  scpms.exe
  ```
- **Run Automated Python Acceptance Tests (6 tests, isolated temp directory — never modifies `data/`):**
  ```powershell
  python -m unittest discover -s tests -v
  ```
  *(If using MSYS2 Python directly: `C:\msys64\mingw64\bin\python.exe -m unittest discover -s tests -v`)*
- **Open Offline Web Prototype:**
  Double-click `web/scpms.html` in any browser, then open **System Tests** in the navbar and click **Run All 18 Acceptance Tests** (`18/18 PASS`).
