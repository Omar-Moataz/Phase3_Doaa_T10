#include "DataStore.h"

#include <algorithm>
#include <cctype>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <sstream>

using namespace std;

DataStore::DataStore(const string& dir) {
    dataDir = dir;
    userCount = 0;
    financeAccountCount = 0;
    vehicleCount = 0;
    passCount = 0;
    zoneCount = 0;
    for (int i = 0; i < MAX_ZONES; i++) {
        zoneCounterOnline[i] = true;
    }
    gateCount = 0;
    gateLogCount = 0;
    citationCount = 0;
    appealCount = 0;
    transactionCount = 0;

    policies.semesterPermitFee = 500.0;
    policies.annualPermitFee = 900.0;
    policies.facultyPermitFee = 700.0;
    policies.visitorDailyFee = 50.0;
    policies.defaultFineRate = 200.0;
    policies.anprConfidenceThreshold = 85.0;
}

DataStore::~DataStore() {
    clearAll();
}

void DataStore::clearAll() {
    for (int i = 0; i < userCount; i++) {
        delete users[i];
    }
    for (int i = 0; i < passCount; i++) {
        delete passes[i];
    }
    userCount = 0;
    financeAccountCount = 0;
    vehicleCount = 0;
    passCount = 0;
    zoneCount = 0;
    for (int i = 0; i < MAX_ZONES; i++) {
        zoneCounterOnline[i] = true;
    }
    gateCount = 0;
    gateLogCount = 0;
    citationCount = 0;
    appealCount = 0;
    transactionCount = 0;
}

int DataStore::splitCsvLine(const string& line, string fields[], int maxFields) const {
    int count = 0;
    stringstream ss(line);
    string item;
    while (count < maxFields && getline(ss, item, ',')) {
        if (!item.empty() && item.back() == '\r') {
            item.pop_back();
        }
        fields[count] = item;
        count++;
    }
    if (!line.empty() && line.back() == ',' && count < maxFields) {
        fields[count] = "";
        count++;
    }
    return count;
}

string DataStore::sanitize(const string& text) const {
    string clean = text;
    replace(clean.begin(), clean.end(), ',', ';');
    replace(clean.begin(), clean.end(), '\n', ' ');
    replace(clean.begin(), clean.end(), '\r', ' ');
    return clean;
}

void DataStore::loadAll() {
    filesystem::create_directories(dataDir);
    if (!filesystem::exists(dataDir + "/users.csv")) {
        clearAll();
        seedDefaultData();
        saveAll();
        return;
    }
    clearAll();
    loadPolicies();
    loadUsers();
    loadFinanceAccounts();
    loadVehicles();
    loadPasses();
    loadZones();
    loadGates();
    loadGateLogs();
    loadCitations();
    loadAppeals();
    loadTransactions();
    refreshPermitExpirations();
}

void DataStore::saveAll() const {
    filesystem::create_directories(dataDir);
    savePolicies();
    saveUsers();
    saveFinanceAccounts();
    saveVehicles();
    savePasses();
    saveZones();
    saveGates();
    saveGateLogs();
    saveCitations();
    saveAppeals();
    saveTransactions();
}

string DataStore::normalizePlate(const string& raw) const {
    string result;
    int len = static_cast<int>(raw.length());
    for (int i = 0; i < len; i++) {
        unsigned char ch = static_cast<unsigned char>(raw[i]);
        if (isalnum(ch)) {
            result.push_back(static_cast<char>(toupper(ch)));
        }
    }
    return result;
}

string DataStore::getCurrentDate() const {
    time_t now = time(nullptr);
    tm* localTm = localtime(&now);
    char buffer[16];
    strftime(buffer, sizeof(buffer), "%Y-%m-%d", localTm);
    return string(buffer);
}

string DataStore::getCurrentDateTime() const {
    time_t now = time(nullptr);
    tm* localTm = localtime(&now);
    char buffer[24];
    strftime(buffer, sizeof(buffer), "%Y-%m-%d %H:%M", localTm);
    return string(buffer);
}

string DataStore::addDaysToDate(const string& date, int days) const {
    int y = 0, m = 0, d = 0;
    char sep1 = 0, sep2 = 0;
    istringstream iss(date);
    if (!(iss >> y >> sep1 >> m >> sep2 >> d)) {
        return date;
    }
    tm t{};
    t.tm_year = y - 1900;
    t.tm_mon = m - 1;
    t.tm_mday = d + days;
    mktime(&t);
    char buffer[16];
    strftime(buffer, sizeof(buffer), "%Y-%m-%d", &t);
    return string(buffer);
}

string DataStore::generateId(const string& prefix, int nextNumber) const {
    return prefix + to_string(nextNumber);
}

void DataStore::seedDefaultData() {
    string today = getCurrentDate();
    string nextYear = addDaysToDate(today, 365);
    string lastYearStart = addDaysToDate(today, -400);
    string lastYearEnd = addDaysToDate(today, -35);

    addUser(new UniversityMember("U1", "Ahmed Ali", "ahmed.ali@cu.edu.eg", "01000000001",
                                 "stu101", "Student", "Computer Science", true));
    addUser(new UniversityMember("U2", "Omar Graduated", "omar.grad@cu.edu.eg", "01000000002",
                                 "stu999", "Student", "Information Systems", false));
    addUser(new UniversityMember("U3", "Dr. Mona Hassan", "mona.hassan@cu.edu.eg", "01000000003",
                                 "stf201", "Staff", "Software Engineering", true));
    addUser(new Visitor("U4", "Khaled Guest", "khaled.guest@gmail.com", "01000000004",
                        "VIS-TOKEN-01", nextYear));
    addUser(new EnforcementOfficer("U5", "Officer Tarek", "tarek.sec@cu.edu.eg", "01000000005",
                                   "off301", "Z1"));
    addUser(new SecuritySupervisor("U6", "Supervisor Hany", "hany.sup@cu.edu.eg", "01000000006",
                                   "Morning"));
    addUser(new ParkingAdministrator("U7", "Admin Sara", "sara.admin@cu.edu.eg", "01000000007",
                                     "Senior"));

    FinanceAccount fa;
    fa.accountId = "F1";
    fa.ssoId = "fin601";
    fa.fullName = "Nadia Finance";
    fa.email = "nadia.fin@cu.edu.eg";
    fa.isActive = true;
    addFinanceAccount(fa);

    addVehicle(Vehicle("V1", "ABC123", "Car", "approved", "U1"));
    addVehicle(Vehicle("V2", "STF456", "Car", "approved", "U3"));

    addPass(new ParkingPermit("P1", "QR-P1-" + nextYear, today, nextYear, "active",
                              "Semester", false, "V1", "U1", "ABC123"));
    addPass(new ParkingPermit("P2", "QR-P2-" + lastYearEnd, lastYearStart, lastYearEnd, "expired",
                              "Faculty", true, "V2", "U3", "STF456"));

    addZone(ParkingZone("Z1", "Main Student Lot", 200, 50, false));
    addZone(ParkingZone("Z2", "Faculty Lot", 100, 20, true));
    addZone(ParkingZone("Z3", "Visitor East Lot", 80, 10, false));

    addGate(Gate("G1", "North Main Entry", "Entry", true, policies.anprConfidenceThreshold, "Z1"));
    addGate(Gate("G2", "North Main Exit", "Exit", true, policies.anprConfidenceThreshold, "Z1"));
    addGate(Gate("G3", "Faculty Entry Gate", "Entry", true, policies.anprConfidenceThreshold, "Z2"));
    addGate(Gate("G4", "Visitor Entry Gate", "Entry", true, policies.anprConfidenceThreshold, "Z3"));

    addTransaction(PaymentTransaction("TX1", 500.0, "Permit", "Paid", today, "P1", "U1", 0.0));
}

void DataStore::refreshPermitExpirations() {
    string today = getCurrentDate();
    bool changed = false;
    for (int i = 0; i < passCount; i++) {
        if (passes[i]->getStatus() == "active" && today > passes[i]->getValidUntil()) {
            passes[i]->setStatus("expired");
            changed = true;
        }
    }
    if (changed) saveAll();
}

void DataStore::deactivateMemberPermits(const string& memberId) {
    for (int i = 0; i < passCount; i++) {
        ParkingPermit* permit = dynamic_cast<ParkingPermit*>(passes[i]);
        if (permit != nullptr && permit->getOwnerId() == memberId && permit->getStatus() == "active") {
            permit->deactivate();
        }
    }
    saveAll();
}

// --- CSV Load / Save ---

void DataStore::loadPolicies() {
    ifstream in(dataDir + "/policies.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    if (getline(in, line) && !line.empty()) {
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 6) {
            policies.semesterPermitFee = stod(f[0]);
            policies.annualPermitFee = stod(f[1]);
            policies.facultyPermitFee = stod(f[2]);
            policies.visitorDailyFee = stod(f[3]);
            policies.defaultFineRate = stod(f[4]);
            policies.anprConfidenceThreshold = stod(f[5]);
        }
    }
}

void DataStore::savePolicies() const {
    ofstream out(dataDir + "/policies.csv");
    out << "semesterPermitFee,annualPermitFee,facultyPermitFee,visitorDailyFee,defaultFineRate,anprConfidenceThreshold\n";
    out << fixed << setprecision(2)
        << policies.semesterPermitFee << "," << policies.annualPermitFee << ","
        << policies.facultyPermitFee << "," << policies.visitorDailyFee << ","
        << policies.defaultFineRate << "," << policies.anprConfidenceThreshold << "\n";
}

void DataStore::loadUsers() {
    ifstream in(dataDir + "/users.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n < 9) continue;
        if (f[0] == "UniversityMember") {
            addUser(new UniversityMember(f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8] == "1"));
        } else if (f[0] == "Visitor") {
            addUser(new Visitor(f[1], f[2], f[3], f[4], f[5], f[6]));
        } else if (f[0] == "EnforcementOfficer") {
            addUser(new EnforcementOfficer(f[1], f[2], f[3], f[4], f[5], f[6]));
        } else if (f[0] == "SecuritySupervisor") {
            addUser(new SecuritySupervisor(f[1], f[2], f[3], f[4], f[5]));
        } else if (f[0] == "ParkingAdministrator") {
            addUser(new ParkingAdministrator(f[1], f[2], f[3], f[4], f[5]));
        }
    }
}

void DataStore::saveUsers() const {
    ofstream out(dataDir + "/users.csv");
    out << "classType,userId,fullName,email,phoneNumber,extra1,extra2,extra3,extra4\n";
    for (int i = 0; i < userCount; i++) {
        User* u = users[i];
        if (UniversityMember* m = dynamic_cast<UniversityMember*>(u)) {
            out << "UniversityMember," << sanitize(m->getUserId()) << ","
                << sanitize(m->getFullName()) << "," << sanitize(m->getEmail()) << ","
                << sanitize(m->getPhoneNumber()) << "," << sanitize(m->getSsoId()) << ","
                << sanitize(m->getMemberType()) << "," << sanitize(m->getDepartment()) << ","
                << (m->isActiveMember() ? "1" : "0") << "\n";
        } else if (Visitor* v = dynamic_cast<Visitor*>(u)) {
            out << "Visitor," << sanitize(v->getUserId()) << ","
                << sanitize(v->getFullName()) << "," << sanitize(v->getEmail()) << ","
                << sanitize(v->getPhoneNumber()) << "," << sanitize(v->getOneTimeToken()) << ","
                << sanitize(v->getTokenExpiresAt()) << ",,\n";
        } else if (EnforcementOfficer* o = dynamic_cast<EnforcementOfficer*>(u)) {
            out << "EnforcementOfficer," << sanitize(o->getUserId()) << ","
                << sanitize(o->getFullName()) << "," << sanitize(o->getEmail()) << ","
                << sanitize(o->getPhoneNumber()) << "," << sanitize(o->getBadgeNumber()) << ","
                << sanitize(o->getAssignedZone()) << ",,\n";
        } else if (SecuritySupervisor* s = dynamic_cast<SecuritySupervisor*>(u)) {
            out << "SecuritySupervisor," << sanitize(s->getUserId()) << ","
                << sanitize(s->getFullName()) << "," << sanitize(s->getEmail()) << ","
                << sanitize(s->getPhoneNumber()) << "," << sanitize(s->getShift()) << ",,,\n";
        } else if (ParkingAdministrator* a = dynamic_cast<ParkingAdministrator*>(u)) {
            out << "ParkingAdministrator," << sanitize(a->getUserId()) << ","
                << sanitize(a->getFullName()) << "," << sanitize(a->getEmail()) << ","
                << sanitize(a->getPhoneNumber()) << "," << sanitize(a->getAdminLevel()) << ",,,\n";
        }
    }
}

void DataStore::loadFinanceAccounts() {
    ifstream in(dataDir + "/finance_accounts.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 5) {
            FinanceAccount fa;
            fa.accountId = f[0];
            fa.ssoId = f[1];
            fa.fullName = f[2];
            fa.email = f[3];
            fa.isActive = (f[4] == "1");
            addFinanceAccount(fa);
        }
    }
}

void DataStore::saveFinanceAccounts() const {
    ofstream out(dataDir + "/finance_accounts.csv");
    out << "accountId,ssoId,fullName,email,isActive\n";
    for (int i = 0; i < financeAccountCount; i++) {
        const FinanceAccount& fa = financeAccounts[i];
        out << sanitize(fa.accountId) << "," << sanitize(fa.ssoId) << ","
            << sanitize(fa.fullName) << "," << sanitize(fa.email) << ","
            << (fa.isActive ? "1" : "0") << "\n";
    }
}

void DataStore::loadVehicles() {
    ifstream in(dataDir + "/vehicles.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 5) addVehicle(Vehicle(f[0], f[1], f[2], f[3], f[4]));
    }
}

void DataStore::saveVehicles() const {
    ofstream out(dataDir + "/vehicles.csv");
    out << "vehicleId,plateNumber,vehicleType,approvalStatus,ownerId\n";
    for (int i = 0; i < vehicleCount; i++) {
        const Vehicle& v = vehicles[i];
        out << sanitize(v.getVehicleId()) << "," << sanitize(v.getPlateNumber()) << ","
            << sanitize(v.getVehicleType()) << "," << sanitize(v.getApprovalStatus()) << ","
            << sanitize(v.getOwnerId()) << "\n";
    }
}

void DataStore::loadPasses() {
    ifstream in(dataDir + "/passes.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n < 11) continue;
        if (f[0] == "ParkingPermit") {
            addPass(new ParkingPermit(
                f[1], f[2], f[3], f[4], f[5], f[6], f[7] == "1", f[8], f[9], f[10]));
        } else if (f[0] == "VisitorPass") {
            addPass(new VisitorPass(
                f[1], f[2], f[3], f[4], f[5], f[6], f[7] == "1", f[8], f[9]));
        }
    }
}

void DataStore::savePasses() const {
    ofstream out(dataDir + "/passes.csv");
    out << "passType,passId,qrCode,validFrom,validUntil,status,extra1,extra2,extra3,extra4,extra5\n";
    for (int i = 0; i < passCount; i++) {
        AccessPass* p = passes[i];
        if (ParkingPermit* pp = dynamic_cast<ParkingPermit*>(p)) {
            out << "ParkingPermit," << sanitize(pp->getPassId()) << ","
                << sanitize(pp->getQrCode()) << "," << sanitize(pp->getValidFrom()) << ","
                << sanitize(pp->getValidUntil()) << "," << sanitize(pp->getStatus()) << ","
                << sanitize(pp->getPermitTier()) << "," << (pp->hasFacultyZoneAccess() ? "1" : "0") << ","
                << sanitize(pp->getVehicleId()) << "," << sanitize(pp->getOwnerId()) << ","
                << sanitize(pp->getAuthorizedPlate()) << "\n";
        } else if (VisitorPass* vp = dynamic_cast<VisitorPass*>(p)) {
            out << "VisitorPass," << sanitize(vp->getPassId()) << ","
                << sanitize(vp->getQrCode()) << "," << sanitize(vp->getValidFrom()) << ","
                << sanitize(vp->getValidUntil()) << "," << sanitize(vp->getStatus()) << ","
                << sanitize(vp->getTemporaryPlate()) << "," << (vp->getIsHostSponsored() ? "1" : "0") << ","
                << sanitize(vp->getVisitorId()) << "," << sanitize(vp->getSponsorHostId()) << ",\n";
        }
    }
}

void DataStore::loadZones() {
    ifstream in(dataDir + "/zones.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 5) addZone(ParkingZone(f[0], f[1], stoi(f[2]), stoi(f[3]), f[4] == "1"));
    }
}

void DataStore::saveZones() const {
    ofstream out(dataDir + "/zones.csv");
    out << "zoneId,zoneName,totalCapacity,currentOccupancy,isFacultyOnly\n";
    for (int i = 0; i < zoneCount; i++) {
        const ParkingZone& z = zones[i];
        out << sanitize(z.getZoneId()) << "," << sanitize(z.getZoneName()) << ","
            << z.getTotalCapacity() << "," << z.getCurrentOccupancy() << ","
            << (z.getIsFacultyOnly() ? "1" : "0") << "\n";
    }
}

void DataStore::loadGates() {
    ifstream in(dataDir + "/gates.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 6) addGate(Gate(f[0], f[1], f[2], f[3] == "1", stod(f[4]), f[5]));
    }
}

void DataStore::saveGates() const {
    ofstream out(dataDir + "/gates.csv");
    out << "gateId,locationName,direction,isOnline,confidenceThreshold,zoneId\n";
    for (int i = 0; i < gateCount; i++) {
        const Gate& g = gates[i];
        out << sanitize(g.getGateId()) << "," << sanitize(g.getLocationName()) << ","
            << sanitize(g.getDirection()) << "," << (g.getIsOnline() ? "1" : "0") << ","
            << fixed << setprecision(2) << g.getConfidenceThreshold() << ","
            << sanitize(g.getZoneId()) << "\n";
    }
}

void DataStore::loadGateLogs() {
    ifstream in(dataDir + "/gate_logs.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 10) {
            addGateLog(GateLog(f[0], f[1], f[2], stod(f[3]), f[4],
                               f[5] == "1", f[6], f[7], f[8], f[9]));
        }
    }
}

void DataStore::saveGateLogs() const {
    ofstream out(dataDir + "/gate_logs.csv");
    out << "logId,timestamp,capturedPlate,confidenceScore,decision,flaggedForReview,gateId,zoneId,passId,direction\n";
    for (int i = 0; i < gateLogCount; i++) {
        const GateLog& l = gateLogs[i];
        out << sanitize(l.getLogId()) << "," << sanitize(l.getTimestamp()) << ","
            << sanitize(l.getCapturedPlate()) << "," << fixed << setprecision(2) << l.getConfidenceScore() << ","
            << sanitize(l.getDecision()) << "," << (l.isFlagged() ? "1" : "0") << ","
            << sanitize(l.getGateId()) << "," << sanitize(l.getZoneId()) << ","
            << sanitize(l.getPassId()) << "," << sanitize(l.getDirection()) << "\n";
    }
}

void DataStore::loadCitations() {
    ifstream in(dataDir + "/citations.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 11) {
            addCitation(Citation(f[0], f[1], f[2], f[3], stod(f[4]), f[5],
                                 f[6], f[7], f[8], f[9] == "1", stod(f[10])));
        }
    }
}

void DataStore::saveCitations() const {
    ofstream out(dataDir + "/citations.csv");
    out << "citationId,issuedAt,citedPlate,violationType,fineAmount,status,officerId,zoneId,evidenceNote,wasPaid,originalFineAmount\n";
    for (int i = 0; i < citationCount; i++) {
        const Citation& c = citations[i];
        out << sanitize(c.getCitationId()) << "," << sanitize(c.getIssuedAt()) << ","
            << sanitize(c.getCitedPlate()) << "," << sanitize(c.getViolationType()) << ","
            << fixed << setprecision(2) << c.getFineAmount() << "," << sanitize(c.getStatus()) << ","
            << sanitize(c.getOfficerId()) << "," << sanitize(c.getZoneId()) << ","
            << sanitize(c.getEvidenceNote()) << "," << (c.getWasPaid() ? "1" : "0") << ","
            << fixed << setprecision(2) << c.getOriginalFineAmount() << "\n";
    }
}

void DataStore::loadAppeals() {
    ifstream in(dataDir + "/appeals.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 7) addAppeal(Appeal(f[0], f[1], f[2], f[3], f[4], f[5], f[6]));
    }
}

void DataStore::saveAppeals() const {
    ofstream out(dataDir + "/appeals.csv");
    out << "appealId,submittedAt,reason,decision,reviewerJustification,citationId,reviewerId\n";
    for (int i = 0; i < appealCount; i++) {
        const Appeal& a = appeals[i];
        out << sanitize(a.getAppealId()) << "," << sanitize(a.getSubmittedAt()) << ","
            << sanitize(a.getReason()) << "," << sanitize(a.getDecision()) << ","
            << sanitize(a.getReviewerJustification()) << "," << sanitize(a.getCitationId()) << ","
            << sanitize(a.getReviewerId()) << "\n";
    }
}

void DataStore::loadTransactions() {
    ifstream in(dataDir + "/transactions.csv");
    if (!in.is_open()) return;
    string line;
    getline(in, line);
    while (getline(in, line)) {
        if (line.empty()) continue;
        string f[16];
        int n = splitCsvLine(line, f, 16);
        if (n >= 8) {
            addTransaction(PaymentTransaction(f[0], stod(f[1]), f[2], f[3],
                                              f[4], f[5], f[6], stod(f[7])));
        }
    }
}

void DataStore::saveTransactions() const {
    ofstream out(dataDir + "/transactions.csv");
    out << "transactionId,amount,paymentType,status,paidAt,referenceId,userId,refundedAmount\n";
    for (int i = 0; i < transactionCount; i++) {
        const PaymentTransaction& t = transactions[i];
        out << sanitize(t.getTransactionId()) << "," << fixed << setprecision(2) << t.getAmount() << ","
            << sanitize(t.getPaymentType()) << "," << sanitize(t.getStatus()) << ","
            << sanitize(t.getPaidAt()) << "," << sanitize(t.getReferenceId()) << ","
            << sanitize(t.getUserId()) << "," << fixed << setprecision(2) << t.getRefundedAmount() << "\n";
    }
}

// --- Array Add / Access ---

bool DataStore::addUser(User* user) {
    if (userCount >= MAX_USERS || user == nullptr) return false;
    users[userCount] = user;
    userCount++;
    return true;
}
int DataStore::getUserCount() const { return userCount; }
User* DataStore::getUserAt(int index) const { return users[index]; }

bool DataStore::addFinanceAccount(const FinanceAccount& account) {
    if (financeAccountCount >= MAX_FINANCE) return false;
    financeAccounts[financeAccountCount] = account;
    financeAccountCount++;
    return true;
}
int DataStore::getFinanceAccountCount() const { return financeAccountCount; }
const FinanceAccount& DataStore::getFinanceAccountAt(int index) const { return financeAccounts[index]; }

bool DataStore::addVehicle(const Vehicle& vehicle) {
    if (vehicleCount >= MAX_VEHICLES) return false;
    vehicles[vehicleCount] = vehicle;
    vehicleCount++;
    return true;
}
int DataStore::getVehicleCount() const { return vehicleCount; }
Vehicle& DataStore::getVehicleAt(int index) { return vehicles[index]; }
const Vehicle& DataStore::getVehicleAt(int index) const { return vehicles[index]; }

bool DataStore::addPass(AccessPass* pass) {
    if (passCount >= MAX_PASSES || pass == nullptr) return false;
    passes[passCount] = pass;
    passCount++;
    return true;
}
int DataStore::getPassCount() const { return passCount; }
AccessPass* DataStore::getPassAt(int index) const { return passes[index]; }

bool DataStore::addZone(const ParkingZone& zone) {
    if (zoneCount >= MAX_ZONES) return false;
    zones[zoneCount] = zone;
    zoneCounterOnline[zoneCount] = true;
    zoneCount++;
    return true;
}
int DataStore::getZoneCount() const { return zoneCount; }
ParkingZone& DataStore::getZoneAt(int index) { return zones[index]; }
const ParkingZone& DataStore::getZoneAt(int index) const { return zones[index]; }

bool DataStore::addGate(const Gate& gate) {
    if (gateCount >= MAX_GATES) return false;
    gates[gateCount] = gate;
    gateCount++;
    return true;
}
int DataStore::getGateCount() const { return gateCount; }
Gate& DataStore::getGateAt(int index) { return gates[index]; }
const Gate& DataStore::getGateAt(int index) const { return gates[index]; }

bool DataStore::addGateLog(const GateLog& log) {
    if (gateLogCount >= MAX_LOGS) return false;
    gateLogs[gateLogCount] = log;
    gateLogCount++;
    return true;
}
int DataStore::getGateLogCount() const { return gateLogCount; }
GateLog& DataStore::getGateLogAt(int index) { return gateLogs[index]; }
const GateLog& DataStore::getGateLogAt(int index) const { return gateLogs[index]; }

bool DataStore::addCitation(const Citation& citation) {
    if (citationCount >= MAX_CITATIONS) return false;
    citations[citationCount] = citation;
    citationCount++;
    return true;
}
int DataStore::getCitationCount() const { return citationCount; }
Citation& DataStore::getCitationAt(int index) { return citations[index]; }
const Citation& DataStore::getCitationAt(int index) const { return citations[index]; }

bool DataStore::addAppeal(const Appeal& appeal) {
    if (appealCount >= MAX_APPEALS) return false;
    appeals[appealCount] = appeal;
    appealCount++;
    return true;
}
int DataStore::getAppealCount() const { return appealCount; }
Appeal& DataStore::getAppealAt(int index) { return appeals[index]; }
const Appeal& DataStore::getAppealAt(int index) const { return appeals[index]; }

bool DataStore::addTransaction(const PaymentTransaction& tx) {
    if (transactionCount >= MAX_TRANSACTIONS) return false;
    transactions[transactionCount] = tx;
    transactionCount++;
    return true;
}
int DataStore::getTransactionCount() const { return transactionCount; }
PaymentTransaction& DataStore::getTransactionAt(int index) { return transactions[index]; }
const PaymentTransaction& DataStore::getTransactionAt(int index) const { return transactions[index]; }

Policies& DataStore::getPolicies() { return policies; }
const Policies& DataStore::getPolicies() const { return policies; }

double DataStore::getPermitFeeForTier(const string& tier) const {
    if (tier == "Annual") return policies.annualPermitFee;
    if (tier == "Faculty") return policies.facultyPermitFee;
    return policies.semesterPermitFee;
}

void DataStore::syncGateThresholds() {
    for (int i = 0; i < gateCount; i++) {
        gates[i].setConfidenceThreshold(policies.anprConfidenceThreshold);
    }
}

// --- Lookups ---

User* DataStore::findUserById(const string& userId) {
    for (int i = 0; i < userCount; i++) {
        if (users[i]->getUserId() == userId) return users[i];
    }
    return nullptr;
}

UniversityMember* DataStore::findMemberBySsoId(const string& ssoId) {
    for (int i = 0; i < userCount; i++) {
        UniversityMember* m = dynamic_cast<UniversityMember*>(users[i]);
        if (m != nullptr && (m->getSsoId() == ssoId || m->getUserId() == ssoId)) return m;
    }
    return nullptr;
}

Visitor* DataStore::findVisitorByToken(const string& token) {
    for (int i = 0; i < userCount; i++) {
        Visitor* v = dynamic_cast<Visitor*>(users[i]);
        if (v != nullptr && v->getOneTimeToken() == token) return v;
    }
    return nullptr;
}

FinanceAccount* DataStore::findFinanceBySsoId(const string& ssoId) {
    for (int i = 0; i < financeAccountCount; i++) {
        if (financeAccounts[i].ssoId == ssoId || financeAccounts[i].accountId == ssoId) {
            return &financeAccounts[i];
        }
    }
    return nullptr;
}

User* DataStore::findOperationalUserByLogin(const string& loginId) {
    for (int i = 0; i < userCount; i++) {
        if (users[i]->getUserId() == loginId) return users[i];
        if (EnforcementOfficer* o = dynamic_cast<EnforcementOfficer*>(users[i])) {
            if (o->getBadgeNumber() == loginId) return o;
        }
        if (SecuritySupervisor* s = dynamic_cast<SecuritySupervisor*>(users[i])) {
            if (loginId == "sup401" && s->getUserId() == "U6") return s;
        }
        if (ParkingAdministrator* a = dynamic_cast<ParkingAdministrator*>(users[i])) {
            if (loginId == "adm501" && a->getUserId() == "U7") return a;
        }
    }
    return nullptr;
}

Vehicle* DataStore::findVehicleById(const string& vehicleId) {
    for (int i = 0; i < vehicleCount; i++) {
        if (vehicles[i].getVehicleId() == vehicleId) return &vehicles[i];
    }
    return nullptr;
}

bool DataStore::isZoneCounterOnline(const string& zoneId) const {
    for (int i = 0; i < zoneCount; i++) {
        if (zones[i].getZoneId() == zoneId) {
            return zoneCounterOnline[i];
        }
    }
    return false;
}

bool DataStore::setZoneCounterOnline(const string& zoneId, bool online) {
    for (int i = 0; i < zoneCount; i++) {
        if (zones[i].getZoneId() == zoneId) {
            zoneCounterOnline[i] = online;
            return true;
        }
    }
    return false;
}

bool DataStore::isZoneEstimated(const string& zoneId) const {
    if (!isZoneCounterOnline(zoneId)) {
        return true;
    }
    for (int i = 0; i < gateCount; i++) {
        if (gates[i].getZoneId() == zoneId && !gates[i].getIsOnline()) {
            return true;
        }
    }
    return false;
}

int DataStore::countUsersByRole(const string& roleName) const {
    if (roleName == "FinanceStaff") {
        return financeAccountCount;
    }
    int total = 0;
    for (int i = 0; i < userCount; i++) {
        if (users[i]->getRole() == roleName) {
            total++;
        }
    }
    return total;
}

int DataStore::purgeClosedVisitors() {
    string today = getCurrentDate();
    int purged = 0;
    int i = 0;
    while (i < userCount) {
        Visitor* vis = dynamic_cast<Visitor*>(users[i]);
        if (vis == nullptr) {
            i++;
            continue;
        }

        bool tokenValid = vis->isTokenValid(today);
        bool hasActivePass = false;
        string visPlates[50];
        int visPlateCount = 0;

        for (int p = 0; p < passCount; p++) {
            VisitorPass* vp = dynamic_cast<VisitorPass*>(passes[p]);
            if (vp != nullptr && vp->getVisitorId() == vis->getUserId()) {
                if (vp->getStatus() == "active" && today <= vp->getValidUntil()) {
                    hasActivePass = true;
                }
                if (visPlateCount < 50) {
                    visPlates[visPlateCount] = vp->getTemporaryPlate();
                    visPlateCount++;
                }
            }
        }

        bool hasOpenCitation = false;
        for (int c = 0; c < citationCount; c++) {
            const Citation& cit = citations[c];
            bool matchesPlate = false;
            for (int k = 0; k < visPlateCount; k++) {
                if (visPlates[k] == cit.getCitedPlate()) {
                    matchesPlate = true;
                    break;
                }
            }
            if (matchesPlate &&
                (cit.getStatus() == "issued (unpaid)" ||
                 cit.getStatus() == "under appeal" ||
                 (cit.getStatus() == "reduced" && !cit.getWasPaid()))) {
                hasOpenCitation = true;
                break;
            }
        }

        if (!tokenValid && !hasActivePass && !hasOpenCitation) {
            delete users[i];
            for (int j = i; j < userCount - 1; j++) {
                users[j] = users[j + 1];
            }
            userCount--;
            purged++;
        } else {
            i++;
        }
    }

    if (purged > 0) {
        saveAll();
    }
    return purged;
}

bool DataStore::exportOccupancyReportCsv(const string& filename) const {
    filesystem::create_directories(dataDir);
    ofstream out(dataDir + "/" + filename);
    if (!out.is_open()) return false;

    out << "zoneId,zoneName,capacity,occupied,free,utilizationPct,status,entries,exits\n";
    for (int i = 0; i < zoneCount; i++) {
        const ParkingZone& z = zones[i];
        int entries = 0;
        int exits = 0;
        for (int j = 0; j < gateLogCount; j++) {
            const GateLog& l = gateLogs[j];
            if (l.getZoneId() == z.getZoneId() &&
                (l.getDecision() == "Approved" || l.getDecision() == "Manual Override Approved")) {
                if (l.getDirection() == "Entry") entries++;
                else if (l.getDirection() == "Exit") exits++;
            }
        }
        double util = z.getTotalCapacity() > 0
            ? (100.0 * z.getCurrentOccupancy() / z.getTotalCapacity())
            : 0.0;
        string status = isZoneEstimated(z.getZoneId()) ? "Estimated" : "Live";
        out << sanitize(z.getZoneId()) << ","
            << sanitize(z.getZoneName()) << ","
            << z.getTotalCapacity() << ","
            << z.getCurrentOccupancy() << ","
            << z.getAvailableSpaces() << ","
            << fixed << setprecision(1) << util << ","
            << status << ","
            << entries << ","
            << exits << "\n";
    }
    return true;
}

bool DataStore::exportFinancialReportCsv(const string& filename) const {
    filesystem::create_directories(dataDir);
    ofstream out(dataDir + "/" + filename);
    if (!out.is_open()) return false;

    double totalRev = 0.0;
    double totalRef = 0.0;
    out << "transactionId,paidAt,userId,paymentType,referenceId,amountEGP,refundedEGP,status\n";
    for (int i = 0; i < transactionCount; i++) {
        const PaymentTransaction& t = transactions[i];
        out << sanitize(t.getTransactionId()) << ","
            << sanitize(t.getPaidAt()) << ","
            << sanitize(t.getUserId()) << ","
            << sanitize(t.getPaymentType()) << ","
            << sanitize(t.getReferenceId()) << ","
            << fixed << setprecision(2) << t.getAmount() << ","
            << fixed << setprecision(2) << t.getRefundedAmount() << ","
            << sanitize(t.getStatus()) << "\n";
        if (t.getStatus() == "Paid" || t.getStatus() == "Refunded" || t.getStatus() == "Partially Refunded") {
            totalRev += t.getAmount();
        }
        if (t.getRefundedAmount() > 0.0) {
            totalRef += t.getRefundedAmount();
        }
    }
    out << "SUMMARY,,,Gross=" << fixed << setprecision(2) << totalRev
        << ",Refunds=" << totalRef
        << ",Net=" << (totalRev - totalRef) << ",,\n";
    return true;
}

Vehicle* DataStore::findVehicleByPlate(const string& normalizedPlate) {
    string clean = normalizePlate(normalizedPlate);
    for (int i = 0; i < vehicleCount; i++) {
        if (normalizePlate(vehicles[i].getPlateNumber()) == clean) return &vehicles[i];
    }
    return nullptr;
}

AccessPass* DataStore::findPassById(const string& passId) {
    for (int i = 0; i < passCount; i++) {
        if (passes[i]->getPassId() == passId) return passes[i];
    }
    return nullptr;
}

// LSP: works polymorphically for both ParkingPermit* and VisitorPass* via AccessPass*
AccessPass* DataStore::findActivePassByPlate(const string& normalizedPlate, const string& currentDate) {
    string clean = normalizePlate(normalizedPlate);
    for (int i = 0; i < passCount; i++) {
        if (normalizePlate(passes[i]->getAuthorizedPlate()) == clean && passes[i]->isValidAt(currentDate)) {
            return passes[i];
        }
    }
    return nullptr;
}

AccessPass* DataStore::findActivePassByQR(const string& qrCode, const string& currentDate) {
    for (int i = 0; i < passCount; i++) {
        if (passes[i]->getQrCode() == qrCode && passes[i]->isValidAt(currentDate)) {
            return passes[i];
        }
    }
    return nullptr;
}

ParkingZone* DataStore::findZoneById(const string& zoneId) {
    for (int i = 0; i < zoneCount; i++) {
        if (zones[i].getZoneId() == zoneId) return &zones[i];
    }
    return nullptr;
}

Gate* DataStore::findGateById(const string& gateId) {
    for (int i = 0; i < gateCount; i++) {
        if (gates[i].getGateId() == gateId) return &gates[i];
    }
    return nullptr;
}

GateLog* DataStore::findGateLogById(const string& logId) {
    for (int i = 0; i < gateLogCount; i++) {
        if (gateLogs[i].getLogId() == logId) return &gateLogs[i];
    }
    return nullptr;
}

Citation* DataStore::findCitationById(const string& citationId) {
    for (int i = 0; i < citationCount; i++) {
        if (citations[i].getCitationId() == citationId) return &citations[i];
    }
    return nullptr;
}

Appeal* DataStore::findAppealById(const string& appealId) {
    for (int i = 0; i < appealCount; i++) {
        if (appeals[i].getAppealId() == appealId) return &appeals[i];
    }
    return nullptr;
}

Appeal* DataStore::findAppealByCitationId(const string& citationId) {
    for (int i = 0; i < appealCount; i++) {
        if (appeals[i].getCitationId() == citationId) return &appeals[i];
    }
    return nullptr;
}

PaymentTransaction* DataStore::findTransactionById(const string& txId) {
    for (int i = 0; i < transactionCount; i++) {
        if (transactions[i].getTransactionId() == txId) return &transactions[i];
    }
    return nullptr;
}

PaymentTransaction* DataStore::findPaidTransactionByRef(const string& refId) {
    for (int i = 0; i < transactionCount; i++) {
        if (transactions[i].getReferenceId() == refId &&
            (transactions[i].getStatus() == "Paid" || transactions[i].getStatus() == "Partially Refunded")) {
            return &transactions[i];
        }
    }
    return nullptr;
}
