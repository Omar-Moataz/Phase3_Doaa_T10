#include "PermitController.h"

#include <iomanip>
#include <sstream>

using namespace std;

PermitController::PermitController(DataStore& data,
                                   IStorage* storageProvider,
                                   IPaymentMethod* payment,
                                   ConsoleView& consoleView,
                                   GateEnforcementController& gateCtrl)
    : store(data), view(consoleView), gateController(gateCtrl) {
    storage = storageProvider;
    paymentMethod = payment;
}

void PermitController::run() {
    string mainOptions[6] = {
        "University SSO Login (Student / Staff / Officer / Supervisor / Admin / Finance)",
        "Visitor Portal Login (One-Time Token)",
        "Simulate Gate Entry / Exit (ANPR / QR)",
        "View Sample Demo Login IDs",
        "Create New Account (UC01 / FR01)",
        "NFR & Compliance Tools (NFR1 / NFR2 / NFR4 / NFR6)"
    };

    while (true) {
        int choice = view.promptMenuChoice(
            "Smart Campus Parking & Permit Management System (SCPMS)", mainOptions, 6);

        if (choice == 0) {
            storage->saveAll();
            view.showMessage("All data saved to CSV. Goodbye!");
            break;
        } else if (choice == 1) {
            handleSsoLogin();
        } else if (choice == 2) {
            handleVisitorLogin();
        } else if (choice == 3) {
            gateController.simulateGateAccess();
        } else if (choice == 4) {
            showDemoCredentials();
        } else if (choice == 5) {
            createNewAccount();
        } else if (choice == 6) {
            gateController.runNfrComplianceMenu();
        } else {
            view.showError("Invalid option.");
        }
    }
}

void PermitController::createNewAccount() {
    view.showHeader("Create New Account (UC01 / FR01)");
    view.showMessage("1. Student   2. Staff   3. Visitor (Auto Token)   4. Enforcement Officer");
    view.showMessage("5. Security Supervisor   6. Parking Administrator   7. Finance Staff");
    int roleChoice = view.promptInt("Select role (1-7)");
    if (roleChoice < 1 || roleChoice > 7) {
        view.showError("Invalid role selection.");
        return;
    }

    string fullName = view.promptString("Full name");
    string email = view.promptString("Email address");
    string phone = view.promptString("Phone number");
    if (fullName.empty() || email.empty()) {
        view.showError("Full name and email are required.");
        return;
    }

    if (roleChoice == 3) {
        string today = store.getCurrentDate();
        string expiry = store.addDaysToDate(today, 7);
        string uid = store.generateId("U", store.getUserCount() + 1);
        string token = "VIS-TOKEN-" + to_string(store.getUserCount() + 1);
        if (store.addUser(new Visitor(uid, fullName, email, phone, token, expiry))) {
            storage->saveAll();
            view.showMessage("Visitor account created! ID: " + uid + " | One-Time Token: " + token);
            view.showNotification(email, "Your single-use visitor link token is: " + token + " (valid until " + expiry + ")");
        } else {
            view.showError("Maximum user capacity reached.");
        }
        return;
    }

    string loginId = view.promptString("SSO / Badge / Login ID");
    if (loginId.empty()) {
        view.showError("Login ID is required.");
        return;
    }
    if (store.findMemberBySsoId(loginId) != nullptr ||
        store.findFinanceBySsoId(loginId) != nullptr ||
        store.findOperationalUserByLogin(loginId) != nullptr) {
        view.showError("Account ID '" + loginId + "' already exists.");
        return;
    }

    if (roleChoice == 1 || roleChoice == 2) {
        string dept = view.promptString("Department / Faculty");
        if (dept.empty()) dept = "General Faculty";
        string memberType = (roleChoice == 1) ? "Student" : "Staff";
        string uid = store.generateId("U", store.getUserCount() + 1);
        if (store.addUser(new UniversityMember(uid, fullName, email, phone, loginId, memberType, dept, true))) {
            storage->saveAll();
            view.showMessage(memberType + " account created! ID: " + uid + " | Login SSO ID: " + loginId);
        } else {
            view.showError("Maximum user capacity reached.");
        }
    } else if (roleChoice == 4) {
        string zoneId = view.promptString("Assigned Zone ID (e.g., Z1)");
        if (zoneId.empty()) zoneId = "Z1";
        string uid = store.generateId("U", store.getUserCount() + 1);
        if (store.addUser(new EnforcementOfficer(uid, fullName, email, phone, loginId, zoneId))) {
            storage->saveAll();
            view.showMessage("EnforcementOfficer account created! ID: " + uid + " | Badge/Login: " + loginId);
        } else {
            view.showError("Maximum user capacity reached.");
        }
    } else if (roleChoice == 5) {
        string shift = view.promptString("Shift (Morning / Evening)");
        if (shift.empty()) shift = "Morning";
        if (store.addUser(new SecuritySupervisor(loginId, fullName, email, phone, shift))) {
            storage->saveAll();
            view.showMessage("SecuritySupervisor account created! Login ID: " + loginId);
        } else {
            view.showError("Maximum user capacity reached.");
        }
    } else if (roleChoice == 6) {
        string level = view.promptString("Admin Level (Standard / Senior)");
        if (level.empty()) level = "Standard";
        if (store.addUser(new ParkingAdministrator(loginId, fullName, email, phone, level))) {
            storage->saveAll();
            view.showMessage("ParkingAdministrator account created! Login ID: " + loginId);
        } else {
            view.showError("Maximum user capacity reached.");
        }
    } else if (roleChoice == 7) {
        FinanceAccount fa;
        fa.accountId = store.generateId("F", store.getFinanceAccountCount() + 1);
        fa.ssoId = loginId;
        fa.fullName = fullName;
        fa.email = email;
        fa.isActive = true;
        if (store.addFinanceAccount(fa)) {
            storage->saveAll();
            view.showMessage("FinanceStaff account created! Account: " + fa.accountId + " | Login SSO ID: " + loginId);
        } else {
            view.showError("Maximum finance account capacity reached.");
        }
    }
}

void PermitController::showDemoCredentials() {
    view.showHeader("Sample Pre-Seeded Accounts");
    view.showMessage("Student (Active):       stu101  (Plate: ABC123, Active Permit P1)");
    view.showMessage("Student (Inactive):     stu999  (Tests AT-02 access denial)");
    view.showMessage("Staff / Visitor Host:   stf201  (Plate: STF456, Expired Permit P2)");
    view.showMessage("Visitor One-Time Token: VIS-TOKEN-01");
    view.showMessage("Enforcement Officer:    off301");
    view.showMessage("Security Supervisor:    sup401");
    view.showMessage("Parking Administrator:  adm501");
    view.showMessage("Finance Staff (S6):     fin601");
}

void PermitController::handleSsoLogin() {
    view.showHeader("University Single Sign-On (FR01 / UC01)");
    string ssoId = view.promptString("Enter University SSO ID");

    if (UniversityMember* member = store.findMemberBySsoId(ssoId)) {
        if (!member->isActiveMember()) {
            store.deactivateMemberPermits(member->getUserId());
            view.showError("Access DENIED: Your university account is INACTIVE in SIS/HR.");
            return;
        }
        view.showMessage("Welcome, " + member->getFullName() + " [" + member->getRole() + "]");
        runMemberMenu(*member);
        return;
    }

    if (FinanceAccount* fa = store.findFinanceBySsoId(ssoId)) {
        if (!fa->isActive) {
            view.showError("Access DENIED: Finance Staff account is inactive.");
            return;
        }
        view.showMessage("Welcome, " + fa->fullName + " [FinanceStaff]");
        runFinanceMenu(*fa);
        return;
    }

    if (User* opUser = store.findOperationalUserByLogin(ssoId)) {
        view.showMessage("Welcome, " + opUser->getFullName() + " [" + opUser->getRole() + "]");
        if (EnforcementOfficer* officer = dynamic_cast<EnforcementOfficer*>(opUser)) runOfficerMenu(*officer);
        else if (SecuritySupervisor* sup = dynamic_cast<SecuritySupervisor*>(opUser)) runSupervisorMenu(*sup);
        else if (ParkingAdministrator* admin = dynamic_cast<ParkingAdministrator*>(opUser)) runAdminMenu(*admin);
        return;
    }

    view.showError("Invalid University SSO credentials.");
}

void PermitController::handleVisitorLogin() {
    view.showHeader("Visitor Guest Portal Login (FR01)");
    string token = view.promptString("Enter One-Time Visitor Token");
    Visitor* visitor = store.findVisitorByToken(token);
    if (visitor == nullptr || !visitor->isTokenValid(store.getCurrentDate())) {
        view.showError("Invalid or expired visitor token.");
        return;
    }
    visitor->setOneTimeToken("", "");
    storage->saveAll();
    view.showMessage("Welcome, " + visitor->getFullName() + " [Visitor]");
    runVisitorMenu(*visitor);
}

void PermitController::runMemberMenu(UniversityMember& member) {
    bool isStaff = (member.getMemberType() == "Staff");
    string options[11] = {
        "View Live Parking Availability (FR04)",
        "View My Vehicles & Permits",
        "Register a Vehicle (UC02)",
        "Resubmit a Rejected Vehicle (UC02)",
        "Apply for Parking Permit (FR02 / UC04)",
        "Retry Pending Permit Payment (UC04)",
        "Renew Expired Permit (UC04)",
        "View / Pay Citations & Submit Appeals (FR08 / FR10)",
        "Update Contact Info",
        "Pre-Register & Sponsor Visitor Pass (Staff Host - FR03)",
        "Update Approved Vehicle Record (Staff)"
    };
    int optionCount = isStaff ? 11 : 9;

    while (true) {
        int choice = view.promptMenuChoice(member.getRole() + " Dashboard - " + member.getFullName(),
                                           options, optionCount);
        if (choice == 0) break;

        if (choice == 1) gateController.viewLiveAvailability();
        else if (choice == 2) viewMemberVehiclesAndPermits(member);
        else if (choice == 3) registerVehicle(member);
        else if (choice == 4) resubmitRejectedVehicle(member);
        else if (choice == 5) applyForPermit(member);
        else if (choice == 6) retryPendingPermitPayment(member);
        else if (choice == 7) renewExpiredPermit(member);
        else if (choice == 8) gateController.viewAndManageCitations(member);
        else if (choice == 9) {
            string email = view.promptString("New email");
            string phone = view.promptString("New phone");
            member.updateContactInfo(email, phone);
            storage->saveAll();
            view.showMessage("Contact info updated.");
        } else if (choice == 10 && isStaff) sponsorVisitorPass(member);
        else if (choice == 11 && isStaff) updateApprovedVehicleStaff(member);
        else view.showError("Invalid option.");
    }
}

void PermitController::runVisitorMenu(Visitor& visitor) {
    string options[4] = {
        "View Live Parking Availability (FR04)",
        "Request Temporary Visitor Pass (FR03 / UC06)",
        "View My Visitor Passes & QR Codes",
        "View / Pay Citations & Submit Appeals (FR08 / FR10)"
    };
    while (true) {
        int choice = view.promptMenuChoice("Visitor Portal - " + visitor.getFullName(), options, 4);
        if (choice == 0) break;
        if (choice == 1) gateController.viewLiveAvailability();
        else if (choice == 2) requestVisitorPassSelfReg(visitor);
        else if (choice == 3) viewVisitorPasses(visitor);
        else if (choice == 4) gateController.viewAndManageCitations(visitor);
        else view.showError("Invalid option.");
    }
}

void PermitController::runOfficerMenu(EnforcementOfficer& officer) {
    string options[4] = {
        "Scan Plate & Issue Digital Citation (FR07 / UC11)",
        "Review Flagged Low-Confidence / Offline Gate Events (FR06 / UC09)",
        "Simulate Gate Entry / Exit (FR05 / UC08)",
        "View Live Parking Availability (FR04)"
    };
    while (true) {
        int choice = view.promptMenuChoice("Enforcement Officer / Gate Guard - " + officer.getFullName(), options, 4);
        if (choice == 0) break;
        if (choice == 1) gateController.checkPlateAndIssueCitation(officer);
        else if (choice == 2) gateController.reviewFlaggedGateLogs(officer);
        else if (choice == 3) gateController.simulateGateAccess();
        else if (choice == 4) gateController.viewLiveAvailability();
        else view.showError("Invalid option.");
    }
}

void PermitController::runSupervisorMenu(SecuritySupervisor& supervisor) {
    string options[2] = {
        "Review & Adjudicate Pending Appeals (FR09 / UC15)",
        "View Live Parking Availability (FR04)"
    };
    while (true) {
        int choice = view.promptMenuChoice("Security Supervisor - " + supervisor.getFullName(), options, 2);
        if (choice == 0) break;
        if (choice == 1) gateController.reviewPendingAppeals(supervisor);
        else if (choice == 2) gateController.viewLiveAvailability();
        else view.showError("Invalid option.");
    }
}

void PermitController::runAdminMenu(ParkingAdministrator& admin) {
    string options[7] = {
        "Review & Approve/Reject Vehicle Registrations (UC03)",
        "Configure Parking Policies (FR11 / UC19)",
        "Generate Consolidated Occupancy Report (FR11 / UC20)",
        "Simulate SIS/HR Member Status Change (Deactivate Permits)",
        "View Live Parking Availability (FR04)",
        "Export Consolidated Occupancy Report CSV (UC20)",
        "NFR & Compliance Tools (NFR1 / NFR2 / NFR4 / NFR6)"
    };
    while (true) {
        int choice = view.promptMenuChoice("Parking Administrator - " + admin.getFullName(), options, 7);
        if (choice == 0) break;
        if (choice == 1) reviewVehicleRegistrations(admin);
        else if (choice == 2) configureParkingPolicies(admin);
        else if (choice == 3) generateOccupancyReport();
        else if (choice == 4) simulateSisHrStatusChange();
        else if (choice == 5) gateController.viewLiveAvailability();
        else if (choice == 6) exportOccupancyReportCsv();
        else if (choice == 7) gateController.runNfrComplianceMenu();
        else view.showError("Invalid option.");
    }
}

void PermitController::runFinanceMenu(FinanceAccount& financeUser) {
    string options[4] = {
        "View Payment & Refund Transaction Logs (FR10)",
        "Process Refund via Payment Gateway (FR10 / UC17)",
        "Generate Financial Report (FR10 / UC20)",
        "Export Financial Report CSV (UC20)"
    };
    while (true) {
        int choice = view.promptMenuChoice("Finance Staff - " + financeUser.fullName + " (S6)", options, 4);
        if (choice == 0) break;
        if (choice == 1) gateController.viewTransactionLogs();
        else if (choice == 2) gateController.processRefund();
        else if (choice == 3) gateController.generateFinancialReport();
        else if (choice == 4) gateController.exportFinancialReportCsv();
        else view.showError("Invalid option.");
    }
}

void PermitController::viewMemberVehiclesAndPermits(UniversityMember& member) {
    store.refreshPermitExpirations();
    view.showHeader("My Vehicles & Permits");

    view.showMessage("-- Vehicles --");
    bool anyV = false;
    for (int i = 0; i < store.getVehicleCount(); i++) {
        const Vehicle& v = store.getVehicleAt(i);
        if (v.getOwnerId() == member.getUserId()) {
            view.showMessage(v.getVehicleId() + " | Plate: " + v.getPlateNumber() +
                             " | Type: " + v.getVehicleType() + " | Status: " + v.getApprovalStatus());
            anyV = true;
        }
    }
    if (!anyV) view.showMessage("No vehicles registered.");

    view.showMessage("-- Parking Permits --");
    bool anyP = false;
    for (int i = 0; i < store.getPassCount(); i++) {
        ParkingPermit* pp = dynamic_cast<ParkingPermit*>(store.getPassAt(i));
        if (pp != nullptr && pp->getOwnerId() == member.getUserId()) {
            view.showMessage(pp->getPassId() + " | Plate: " + pp->getAuthorizedPlate() +
                             " | Tier: " + pp->getPermitTier() +
                             " | Valid: " + pp->getValidFrom() + " to " + pp->getValidUntil() +
                             " | Status: " + pp->getStatus() +
                             " | QR: " + (pp->getQrCode().empty() ? "N/A" : pp->getQrCode()));
            anyP = true;
        }
    }
    if (!anyP) view.showMessage("No parking permits found.");
}

void PermitController::registerVehicle(UniversityMember& member) {
    view.showHeader("Register Vehicle (UC02)");
    string plate = store.normalizePlate(view.promptString("License plate number"));
    string vType = view.promptString("Vehicle type (Car / Motorcycle)");

    if (!member.registerVehicle(plate, vType)) {
        view.showError("Invalid vehicle details or inactive account.");
        return;
    }
    if (store.findVehicleByPlate(plate) != nullptr) {
        view.showError("Plate " + plate + " is already registered.");
        return;
    }

    string vId = store.generateId("V", store.getVehicleCount() + 1);
    store.addVehicle(Vehicle(vId, plate, vType, "pending", member.getUserId()));
    storage->saveAll();
    view.showMessage("Vehicle " + vId + " (" + plate + ") registered with status: pending.");
}

void PermitController::resubmitRejectedVehicle(UniversityMember& member) {
    view.showHeader("Resubmit Rejected Vehicle (UC02)");
    bool found = false;
    for (int i = 0; i < store.getVehicleCount(); i++) {
        const Vehicle& v = store.getVehicleAt(i);
        if (v.getOwnerId() == member.getUserId() && v.getApprovalStatus() == "rejected") {
            view.showMessage(v.getVehicleId() + " | Plate: " + v.getPlateNumber() +
                             " | Type: " + v.getVehicleType());
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No rejected vehicles to resubmit.");
        return;
    }

    string vId = view.promptString("Vehicle ID to correct and resubmit");
    Vehicle* v = store.findVehicleById(vId);
    if (v == nullptr || v->getOwnerId() != member.getUserId() || v->getApprovalStatus() != "rejected") {
        view.showError("Invalid vehicle selection.");
        return;
    }

    string newPlate = store.normalizePlate(view.promptString("Corrected plate number"));
    string newType = view.promptString("Corrected vehicle type (Car / Motorcycle)");
    if (newPlate.empty() || newType.empty()) {
        view.showError("Plate and type cannot be empty.");
        return;
    }

    v->setPlateNumber(newPlate);
    v->setVehicleType(newType);
    v->updateApprovalStatus("pending");
    storage->saveAll();
    view.showMessage("Vehicle " + vId + " resubmitted with status: pending.");
}

void PermitController::updateApprovedVehicleStaff(UniversityMember& member) {
    view.showHeader("Update Approved Vehicle Record (Staff)");
    bool found = false;
    for (int i = 0; i < store.getVehicleCount(); i++) {
        const Vehicle& v = store.getVehicleAt(i);
        if (v.getOwnerId() == member.getUserId() && v.getApprovalStatus() == "approved") {
            view.showMessage(v.getVehicleId() + " | Plate: " + v.getPlateNumber() +
                             " | Type: " + v.getVehicleType());
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No approved vehicles found.");
        return;
    }

    string vId = view.promptString("Vehicle ID to update");
    Vehicle* v = store.findVehicleById(vId);
    if (v == nullptr || v->getOwnerId() != member.getUserId() || v->getApprovalStatus() != "approved") {
        view.showError("Invalid vehicle selection.");
        return;
    }

    string newPlate = store.normalizePlate(view.promptString("New plate number"));
    string newType = view.promptString("New vehicle type (Car / Motorcycle)");
    if (newPlate.empty() || newType.empty()) {
        view.showError("Plate and type cannot be empty.");
        return;
    }

    v->setPlateNumber(newPlate);
    v->setVehicleType(newType);
    v->updateApprovalStatus("pending");
    storage->saveAll();
    view.showMessage("Vehicle " + vId + " updated and returned to status: pending.");
}

void PermitController::applyForPermit(UniversityMember& member) {
    view.showHeader("Apply for Parking Permit (FR02 / UC04)");
    bool hasApproved = false;
    for (int i = 0; i < store.getVehicleCount(); i++) {
        const Vehicle& v = store.getVehicleAt(i);
        if (v.getOwnerId() == member.getUserId() && v.getApprovalStatus() == "approved") {
            view.showMessage(v.getVehicleId() + " | Plate: " + v.getPlateNumber() + " | Type: " + v.getVehicleType());
            hasApproved = true;
        }
    }
    if (!hasApproved) {
        view.showError("You need an approved vehicle before applying for a permit.");
        return;
    }

    string vId = view.promptString("Select Approved Vehicle ID");
    Vehicle* v = store.findVehicleById(vId);
    if (v == nullptr || v->getOwnerId() != member.getUserId() || v->getApprovalStatus() != "approved") {
        view.showError("Invalid or unapproved vehicle.");
        return;
    }

    Policies& pol = store.getPolicies();
    view.showMessage("1. Semester (" + view.formatMoney(pol.semesterPermitFee) + ", 120 days)");
    view.showMessage("2. Annual   (" + view.formatMoney(pol.annualPermitFee) + ", 365 days)");
    view.showMessage("3. Faculty  (" + view.formatMoney(pol.facultyPermitFee) + ", 365 days, Staff only)");
    int tierChoice = view.promptInt("Choose tier (1-3)");
    if (tierChoice < 1 || tierChoice > 3) {
        view.showError("Invalid permit tier selection.");
        return;
    }

    string tier = (tierChoice == 2) ? "Annual" : (tierChoice == 3 ? "Faculty" : "Semester");
    int days = (tierChoice == 1) ? 120 : 365;
    bool facultyAccess = (tier == "Faculty");

    string today = store.getCurrentDate();
    string expiry = store.addDaysToDate(today, days);
    string passId = store.generateId("P", store.getPassCount() + 1);

    ParkingPermit* permit = new ParkingPermit(
        passId, "", today, expiry, "pending eligibility",
        tier, facultyAccess, v->getVehicleId(), member.getUserId(), v->getPlateNumber());

    // Event 1: Eligibility check (UC05)
    bool eligible = member.applyForPermit(vId, tier) &&
                    (!facultyAccess || member.getMemberType() == "Staff");
    if (!eligible) {
        permit->setStatus("ineligible");
        store.addPass(permit);
        storage->saveAll();
        view.showError("Eligibility verification failed. Status: ineligible.");
        return;
    }

    permit->setStatus("pending payment");
    view.showMessage("Eligibility verified! Permit " + passId + " is now in: pending payment.");

    // Event 2: Payment confirmation via IPaymentMethod* (UC16)
    (void)paymentMethod;
    if (gateController.processPayment(member.getUserId(), passId, "Permit", store.getPermitFeeForTier(tier))) {
        permit->setStatus("active");
        string qr = permit->generateQR();
        view.showMessage("Permit " + passId + " is ACTIVE! QR: " + qr);
        view.showNotification(member.getEmail(), "Permit " + passId + " is active. QR: " + qr);
    } else {
        view.showMessage("Permit " + passId + " stays in 'pending payment'. You can retry later.");
    }

    store.addPass(permit);
    storage->saveAll();
}

void PermitController::retryPendingPermitPayment(UniversityMember& member) {
    view.showHeader("Retry Pending Permit Payment (UC04)");
    bool found = false;
    for (int i = 0; i < store.getPassCount(); i++) {
        ParkingPermit* pp = dynamic_cast<ParkingPermit*>(store.getPassAt(i));
        if (pp != nullptr && pp->getOwnerId() == member.getUserId() && pp->getStatus() == "pending payment") {
            view.showMessage(pp->getPassId() + " | Plate: " + pp->getAuthorizedPlate() +
                             " | Tier: " + pp->getPermitTier());
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No permits waiting for payment.");
        return;
    }

    string passId = view.promptString("Enter Permit ID to pay");
    ParkingPermit* pp = dynamic_cast<ParkingPermit*>(store.findPassById(passId));
    if (pp == nullptr || pp->getOwnerId() != member.getUserId() || pp->getStatus() != "pending payment") {
        view.showError("Invalid permit selection.");
        return;
    }

    if (gateController.processPayment(member.getUserId(), pp->getPassId(), "Permit",
                                      store.getPermitFeeForTier(pp->getPermitTier()))) {
        pp->setStatus("active");
        string qr = pp->generateQR();
        storage->saveAll();
        view.showMessage("Permit " + pp->getPassId() + " is now ACTIVE! QR: " + qr);
        view.showNotification(member.getEmail(), "Permit " + pp->getPassId() + " activated. QR: " + qr);
    }
}

void PermitController::renewExpiredPermit(UniversityMember& member) {
    store.refreshPermitExpirations();
    view.showHeader("Renew Expired Permit (UC04 / UC05)");
    bool found = false;
    for (int i = 0; i < store.getPassCount(); i++) {
        ParkingPermit* pp = dynamic_cast<ParkingPermit*>(store.getPassAt(i));
        if (pp != nullptr && pp->getOwnerId() == member.getUserId() && pp->getStatus() == "expired") {
            view.showMessage(pp->getPassId() + " | Plate: " + pp->getAuthorizedPlate() +
                             " | Tier: " + pp->getPermitTier() + " | Expired: " + pp->getValidUntil());
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No expired permits found.");
        return;
    }

    string passId = view.promptString("Enter Expired Permit ID to renew");
    ParkingPermit* pp = dynamic_cast<ParkingPermit*>(store.findPassById(passId));
    if (pp == nullptr || pp->getOwnerId() != member.getUserId() || pp->getStatus() != "expired") {
        view.showError("Invalid permit selection.");
        return;
    }

    int days = (pp->getPermitTier() == "Semester") ? 120 : 365;
    string newExpiry = store.addDaysToDate(store.getCurrentDate(), days);
    pp->renewPermit(newExpiry);

    if (gateController.processPayment(member.getUserId(), pp->getPassId(), "Permit",
                                      store.getPermitFeeForTier(pp->getPermitTier()))) {
        pp->setStatus("active");
        string qr = pp->generateQR();
        storage->saveAll();
        view.showMessage("Permit renewed and ACTIVE! New QR: " + qr);
        view.showNotification(member.getEmail(), "Permit " + pp->getPassId() + " renewed until " + newExpiry);
    } else {
        storage->saveAll();
        view.showMessage("Renewal payment failed. Permit stays in 'pending payment'.");
    }
}

void PermitController::sponsorVisitorPass(UniversityMember& staff) {
    view.showHeader("Pre-Register & Sponsor Visitor Pass (FR03 / UC07)");
    string name = view.promptString("Visitor full name");
    string email = view.promptString("Visitor email");
    string phone = view.promptString("Visitor phone");
    string plate = store.normalizePlate(view.promptString("Visitor temporary plate"));
    int days = view.promptInt("Visit duration (days)");
    if (days < 1) days = 1;

    if (name.empty() || plate.empty()) {
        view.showError("Visitor name and plate are required.");
        return;
    }

    ParkingZone* visitorZone = store.findZoneById("Z3");
    if (visitorZone != nullptr && visitorZone->getAvailableSpaces() == 0) {
        view.showError("Visitor parking zone is full.");
        return;
    }

    string today = store.getCurrentDate();
    string expiry = store.addDaysToDate(today, days);
    string visitorId = store.generateId("U", store.getUserCount() + 1);
    string token = "VIS-TOKEN-" + to_string(store.getUserCount() + 1);

    store.addUser(new Visitor(visitorId, name, email, phone, token, expiry));

    string passId = store.generateId("VP", store.getPassCount() + 1);
    VisitorPass* vPass = new VisitorPass(passId, "", today, expiry, "pending", plate, false, visitorId, "");
    if (staff.sponsorVisitorPass(passId)) {
        vPass->approveByHost(staff.getUserId());
    }
    string qr = vPass->getQrCode();
    store.addPass(vPass);
    storage->saveAll();

    view.showMessage("Sponsored Visitor Pass created! ID: " + passId + " | QR: " + qr);
    view.showNotification(email, "Pass " + passId + " sponsored by " + staff.getFullName() +
                                 ". Token: " + token + " | QR: " + qr);
}

void PermitController::requestVisitorPassSelfReg(Visitor& visitor) {
    view.showHeader("Request Temporary Visitor Pass (FR03 / UC06)");
    ParkingZone* visitorZone = store.findZoneById("Z3");
    if (visitorZone != nullptr && visitorZone->getAvailableSpaces() == 0) {
        view.showError("Visitor parking quota is full today.");
        return;
    }

    string plate = store.normalizePlate(view.promptString("Temporary license plate"));
    int days = view.promptInt("Duration in days");
    if (days < 1) days = 1;
    if (!visitor.requestPass(plate)) {
        view.showError("Valid license plate is required.");
        return;
    }

    string today = store.getCurrentDate();
    string expiry = store.addDaysToDate(today, days);
    string passId = store.generateId("VP", store.getPassCount() + 1);
    double fee = store.getPolicies().visitorDailyFee * days;

    if (!gateController.processPayment(visitor.getUserId(), passId, "VisitorPass", fee)) {
        view.showError("No visitor pass was issued.");
        return;
    }

    VisitorPass* vPass = new VisitorPass(passId, "", today, expiry, "active", plate, false, visitor.getUserId(), "");
    string qr = vPass->generateQR();
    store.addPass(vPass);
    storage->saveAll();

    view.showMessage("Visitor Pass " + passId + " active! QR: " + qr);
    view.showNotification(visitor.getEmail(), "Visitor Pass " + passId + " active until " + expiry + ". QR: " + qr);
}

void PermitController::viewVisitorPasses(Visitor& visitor) {
    store.refreshPermitExpirations();
    view.showHeader("My Visitor Passes");
    bool found = false;
    for (int i = 0; i < store.getPassCount(); i++) {
        VisitorPass* vp = dynamic_cast<VisitorPass*>(store.getPassAt(i));
        if (vp != nullptr && vp->getVisitorId() == visitor.getUserId()) {
            view.showMessage(vp->getPassId() + " | Plate: " + vp->getTemporaryPlate() +
                             " | Valid: " + vp->getValidFrom() + " to " + vp->getValidUntil() +
                             " | Sponsored: " + string(vp->getIsHostSponsored() ? "Yes" : "No") +
                             " | Status: " + vp->getStatus() + " | QR: " + vp->getQrCode());
            found = true;
        }
    }
    if (!found) view.showMessage("No visitor passes found.");
}

void PermitController::reviewVehicleRegistrations(ParkingAdministrator& admin) {
    view.showHeader("Review Vehicle Registrations (UC03)");
    bool found = false;
    for (int i = 0; i < store.getVehicleCount(); i++) {
        const Vehicle& v = store.getVehicleAt(i);
        if (v.getApprovalStatus() == "pending" || v.getApprovalStatus() == "under review") {
            view.showMessage(v.getVehicleId() + " | Plate: " + v.getPlateNumber() +
                             " | Type: " + v.getVehicleType() + " | Status: " + v.getApprovalStatus());
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No pending vehicle requests.");
        return;
    }

    Vehicle* v = store.findVehicleById(view.promptString("Vehicle ID to open"));
    if (v == nullptr || (v->getApprovalStatus() != "pending" && v->getApprovalStatus() != "under review")) {
        view.showError("Invalid vehicle selection.");
        return;
    }

    if (v->getApprovalStatus() == "pending") {
        v->updateApprovalStatus("under review");
        storage->saveAll();
        view.showMessage("Status changed: pending -> under review.");
    }

    view.showMessage("1. Approve   2. Reject   0. Leave Under Review");
    int decision = view.promptInt("Action");
    if (decision == 1) {
        admin.approveVehicle(v->getVehicleId(), true);
        v->updateApprovalStatus("approved");
    } else if (decision == 2) {
        admin.approveVehicle(v->getVehicleId(), false);
        v->updateApprovalStatus("rejected");
    } else {
        return;
    }

    storage->saveAll();
    view.showMessage("Vehicle " + v->getVehicleId() + " is now: " + v->getApprovalStatus());
    if (User* owner = store.findUserById(v->getOwnerId())) {
        view.showNotification(owner->getEmail(), "Vehicle " + v->getPlateNumber() +
                                                 " status: " + v->getApprovalStatus());
    }
}

void PermitController::configureParkingPolicies(ParkingAdministrator& admin) {
    view.showHeader("Configure Parking Policies (FR11 / UC19)");
    Policies& pol = store.getPolicies();
    view.showMessage("Semester: " + view.formatMoney(pol.semesterPermitFee) +
                     " | Annual: " + view.formatMoney(pol.annualPermitFee) +
                     " | Faculty: " + view.formatMoney(pol.facultyPermitFee));
    view.showMessage("Visitor/Day: " + view.formatMoney(pol.visitorDailyFee) +
                     " | Fine Rate: " + view.formatMoney(pol.defaultFineRate) +
                     " | ANPR Threshold: " + to_string(static_cast<int>(pol.anprConfidenceThreshold)) + "%");

    view.showDivider();
    view.showMessage("1. Zone Capacity   2. Fees & Fine Rate   3. ANPR Threshold   4. Gate Online/Offline   5. Zone Counter Online/Offline   0. Cancel");
    int choice = view.promptInt("Select");

    if (choice == 1) {
        for (int i = 0; i < store.getZoneCount(); i++) {
            const ParkingZone& z = store.getZoneAt(i);
            view.showMessage(z.getZoneId() + " (" + z.getZoneName() + ") | Cap: " +
                             to_string(z.getTotalCapacity()) + " | Occ: " + to_string(z.getCurrentOccupancy()));
        }
        ParkingZone* z = store.findZoneById(view.promptString("Zone ID"));
        if (z == nullptr) { view.showError("Zone not found."); return; }
        int cap = view.promptInt("New capacity");
        if (cap < 0 || cap < z->getCurrentOccupancy()) {
            view.showError("Capacity cannot be negative or below current occupancy.");
            return;
        }
        admin.configureZoneCapacity(z->getZoneId(), cap);
        z->setTotalCapacity(cap);
        storage->saveAll();
        view.showMessage("Zone " + z->getZoneId() + " capacity updated to " + to_string(cap) + ".");
    } else if (choice == 2) {
        double sem = view.promptDouble("Semester Permit Fee");
        double ann = view.promptDouble("Annual Permit Fee");
        double fac = view.promptDouble("Faculty Permit Fee");
        double vis = view.promptDouble("Visitor Daily Fee");
        double fine = view.promptDouble("Default Fine Rate");
        if (sem < 0 || ann < 0 || fac < 0 || vis < 0 || fine < 0) {
            view.showError("Fees and fine rates cannot be negative.");
            return;
        }
        pol.semesterPermitFee = sem;
        pol.annualPermitFee = ann;
        pol.facultyPermitFee = fac;
        pol.visitorDailyFee = vis;
        pol.defaultFineRate = fine;
        storage->saveAll();
        view.showMessage("Fees and fine rates updated.");
    } else if (choice == 3) {
        double thresh = view.promptDouble("New ANPR Threshold (0-100)");
        if (thresh < 0.0 || thresh > 100.0) {
            view.showError("Threshold must be between 0 and 100.");
            return;
        }
        pol.anprConfidenceThreshold = thresh;
        store.syncGateThresholds();
        storage->saveAll();
        view.showMessage("ANPR threshold updated across all gates.");
    } else if (choice == 4) {
        for (int i = 0; i < store.getGateCount(); i++) {
            const Gate& g = store.getGateAt(i);
            view.showMessage(g.getGateId() + " | " + g.getLocationName() +
                             " | Online: " + string(g.getIsOnline() ? "Yes" : "No"));
        }
        Gate* g = store.findGateById(view.promptString("Gate ID"));
        if (g == nullptr) { view.showError("Gate not found."); return; }
        g->setOnline(view.promptYesNo("Set gate ONLINE?"));
        storage->saveAll();
        view.showMessage("Gate " + g->getGateId() + " updated.");
    } else if (choice == 5) {
        for (int i = 0; i < store.getZoneCount(); i++) {
            const ParkingZone& z = store.getZoneAt(i);
            view.showMessage(z.getZoneId() + " | " + z.getZoneName() +
                             " | Counter: " + string(store.isZoneCounterOnline(z.getZoneId()) ? "Online" : "Offline [Estimated]"));
        }
        string zId = view.promptString("Zone ID");
        if (store.findZoneById(zId) == nullptr) {
            view.showError("Zone not found.");
            return;
        }
        bool online = view.promptYesNo("Set zone counter ONLINE?");
        store.setZoneCounterOnline(zId, online);
        view.showMessage("Zone " + zId + " counter is now " + string(online ? "ONLINE (Live)" : "OFFLINE ([Estimated])") + ".");
    }
}

void PermitController::exportOccupancyReportCsv() {
    if (store.exportOccupancyReportCsv("report_occupancy.csv")) {
        view.showMessage("Exported consolidated occupancy report to data/report_occupancy.csv.");
    } else {
        view.showError("Failed to export occupancy report CSV.");
    }
}

void PermitController::generateOccupancyReport() {
    view.showHeader("Consolidated Occupancy Report (FR11 / UC20)");
    int totalCap = 0, totalOcc = 0;

    for (int i = 0; i < store.getZoneCount(); i++) {
        const ParkingZone& z = store.getZoneAt(i);
        int entries = 0, exits = 0;
        for (int j = 0; j < store.getGateLogCount(); j++) {
            const GateLog& l = store.getGateLogAt(j);
            if (l.getZoneId() == z.getZoneId() &&
                (l.getDecision() == "Approved" || l.getDecision() == "Manual Override Approved")) {
                if (l.getDirection() == "Entry") entries++;
                else if (l.getDirection() == "Exit") exits++;
            }
        }
        double util = z.getTotalCapacity() > 0 ? (100.0 * z.getCurrentOccupancy() / z.getTotalCapacity()) : 0.0;
        ostringstream oss;
        oss << z.getZoneId() << " (" << z.getZoneName() << ") | Cap: " << z.getTotalCapacity()
            << " | Occ: " << z.getCurrentOccupancy() << " | Free: " << z.getAvailableSpaces()
            << " | Util: " << fixed << setprecision(1) << util << "%"
            << " | Entries: " << entries << " | Exits: " << exits;
        view.showMessage(oss.str());
        totalCap += z.getTotalCapacity();
        totalOcc += z.getCurrentOccupancy();
    }
    view.showDivider();
    view.showMessage("TOTAL CAMPUS | Capacity: " + to_string(totalCap) +
                     " | Occupied: " + to_string(totalOcc) +
                     " | Available: " + to_string(totalCap - totalOcc));
}

void PermitController::simulateSisHrStatusChange() {
    view.showHeader("Simulate SIS/HR Membership Change (X5)");
    for (int i = 0; i < store.getUserCount(); i++) {
        UniversityMember* m = dynamic_cast<UniversityMember*>(store.getUserAt(i));
        if (m != nullptr) {
            view.showMessage(m->getUserId() + " | SSO: " + m->getSsoId() +
                             " | " + m->getFullName() + " | Active: " + string(m->isActiveMember() ? "Yes" : "No"));
        }
    }

    UniversityMember* m = store.findMemberBySsoId(view.promptString("Member SSO ID to toggle"));
    if (m == nullptr) {
        view.showError("Member not found.");
        return;
    }

    bool active = !m->isActiveMember();
    m->setActive(active);
    if (!active) {
        store.deactivateMemberPermits(m->getUserId());
        view.showMessage(m->getFullName() + " marked INACTIVE. Active permits deactivated.");
        view.showNotification(m->getEmail(), "University status inactive; active permits deactivated.");
    } else {
        view.showMessage(m->getFullName() + " marked ACTIVE.");
    }
    storage->saveAll();
}
