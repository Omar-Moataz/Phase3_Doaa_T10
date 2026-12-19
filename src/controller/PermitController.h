#ifndef PERMIT_CONTROLLER_H
#define PERMIT_CONTROLLER_H

#include "../interfaces/IStorage.h"
#include "../interfaces/IPaymentMethod.h"
#include "../storage/DataStore.h"
#include "../view/ConsoleView.h"
#include "GateEnforcementController.h"

class PermitController {
private:
    DataStore& store;
    IStorage* storage;
    IPaymentMethod* paymentMethod;
    ConsoleView& view;
    GateEnforcementController& gateController;

    // Login & RBAC Menus (FR01)
    void handleSsoLogin();
    void handleVisitorLogin();
    void createNewAccount();
    void showDemoCredentials();

    void runMemberMenu(UniversityMember& member);
    void runVisitorMenu(Visitor& visitor);
    void runOfficerMenu(EnforcementOfficer& officer);
    void runSupervisorMenu(SecuritySupervisor& supervisor);
    void runAdminMenu(ParkingAdministrator& admin);
    void runFinanceMenu(FinanceAccount& financeUser);

    // Vehicles, Permits & Visitor Passes (FR02, FR03)
    void viewMemberVehiclesAndPermits(UniversityMember& member);
    void registerVehicle(UniversityMember& member);
    void resubmitRejectedVehicle(UniversityMember& member);
    void updateApprovedVehicleStaff(UniversityMember& member);
    void applyForPermit(UniversityMember& member);
    void retryPendingPermitPayment(UniversityMember& member);
    void renewExpiredPermit(UniversityMember& member);

    void sponsorVisitorPass(UniversityMember& staff);
    void requestVisitorPassSelfReg(Visitor& visitor);
    void viewVisitorPasses(Visitor& visitor);

    // Admin Vehicle Approval, Policies & Reports (UC03, FR11)
    void reviewVehicleRegistrations(ParkingAdministrator& admin);
    void configureParkingPolicies(ParkingAdministrator& admin);
    void generateOccupancyReport();
    void exportOccupancyReportCsv();
    void simulateSisHrStatusChange();

public:
    PermitController(DataStore& data,
                     IStorage* storageProvider,
                     IPaymentMethod* payment,
                     ConsoleView& consoleView,
                     GateEnforcementController& gateCtrl);

    void run();
};

#endif
