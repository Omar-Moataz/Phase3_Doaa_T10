#ifndef DATA_STORE_H
#define DATA_STORE_H

#include "../interfaces/IStorage.h"
#include "../model/User.h"
#include "../model/UniversityMember.h"
#include "../model/Visitor.h"
#include "../model/EnforcementOfficer.h"
#include "../model/SecuritySupervisor.h"
#include "../model/ParkingAdministrator.h"
#include "../model/Vehicle.h"
#include "../model/AccessPass.h"
#include "../model/ParkingPermit.h"
#include "../model/VisitorPass.h"
#include "../model/ParkingZone.h"
#include "../model/Gate.h"
#include "../model/GateLog.h"
#include "../model/Citation.h"
#include "../model/Appeal.h"
#include "../model/PaymentTransaction.h"

#include <string>

struct FinanceAccount {
    std::string accountId;
    std::string ssoId;
    std::string fullName;
    std::string email;
    bool isActive;
};

struct Policies {
    double semesterPermitFee;
    double annualPermitFee;
    double facultyPermitFee;
    double visitorDailyFee;
    double defaultFineRate;
    double anprConfidenceThreshold;
};

class DataStore : public IStorage {
public:
    static const int MAX_USERS = 100;
    static const int MAX_FINANCE = 20;
    static const int MAX_VEHICLES = 200;
    static const int MAX_PASSES = 200;
    static const int MAX_ZONES = 20;
    static const int MAX_GATES = 30;
    static const int MAX_LOGS = 500;
    static const int MAX_CITATIONS = 200;
    static const int MAX_APPEALS = 200;
    static const int MAX_TRANSACTIONS = 500;

private:
    std::string dataDir;

    User* users[MAX_USERS];
    int userCount;

    FinanceAccount financeAccounts[MAX_FINANCE];
    int financeAccountCount;

    Vehicle vehicles[MAX_VEHICLES];
    int vehicleCount;

    AccessPass* passes[MAX_PASSES];
    int passCount;

    ParkingZone zones[MAX_ZONES];
    bool zoneCounterOnline[MAX_ZONES];
    int zoneCount;

    Gate gates[MAX_GATES];
    int gateCount;

    GateLog gateLogs[MAX_LOGS];
    int gateLogCount;

    Citation citations[MAX_CITATIONS];
    int citationCount;

    Appeal appeals[MAX_APPEALS];
    int appealCount;

    PaymentTransaction transactions[MAX_TRANSACTIONS];
    int transactionCount;

    Policies policies;

    int splitCsvLine(const std::string& line, std::string fields[], int maxFields) const;
    std::string sanitize(const std::string& text) const;

    void loadPolicies();
    void savePolicies() const;
    void loadUsers();
    void saveUsers() const;
    void loadFinanceAccounts();
    void saveFinanceAccounts() const;
    void loadVehicles();
    void saveVehicles() const;
    void loadPasses();
    void savePasses() const;
    void loadZones();
    void saveZones() const;
    void loadGates();
    void saveGates() const;
    void loadGateLogs();
    void saveGateLogs() const;
    void loadCitations();
    void saveCitations() const;
    void loadAppeals();
    void saveAppeals() const;
    void loadTransactions();
    void saveTransactions() const;

    void seedDefaultData();

public:
    explicit DataStore(const std::string& dir = "data");
    ~DataStore() override;

    void clearAll();
    void loadAll() override;
    void saveAll() const override;

    // Utility helpers
    std::string normalizePlate(const std::string& raw) const;
    std::string getCurrentDate() const;
    std::string getCurrentDateTime() const;
    std::string addDaysToDate(const std::string& date, int days) const;
    std::string generateId(const std::string& prefix, int nextNumber) const;

    void refreshPermitExpirations();
    void deactivateMemberPermits(const std::string& memberId);
    int purgeClosedVisitors();

    bool isZoneCounterOnline(const std::string& zoneId) const;
    bool setZoneCounterOnline(const std::string& zoneId, bool online);
    bool isZoneEstimated(const std::string& zoneId) const;
    int countUsersByRole(const std::string& roleName) const;

    bool exportOccupancyReportCsv(const std::string& filename) const;
    bool exportFinancialReportCsv(const std::string& filename) const;

    // Array add / access methods
    bool addUser(User* user);
    int getUserCount() const;
    User* getUserAt(int index) const;

    bool addFinanceAccount(const FinanceAccount& account);
    int getFinanceAccountCount() const;
    const FinanceAccount& getFinanceAccountAt(int index) const;

    bool addVehicle(const Vehicle& vehicle);
    int getVehicleCount() const;
    Vehicle& getVehicleAt(int index);
    const Vehicle& getVehicleAt(int index) const;

    bool addPass(AccessPass* pass);
    int getPassCount() const;
    AccessPass* getPassAt(int index) const;

    bool addZone(const ParkingZone& zone);
    int getZoneCount() const;
    ParkingZone& getZoneAt(int index);
    const ParkingZone& getZoneAt(int index) const;

    bool addGate(const Gate& gate);
    int getGateCount() const;
    Gate& getGateAt(int index);
    const Gate& getGateAt(int index) const;

    bool addGateLog(const GateLog& log);
    int getGateLogCount() const;
    GateLog& getGateLogAt(int index);
    const GateLog& getGateLogAt(int index) const;

    bool addCitation(const Citation& citation);
    int getCitationCount() const;
    Citation& getCitationAt(int index);
    const Citation& getCitationAt(int index) const;

    bool addAppeal(const Appeal& appeal);
    int getAppealCount() const;
    Appeal& getAppealAt(int index);
    const Appeal& getAppealAt(int index) const;

    bool addTransaction(const PaymentTransaction& tx);
    int getTransactionCount() const;
    PaymentTransaction& getTransactionAt(int index);
    const PaymentTransaction& getTransactionAt(int index) const;

    Policies& getPolicies();
    const Policies& getPolicies() const;
    double getPermitFeeForTier(const std::string& tier) const;
    void syncGateThresholds();

    // Lookup helpers
    User* findUserById(const std::string& userId);
    UniversityMember* findMemberBySsoId(const std::string& ssoId);
    Visitor* findVisitorByToken(const std::string& token);
    FinanceAccount* findFinanceBySsoId(const std::string& ssoId);
    User* findOperationalUserByLogin(const std::string& loginId);

    Vehicle* findVehicleById(const std::string& vehicleId);
    Vehicle* findVehicleByPlate(const std::string& normalizedPlate);
    AccessPass* findPassById(const std::string& passId);
    AccessPass* findActivePassByPlate(const std::string& normalizedPlate, const std::string& currentDate);
    AccessPass* findActivePassByQR(const std::string& qrCode, const std::string& currentDate);
    ParkingZone* findZoneById(const std::string& zoneId);
    Gate* findGateById(const std::string& gateId);
    GateLog* findGateLogById(const std::string& logId);
    Citation* findCitationById(const std::string& citationId);
    Appeal* findAppealById(const std::string& appealId);
    Appeal* findAppealByCitationId(const std::string& citationId);
    PaymentTransaction* findTransactionById(const std::string& txId);
    PaymentTransaction* findPaidTransactionByRef(const std::string& refId);
};

#endif
