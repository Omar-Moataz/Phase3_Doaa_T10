# SCPMS — Test IDs, Seeded Credentials & Demo Cheat Sheet

Quick reference for testing and demonstrating the **Smart Campus Parking & Permit Management System (SCPMS)** — both the **C++17 Console Application (`scpms.exe`)** and the **Cairo University Institutional Web Portal (`web/scpms.html`)**.

---

## 1. Seeded Accounts (SSO IDs & Visitor Token)

Zero local passwords are stored (`NFR5`). Use these IDs directly to sign in:

| Role | Actor ID | Full Name | Login Credential | Status | Purpose / What to Demo |
| :--- | :---: | :--- | :--- | :---: | :--- |
| **Student** | S1 | Ahmed Ali | `stu101` | **Active** | Active permit (`P1`), approved car (`ABC123`), pending motorcycle (`CAI909` in web), unpaid citation (`CIT1` in web) |
| **Inactive Student** | S1 | Omar Graduated | `stu999` | **Inactive** | Tests **AT-02 (FR01)** automated access denial for graduated/inactive SIS accounts |
| **Faculty / Staff** | S2 / S8 | Dr. Mona Hassan | `stf201` | **Active** | Expired faculty permit (`P2` — test renewal), Faculty-only permits, Sponsor Visitor (`FR03`) |
| **External Visitor** | S3 | Khaled Guest | `VIS-TOKEN-01` | **Active** | Single-use Visitor One-Time Token login (**AT-03**), self-register & pay for temporary visitor pass (**AT-06**) |
| **Enforcement Officer / Gate Guard** | S4 | Officer Tarek | `off301` | **Active** | Plate lookup (**FR07**), issue digital citation with mandatory photo (**AT-11**), approve/deny flagged gate reads (**AT-10**) |
| **Security Supervisor** | S7 | Supervisor Hany | `sup401` | **Active** | Review pending appeals and Uphold / Reduce / Waive fines with mandatory justification (**AT-13**) |
| **Parking Administrator** | S5 | Admin Sara | `adm501` | **Active** | Approve/reject vehicles (**UC03**), update capacities/fees/ANPR threshold (**AT-16**), toggle Gate/Counter Offline (**C5 / UC10**), toggle SIS/HR status (**NFR5**), export occupancy CSV (**UC20**) |
| **Finance Staff** | S6 | Nadia Finance | `fin601` | **Active** | View transaction logs, process refunds on appealed paid citations (**UC17 / AT-15**), export financial CSV (**UC20**) |

> **Invalid Visitor Token for Negative Testing:** `EXPIRED-999`
>
> **Dynamic Account Creation (`UC01 / FR01`):** Create brand-new accounts for **any of the 7 roles** via Main Menu option `5` in `scpms.exe` or **`+ Create a new account`** in `web/scpms.html`. Visitors automatically receive a single-use token.

---

## 2. Seeded Vehicles, Permits, Zones & Gates

### Vehicles & Permits
| ID | Type / Tier | Plate | QR Code / Notes | Status |
| :---: | :--- | :---: | :--- | :---: |
| `V1` | Car (`Toyota Corolla` in web) | `ABC123` | Owner: `U1` (`stu101`) | **Approved** |
| `V2` | Car (`Hyundai Elantra` in web) | `STF456` | Owner: `U3` (`stf201`) | **Approved** |
| `V3` | Motorcycle (`Honda CBR` in web) | `CAI909` | Owner: `U1` (`stu101`) — web seed | **Pending** |
| `P1` | ParkingPermit (`Semester`) | `ABC123` | `QR-P1-ACTIVE` (web) / `QR-P1-<expiry>` (C++) | **Active** |
| `P2` | ParkingPermit (`Faculty`) | `STF456` | `QR-P2-<expired-date>` | **Expired** |

> **Plate Normalization (`A8`):** Both C++ and Web strip spaces/dashes and uppercase Latin letters. The Web portal also converts Arabic-Indic digits and Arabic plate letters (e.g., `س ص ١٢٣`).

### Parking Zones & Gates
- **C++ Console Default Seed:** `Z1` (Main Student Lot, `200` cap / `50` occ / `150` free), `Z2` (Faculty Lot, `100` / `20`, Faculty-Only), `Z3` (Visitor East Lot, `80` / `10`); Gates `G1` (Entry `Z1`), `G2` (Exit `Z1`), `G3` (Entry `Z2`), `G4` (Entry `Z3`).
- **Web Portal Default Seed:** `Z1`–`Z6` (`Lot A`–`Lot F`, with `Z1` at `200` cap / `50` occ / `150` free for `AT-07`) and 6 controlled gates `G1`–`G6` (all Online, `85%` ANPR threshold).

### Gate Console Quick Test Scenarios
| Scenario | Mode | Plate / QR | Gate | Confidence | Expected Result |
| :--- | :---: | :--- | :---: | :---: | :--- |
| Valid Entry (**AT-08**) | ANPR | `ABC123` | `G1` (Entry) | `95%` | **Approved** — Barrier opens, `Z1` free `150 -> 149`, latency `< 1500 ms` |
| Valid Exit (**AT-07**) | ANPR | `ABC123` | `G2` (Exit) | `100%` | **Approved** — Barrier opens, `Z1` free `149 -> 150` |
| Valid QR Scan (**AT-08**) | QR | `QR-P1-ACTIVE` | `G1` (Entry) | `100%` | **Approved** — Barrier opens |
| Unauthorized Plate (**AT-09**) | ANPR | `UNREG999` | `G1` (Entry) | `95%` | **Denied** — Barrier locked |
| Expired Permit (**AT-09**) | ANPR | `STF456` | `G1` (Entry) | `95%` | **Denied** — Expired pass |
| Wrong Zone (Faculty-Only) | ANPR | `ABC123` | `G3` (Entry, `Z2`) | `95%` | **Denied** — Student permit restricted |
| Low Confidence (**AT-10**) | ANPR | `ABC123` | `G1` (Entry) | `60%` | **Manual Guard Review** — Flagged for `off301` |
| Offline Gate (**C5 / UC10**) | Any | Any | Any Offline | Any | Routes to Guard & zone shows **`[Estimated]`** |

---

## 3. Complete C++ Console Menu Reference (`scpms.exe`)

- **Main Menu:** `1` University SSO Login · `2` Visitor Token Login · `3` Simulate Gate Entry/Exit · `4` View Demo Login IDs · **`5` Create New Account (`UC01`)** · **`6` NFR & Compliance Tools (`NFR1/2/4/6`)**
- **Admin Menu (`adm501`):** `1` Review Vehicles · `2` Configure Policies & Gate/Counter Online-Offline · `3` Occupancy Report · `4` SIS/HR Status Toggle · `5` Live Availability · **`6` Export Occupancy CSV (`data/report_occupancy.csv`)** · **`7` NFR & Compliance Tools**
- **Finance Menu (`fin601`):** `1` Transaction Logs · `2` Process Refund · `3` Financial Report · **`4` Export Financial CSV (`data/report_finance.csv`)**
- **NFR & Compliance Sub-Menu:** `1` 500-Tx Peak-Load Benchmark (`NFR1`) · `2` Toggle Gate/Counter Offline (`NFR2/UC10`) · `3` PCI-DSS & RBAC Audit (`NFR4/C4`) · `4` PDPL Purge Closed Visitors (`NFR6`)

---

## 4. All 18 Automated Acceptance Tests (Section 10 Matrix)

| Test ID | FR | Test Objective | Python CLI (`tests/test_acceptance.py`) | Web Suite (`web/js/tests.js`) |
| :---: | :---: | :--- | :---: | :---: |
| **AT-01** | `FR01` | Active member (`stu101`) SSO login succeeds | `test_AT01_active_member_sso_login` | `PASS` |
| **AT-02** | `FR01` | Inactive account (`stu999`) is denied access | `test_AT02_inactive_account_denied` | `PASS` |
| **AT-03** | `FR01` | Visitor single-use token works once; reuse & expired rejected | Manual via CLI | `PASS` |
| **AT-04** | `FR02` | New student registers normalized car -> Admin approves -> permit QR active | Manual via CLI (Menu `5`) | `PASS` |
| **AT-05** | `FR03` | Staff host pre-registers & sponsors visitor QR pass | Manual via CLI | `PASS` |
| **AT-06** | `FR03` | Visitor self-registers & pays for temporary QR pass | Manual via CLI | `PASS` |
| **AT-07** | `FR04` | Live occupancy `Z1`: `150 -> 149` (entry) `-> 150` (exit) | `test_AT07_live_occupancy_entry_and_exit` | `PASS` |
| **AT-08** | `FR05` | High-confidence (`95%`) entry opens barrier (`< 1500 ms`) | `test_AT08_automated_gate_entry_valid_permit` | `PASS` |
| **AT-09** | `FR05` | Unregistered plate (`UNREG999`) keeps barrier closed & logs `Denied` | `test_AT09_unauthorized_vehicle_denied_gate_entry` | `PASS` |
| **AT-10** | `FR06` | Low confidence (`60% < 85%`) flags GateLog for Guard override | `test_AT10_low_confidence_anpr_manual_guard_fallback` | `PASS` |
| **AT-11** | `FR07` | Plate check & mandatory photo evidence for citations | Manual via CLI | `PASS` |
| **AT-12** | `FR08` | Appeal submission & duplicate appeal block | Manual via CLI | `PASS` |
| **AT-13** | `FR09` | Supervisor reduces `CIT1` (`200 -> 100 EGP`) with mandatory justification | Manual via CLI | `PASS` |
| **AT-14** | `FR10` | Hosted payment checkout & zero card storage (`C4`) | Manual via CLI | `PASS` |
| **AT-15** | `FR10` | Finance refund on appealed paid citation & financial CSV export | Manual via CLI | `PASS` |
| **AT-16** | `FR11` | Admin policy, capacity (`>= occupancy`), and ANPR threshold updates | Manual via CLI | `PASS` |
| **AT-17** | `FR11` | Consolidated campus occupancy CSV report (`UC20`) | Manual via CLI | `PASS` |
| **AT-18** | `FR12` | Automated X6 notifications logged for all 4 key events | Manual via CLI | `PASS` |

---

## 5. Non-Functional Requirements (`NFR1`–`NFR6`)

| NFR | Requirement Target | Where to Verify (`scpms.exe` & `web/scpms.html`) |
| :---: | :--- | :--- |
| **NFR1** | Gate validation `<= 1500 ms`; Peak `500` tx / `15 min`; Page load `< 2s` | C++ Gate Check `<chrono>` latency & Menu `6 -> 1`; Web **Gate Console** & **NFR & Security** benchmark |
| **NFR2** | Lots `07:30–17:00` (`99.8%`); Portal `24/7` (`99.5%`); Offline manual guard (**C5**) | C++ Menu `6 -> 2`; Web **Gate Console** offline checkbox & **NFR & Security** gate toggles |
| **NFR3** | Event-driven live occupancy sync (`< 1s`); Offline counter shows `Estimated` (**UC10**) | C++ Admin `2 -> 5` & Live Availability; Web **Overview** lot table & Admin counter toggles |
| **NFR4** | RBAC across 7 roles; PCI-DSS hosted payments (zero card/CVV storage) | C++ Menu `6 -> 3`; Web **NFR & Security** PCI-DSS/RBAC audit |
| **NFR5** | Zero local passwords (SSO + single-use Visitor tokens); SIS/HR deactivation | C++ Admin `4` & Sign-In; Web **Admin & Policies** SIS/HR simulator |
| **NFR6** | Egyptian PDPL Law No. 151/2020 (plate masking & closed visitor purge) | C++ Menu `6 -> 4`; Web **NFR & Security** (`Mask License Plates` & `Purge Closed Visitor Records`) |

---

## 6. Build, Run & Test Commands

```powershell
# Compile C++17 Console App (0 errors, 0 warnings):
.\build.bat

# Run C++17 Console App:
.\scpms.exe

# Launch Offline Cairo University Web Portal:
start web\scpms.html

# Run Automated Python Acceptance Suite (6 CLI tests, isolated temp directory):
C:\msys64\mingw64\bin\python.exe -m unittest discover -s tests -v
# (Or if python is on PATH: python -m unittest discover -s tests -v)
```
