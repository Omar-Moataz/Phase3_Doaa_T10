#ifndef GATE_ENFORCEMENT_CONTROLLER_H
#define GATE_ENFORCEMENT_CONTROLLER_H

#include "../interfaces/IStorage.h"
#include "../interfaces/IPaymentMethod.h"
#include "../storage/DataStore.h"
#include "../view/ConsoleView.h"
#include <string>

class GateEnforcementController {
private:
    DataStore& store;
    IStorage* storage;
    IPaymentMethod* paymentMethod;
    ConsoleView& view;

    int getUserPlates(const User& user, std::string plates[], int maxPlates);
    bool containsPlate(const std::string plates[], int count, const std::string& target) const;

public:
    GateEnforcementController(DataStore& data,
                              IStorage* storageProvider,
                              IPaymentMethod* payment,
                              ConsoleView& consoleView);

    // Polymorphic payment checkout via IPaymentMethod* (OCP + DIP, zero if/else on method type)
    bool processPayment(const std::string& userId,
                        const std::string& refId,
                        const std::string& paymentType,
                        double amount);

    // Live occupancy & gate workflows (FR04, FR05, FR06)
    void viewLiveAvailability();
    void simulateGateAccess();
    void reviewFlaggedGateLogs(EnforcementOfficer& officer);

    // Citations & Appeals workflows (FR07, FR08, FR09)
    void checkPlateAndIssueCitation(EnforcementOfficer& officer);
    void viewAndManageCitations(User& user);
    void reviewPendingAppeals(SecuritySupervisor& supervisor);

    // FinanceStaff (S6) operations (FR10 / UC17 / UC20)
    void viewTransactionLogs();
    void processRefund();
    void generateFinancialReport();
    void exportFinancialReportCsv();

    // NFR & Compliance tools (NFR1 / NFR2 / NFR4 / NFR6)
    void runNfrComplianceMenu();
};

#endif
