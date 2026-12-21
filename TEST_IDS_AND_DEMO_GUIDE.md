# SCPMS — Test IDs, Seeded Credentials & Demo Cheat Sheet

Quick reference for testing and demonstrating the **100% Web-Only Smart Campus Parking & Permit Management System (SCPMS)** (`scpms.html`).

---

## 1. Seeded Accounts (SSO IDs & Visitor Token)

Zero local passwords are stored (`NFR5`). Use these IDs directly to sign in:

| Role | Actor ID | Full Name | Login Credential | Status | Purpose / What to Demo |
| :--- | :---: | :--- | :--- | :---: | :--- |
| **Student** | S1 | Ahmed Ali | `stu101` | **Active** | Active permit (`P1`), approved car (`ABC123`), pending motorcycle (`CAI909`), unpaid citation (`CIT1`) |
| **Inactive Student** | S1 | Omar Graduated | `stu999` | **Inactive** | Tests **AT-02 (FR01)** automated access denial for graduated/inactive SIS accounts |
| **Faculty / Staff** | S2 / S8 | Dr. Mona Hassan | `stf201` | **Active** | Expired faculty permit (`P2` — test renewal), Faculty-only permits, Sponsor Visitor (`FR03`) |
| **External Visitor** | S3 | Khaled Guest | `VIS-TOKEN-01` | **Active** | Single-use Visitor One-Time Token login (**AT-03**), self-register & pay for temporary visitor pass (**AT-06**) |
| **Enforcement Officer / Gate Guard** | S4 | Officer Tarek | `off301` | **Active** | Plate lookup (**FR07**), issue digital citation with mandatory photo (**AT-11**), approve/deny flagged gate reads (**AT-10**) |
| **Security Supervisor** | S7 | Supervisor Hany | `sup401` | **Active** | Review pending appeals and Uphold / Reduce / Waive fines with mandatory justification (**AT-13**) |
| **Parking Administrator** | S5 | Admin Sara | `adm501` | **Active** | Approve/reject vehicles (**UC03**), update capacities/fees/ANPR threshold (**AT-16**), toggle Gate/Counter Offline (**C5 / UC10**), toggle SIS/HR status (**NFR5**), **CSV reports**, **JSON backup/restore**, and evaluation tools |
| **Finance Staff** | S6 | Nadia Finance | `fin601` | **Active** | View transaction logs, process refunds on appealed paid citations (**UC17 / AT-15**), download financial CSV (**UC20**) |

> **Invalid Visitor Token for Negative Testing:** `EXPIRED-999`
>
> **Dynamic Account Creation (`UC01 / FR01`):** Click **`+ Create a new account`** on the Sign-In screen to create accounts for **any of the 7 roles**. Visitors automatically receive a single-use token.

---

## 2. Seeded Vehicles, Permits, Zones & Gates

### Vehicles & Permits
| ID | Type / Tier | Plate | QR Code / Notes | Status |
| :---: | :--- | :---: | :--- | :---: |
| `V1` | Car (`Toyota Corolla`) | `ABC123` | Owner: `U1` (`stu101`) | **Approved** |
| `V2` | Car (`Hyundai Elantra`) | `STF456` | Owner: `U3` (`stf201`) | **Approved** |
| `V3` | Motorcycle (`Honda CBR`) | `CAI909` | Owner: `U1` (`stu101`) | **Pending Approval** |
| `P1` | ParkingPermit (`Semester`) | `ABC123` | `QR-P1-ACTIVE` | **Active** |
| `P2` | ParkingPermit (`Faculty`) | `STF456` | `QR-P2-<expired-date>` | **Expired** |

> **Plate Normalization (`A8`):** `js/service/PlateNormalizer.js` strips spaces/dashes, uppercases Latin letters, and converts Arabic-Indic digits and Arabic plate letters (e.g., `س ص ١٢٣`).

### Parking Zones (`Z1`–`Z6`) & Gates (`G1`–`G6`)
- `Z1` (`Lot A`, 200 cap / 50 occ / 150 free, Students & Staff), `Z2` (`Lot B`, 150 / 116, Faculty Only), `Z3` (`Lot C`, 180 / 98, All Members), `Z4` (`Lot D`, 100 / 39, Staff & Visitors), `Z5` (`Lot E`, 80 / 61, Staff Only), `Z6` (`Lot F`, 75 / 30, Visitors).
- 6 controlled gates `G1`–`G6` (all Online by default, `85%` ANPR threshold).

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
| Offline Gate (**C5 / UC10**) | Any | Any | Any Offline | Any | Routes to Guard & zone shows **`Estimated`** |

---

## 3. All 18 Automated Acceptance Tests (`js/tests/AcceptanceTestSuite.js`)

| Test ID | FR | Test Objective | Expected Status |
| :---: | :---: | :--- | :---: |
| **AT-01** | `FR01` | Active member (`stu101`) SSO login succeeds | `PASS` |
| **AT-02** | `FR01` | Inactive account (`stu999`) is denied access | `PASS` |
| **AT-03** | `FR01` | Visitor single-use token works once; reuse & expired rejected | `PASS` |
| **AT-04** | `FR02` | New student registers normalized car → Admin approves → permit QR active | `PASS` |
| **AT-05** | `FR03` | Staff host pre-registers & sponsors visitor QR pass | `PASS` |
| **AT-06** | `FR03` | Visitor self-registers & pays for temporary QR pass | `PASS` |
| **AT-07** | `FR04` | Live occupancy `Z1`: `150 -> 149` (entry) `-> 150` (exit) | `PASS` |
| **AT-08** | `FR05` | High-confidence (`95%`) entry opens barrier (`< 1500 ms`) | `PASS` |
| **AT-09** | `FR05` | Unregistered plate (`UNREG999`) keeps barrier closed & logs `Denied` | `PASS` |
| **AT-10** | `FR06` | Low confidence (`60% < 85%`) flags `GateLog` for Guard override | `PASS` |
| **AT-11** | `FR07` | Plate check & mandatory photo evidence for citations | `PASS` |
| **AT-12** | `FR08` | Appeal submission & duplicate appeal block | `PASS` |
| **AT-13** | `FR09` | Supervisor reduces `CIT1` (`200 -> 100 EGP`) with mandatory justification | `PASS` |
| **AT-14** | `FR10` | Hosted payment checkout & zero card storage (`C4`) | `PASS` |
| **AT-15** | `FR10` | Finance refund on appealed paid citation & financial CSV report | `PASS` |
| **AT-16** | `FR11` | Admin policy, capacity (`>= occupancy`), and ANPR threshold updates | `PASS` |
| **AT-17** | `FR11` | Consolidated campus occupancy CSV report (`UC20`) | `PASS` |
| **AT-18** | `FR12` | Automated X6 notifications logged for all 4 key events | `PASS` |

---

## 4. Non-Functional Requirements (`NFR1`–`NFR6`)

| NFR | Requirement Target | Where to Verify in `scpms.html` |
| :---: | :--- | :--- |
| **NFR1** | Gate validation `<= 1500 ms`; Peak `500` tx / `15 min`; Page load `< 2s` | **Gate Console** latency bar & **NFR & Security** benchmark button |
| **NFR2** | Lots `07:30–17:00` (`99.8%`); Portal `24/7` (`99.5%`); Offline manual guard (**C5**) | **Gate Console** offline checkbox & **NFR & Security** gate toggles |
| **NFR3** | Event-driven live occupancy sync (`< 1s`); Offline counter shows `Estimated` (**UC10**) | **Overview** lot table & Admin counter toggles |
| **NFR4** | RBAC across 7 roles; PCI-DSS hosted payments (zero card/CVV storage) | Role-filtered navigation bars & **NFR & Security** PCI-DSS audit |
| **NFR5** | Zero local passwords (SSO + single-use Visitor tokens); SIS/HR deactivation | **Sign-In** & **Admin & Policies** SIS/HR simulator |
| **NFR6** | Egyptian PDPL Law No. 151/2020 (plate masking & closed visitor purge) | **NFR & Security** (`Mask License Plates` & `Purge Closed Visitor Records`) |

---

## 5. Launch & Test

```powershell
# Launch Offline Cairo University Web Portal:
start scpms.html

# Run Python unittest Acceptance Suite (19 tests: AT-01–AT-18 + OOP/zero-CORS audit):
python -m unittest discover -s tests -v
# (Or if python is not on PATH: C:\msys64\mingw64\bin\python.exe -m unittest discover -s tests -v)
```

1. Open **System Tests** from the Sign-In header (or after signing in as `adm501`).
2. Click **Run All 18 Acceptance Tests** to verify **`18 / 18 PASS`**.
3. For file-by-file tracing during the defense, see **[CODE_TRACE_AND_TA_GUIDE.md](CODE_TRACE_AND_TA_GUIDE.md)**.
