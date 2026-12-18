#include "GateEnforcementController.h"

using namespace std;

GateEnforcementController::GateEnforcementController(DataStore& data,
                                                     IStorage* storageProvider,
                                                     IPaymentMethod* payment,
                                                     ConsoleView& consoleView)
    : store(data), view(consoleView) {
    storage = storageProvider;
    paymentMethod = payment;
}

int GateEnforcementController::getUserPlates(const User& user, string plates[], int maxPlates) {
    int count = 0;
    for (int i = 0; i < store.getVehicleCount() && count < maxPlates; i++) {
        const Vehicle& v = store.getVehicleAt(i);
        if (v.getOwnerId() == user.getUserId()) {
            plates[count] = v.getPlateNumber();
            count++;
        }
    }
    for (int i = 0; i < store.getPassCount() && count < maxPlates; i++) {
        VisitorPass* vp = dynamic_cast<VisitorPass*>(store.getPassAt(i));
        if (vp != nullptr && vp->getVisitorId() == user.getUserId()) {
            plates[count] = vp->getTemporaryPlate();
            count++;
        }
    }
    return count;
}

bool GateEnforcementController::containsPlate(const string plates[], int count, const string& target) const {
    for (int i = 0; i < count; i++) {
        if (plates[i] == target) return true;
    }
    return false;
}

bool GateEnforcementController::processPayment(const string& userId,
                                               const string& refId,
                                               const string& paymentType,
                                               double amount) {
    if (paymentMethod == nullptr) {
        view.showError("No payment method configured.");
        return false;
    }

    view.showMessage("Payment Method: " + paymentMethod->getMethodName() +
                     " | Amount Due: " + view.formatMoney(amount));

    bool confirm = view.promptYesNo("Confirm payment?");
    string txId = store.generateId("TX", store.getTransactionCount() + 1);
    string today = store.getCurrentDate();

    if (!confirm || !paymentMethod->pay(amount)) {
        store.addTransaction(PaymentTransaction(txId, amount, paymentType, "Failed", today, refId, userId, 0.0));
        storage->saveAll();
        view.showError("Payment declined or cancelled.");
        return false;
    }

    PaymentTransaction tx(txId, amount, paymentType, "Pending", today, refId, userId, 0.0);
    if (tx.processPayment()) {
        store.addTransaction(tx);
        storage->saveAll();
        view.showMessage("Payment confirmed! Transaction ID: " + txId);
        return true;
    }
    return false;
}

void GateEnforcementController::viewLiveAvailability() {
    view.showHeader("Live Campus Parking Availability (FR04 / UC10)");
    for (int i = 0; i < store.getZoneCount(); i++) {
        const ParkingZone& z = store.getZoneAt(i);
        int freeSpaces = z.getAvailableSpaces();
        string tag = z.getIsFacultyOnly() ? " (Faculty-Only)" : " (General)";
        string fullTag = (freeSpaces == 0) ? " [FULL]" : "";
        view.showMessage(z.getZoneId() + " - " + z.getZoneName() + tag +
                         " | Capacity: " + to_string(z.getTotalCapacity()) +
                         " | Occupied: " + to_string(z.getCurrentOccupancy()) +
                         " | Available: " + to_string(freeSpaces) + fullTag);
    }
}

void GateEnforcementController::simulateGateAccess() {
    store.refreshPermitExpirations();
    view.showHeader("Automated Gate Access Simulation (FR05 / FR06 / UC08)");
    for (int i = 0; i < store.getGateCount(); i++) {
        const Gate& g = store.getGateAt(i);
        view.showMessage(g.getGateId() + " | " + g.getLocationName() +
                         " (" + g.getDirection() + ", Zone " + g.getZoneId() + ")" +
                         " | Online: " + string(g.getIsOnline() ? "Yes" : "No") +
                         " | Threshold: " + to_string(static_cast<int>(g.getConfidenceThreshold())) + "%");
    }

    Gate* gate = store.findGateById(view.promptString("Select Gate ID"));
    if (gate == nullptr) {
        view.showError("Gate not found.");
        return;
    }
    ParkingZone* zone = store.findZoneById(gate->getZoneId());
    if (zone == nullptr) return;

    string now = store.getCurrentDateTime();
    string today = store.getCurrentDate();
    string logId = store.generateId("LOG", store.getGateLogCount() + 1);

    // Offline gate reverts to manual guard operation (Phase 1 NFR2 / C5)
    if (!gate->getIsOnline()) {
        string plate = store.normalizePlate(view.promptString("Vehicle plate (Gate Offline - Manual Guard Fallback)"));
        GateLog log(logId, now, plate, 0.0, "Pending Guard Review", true,
                    gate->getGateId(), zone->getZoneId(), "", gate->getDirection());
        log.flagForGuardReview();
        store.addGateLog(log);
        storage->saveAll();
        view.showMessage("Gate offline (NFR2/C5). Routed to Gate Guard. Log ID: " + logId);
        return;
    }

    // Exit flow
    if (gate->getDirection() == "Exit") {
        string plate = store.normalizePlate(view.promptString("Vehicle plate at Exit Gate"));
        gate->openBarrier();
        view.showMessage("[BARRIER GATE " + gate->getGateId() + "] Barrier OPENED (Exit).");
        zone->recordExit();
        store.addGateLog(GateLog(logId, now, plate, 100.0, "Approved", false,
                                 gate->getGateId(), zone->getZoneId(), "", "Exit"));
        storage->saveAll();
        view.showMessage("Exit logged. Zone " + zone->getZoneId() +
                         " free spaces: " + to_string(zone->getAvailableSpaces()));
        return;
    }

    // Entry flow (ANPR or QR) — LSP via AccessPass*
    view.showMessage("1. ANPR Plate Scan   2. Digital QR Scan");
    int mode = view.promptInt("Method (1-2)");
    AccessPass* pass = nullptr;
    string plate;
    double confidence = 100.0;

    if (mode == 1) {
        plate = store.normalizePlate(view.promptString("ANPR Captured Plate"));
        confidence = view.promptDouble("ANPR Confidence Score (0-100)");
        if (!gate->verifyPlate(plate, confidence)) {
            GateLog log(logId, now, plate, confidence, "Pending Guard Review", true,
                        gate->getGateId(), zone->getZoneId(), "", "Entry");
            log.flagForGuardReview();
            store.addGateLog(log);
            storage->saveAll();
            view.showError("Low ANPR confidence. Barrier CLOSED; routed to Gate Guard (Log ID: " + logId + ").");
            return;
        }
        pass = store.findActivePassByPlate(plate, today);
    } else {
        string qr = view.promptString("Scan Permit/Visitor QR Code");
        if (gate->verifyQR(qr)) pass = store.findActivePassByQR(qr, today);
        plate = (pass != nullptr) ? pass->getAuthorizedPlate() : "UNKNOWN";
    }

    if (pass == nullptr) {
        store.addGateLog(GateLog(logId, now, plate, confidence, "Denied", false,
                                 gate->getGateId(), zone->getZoneId(), "", "Entry"));
        storage->saveAll();
        view.showError("Access DENIED: No valid active pass. Barrier CLOSED.");
        return;
    }
    if (zone->getIsFacultyOnly() && !pass->allowsFacultyZone()) {
        store.addGateLog(GateLog(logId, now, plate, confidence, "Denied", false,
                                 gate->getGateId(), zone->getZoneId(), pass->getPassId(), "Entry"));
        storage->saveAll();
        view.showError("Access DENIED: Pass not authorized for Faculty-Only zone.");
        return;
    }
    if (zone->getAvailableSpaces() == 0) {
        store.addGateLog(GateLog(logId, now, plate, confidence, "Denied", false,
                                 gate->getGateId(), zone->getZoneId(), pass->getPassId(), "Entry"));
        storage->saveAll();
        view.showError("Access DENIED: Zone " + zone->getZoneId() + " is FULL.");
        return;
    }

    gate->openBarrier();
    view.showMessage("[BARRIER GATE " + gate->getGateId() + "] Barrier OPENED (Entry).");
    zone->recordEntry();
    store.addGateLog(GateLog(logId, now, plate, confidence, "Approved", false,
                             gate->getGateId(), zone->getZoneId(), pass->getPassId(), "Entry"));
    storage->saveAll();
    view.showMessage("Entry APPROVED (Pass " + pass->getPassId() + "). Free spaces in " +
                     zone->getZoneId() + ": " + to_string(zone->getAvailableSpaces()));
}

void GateEnforcementController::reviewFlaggedGateLogs(EnforcementOfficer& officer) {
    view.showHeader("Manual Gate Guard Verification (FR06 / UC09)");
    bool found = false;
    for (int i = 0; i < store.getGateLogCount(); i++) {
        const GateLog& l = store.getGateLogAt(i);
        if (l.isFlagged()) {
            view.showMessage(l.getLogId() + " | Gate: " + l.getGateId() + " (" + l.getDirection() +
                             ") | Plate: " + l.getCapturedPlate() +
                             " | Confidence: " + to_string(static_cast<int>(l.getConfidenceScore())) + "%");
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No flagged gate events pending review.");
        return;
    }

    GateLog* log = store.findGateLogById(view.promptString("Enter GateLog ID"));
    if (log == nullptr || !log->isFlagged()) {
        view.showError("Invalid GateLog ID.");
        return;
    }

    bool approve = view.promptYesNo("Officer " + officer.getFullName() + " - Approve and open barrier?");
    Gate* gate = store.findGateById(log->getGateId());
    ParkingZone* zone = store.findZoneById(log->getZoneId());

    if (approve) {
        if (gate != nullptr) {
            gate->openBarrier();
            view.showMessage("[BARRIER GATE " + gate->getGateId() + "] Barrier OPENED (Manual Override).");
        }
        if (zone != nullptr) {
            if (log->getDirection() == "Exit") zone->recordExit();
            else zone->recordEntry();
        }
        log->setDecision("Manual Override Approved");
    } else {
        log->setDecision("Manual Override Denied");
    }
    log->clearFlag();
    storage->saveAll();
    view.showMessage("Decision recorded: " + log->getDecision());
}

void GateEnforcementController::checkPlateAndIssueCitation(EnforcementOfficer& officer) {
    store.refreshPermitExpirations();
    view.showHeader("Plate Check & Digital Citation Issuance (FR07 / UC11)");
    string plate = store.normalizePlate(view.promptString("Parked vehicle plate"));
    string zoneId = view.promptString("Zone ID (blank for " + officer.getAssignedZone() + ")");
    if (zoneId.empty()) zoneId = officer.getAssignedZone();

    ParkingZone* zone = store.findZoneById(zoneId);
    if (zone == nullptr) {
        view.showError("Zone not found.");
        return;
    }

    string today = store.getCurrentDate();
    AccessPass* pass = store.findActivePassByPlate(plate, today);
    if (pass != nullptr && (!zone->getIsFacultyOnly() || pass->allowsFacultyZone())) {
        view.showMessage("Status: AUTHORIZED (Active Pass " + pass->getPassId() + ").");
        if (!view.promptYesNo("Issue citation anyway (physical rule violation)?")) return;
    } else {
        view.showMessage("Status: VIOLATION (No valid permit/pass for zone " + zoneId + ").");
    }

    string violation = view.promptString("Violation type");
    string evidence = view.promptString("Photographic evidence note/path (required)");
    if (evidence.empty() || !officer.issueCitation(plate, violation)) {
        view.showError("Violation type and photographic evidence are required.");
        return;
    }

    double fine = store.getPolicies().defaultFineRate;
    string citId = store.generateId("CIT", store.getCitationCount() + 1);
    store.addCitation(Citation(citId, today, plate, violation, fine, "issued (unpaid)",
                               officer.getUserId(), zoneId, evidence, false, fine));
    storage->saveAll();

    view.showMessage("Citation " + citId + " issued (" + view.formatMoney(fine) + ").");
    if (Vehicle* v = store.findVehicleByPlate(plate)) {
        if (User* owner = store.findUserById(v->getOwnerId())) {
            view.showNotification(owner->getEmail(), "Citation " + citId + " issued for " + plate +
                                                     " (" + violation + "): " + view.formatMoney(fine));
        }
    }
}

void GateEnforcementController::viewAndManageCitations(User& user) {
    view.showHeader("My Citations & Appeals (FR08 / UC12-UC14)");
    string plates[50];
    int plateCount = getUserPlates(user, plates, 50);

    int matchedCount = 0;
    double unpaidTotal = 0.0;
    for (int i = 0; i < store.getCitationCount(); i++) {
        const Citation& c = store.getCitationAt(i);
        if (containsPlate(plates, plateCount, c.getCitedPlate())) {
            matchedCount++;
            if (c.getStatus() == "issued (unpaid)" || (c.getStatus() == "reduced" && !c.getWasPaid())) {
                unpaidTotal += c.getFineAmount();
            }
            view.showMessage(c.getCitationId() + " | " + c.getIssuedAt() +
                             " | Plate: " + c.getCitedPlate() +
                             " | " + c.getViolationType() +
                             " | Fine: " + view.formatMoney(c.getFineAmount()) +
                             " | Status: " + c.getStatus() +
                             " | Evidence: " + c.getEvidenceNote());
        }
    }

    if (matchedCount == 0) {
        view.showMessage("No recorded citations.");
        return;
    }

    view.showMessage("Total Unpaid Balance: " + view.formatMoney(unpaidTotal));
    view.showDivider();
    view.showMessage("1. Pay Fine   2. Submit Appeal   0. Back");
    int action = view.promptInt("Choose action");

    if (action == 1) {
        Citation* c = store.findCitationById(view.promptString("Citation ID to pay"));
        if (c == nullptr || !containsPlate(plates, plateCount, c->getCitedPlate())) {
            view.showError("Citation not found.");
            return;
        }
        if (c->getStatus() != "issued (unpaid)" && !(c->getStatus() == "reduced" && !c->getWasPaid())) {
            view.showError("Citation is not payable in status: " + c->getStatus());
            return;
        }
        if (processPayment(user.getUserId(), c->getCitationId(), "Fine", c->getFineAmount())) {
            c->markAsPaid();
            storage->saveAll();
            view.showMessage("Citation " + c->getCitationId() + " marked as paid.");
        }
    } else if (action == 2) {
        string citId = view.promptString("Citation ID to appeal");
        Citation* c = store.findCitationById(citId);
        if (c == nullptr || !containsPlate(plates, plateCount, c->getCitedPlate())) {
            view.showError("Citation not found.");
            return;
        }
        if (store.findAppealByCitationId(citId) != nullptr) {
            view.showError("Duplicate appeal blocked for citation " + citId + ".");
            return;
        }
        string today = store.getCurrentDate();
        if (!c->canAppeal(today)) {
            view.showError("Citation cannot be appealed in status: " + c->getStatus());
            return;
        }

        string reason = view.promptString("Appeal reason & supporting details");
        if (reason.empty()) {
            view.showError("Reason cannot be empty.");
            return;
        }

        string aplId = store.generateId("APL", store.getAppealCount() + 1);
        store.addAppeal(Appeal(aplId, today, reason, "Pending", "", citId, ""));
        c->setStatus("under appeal");
        storage->saveAll();
        view.showMessage("Appeal " + aplId + " submitted (Status: Pending Review).");
    }
}

void GateEnforcementController::reviewPendingAppeals(SecuritySupervisor& supervisor) {
    view.showHeader("Appeals Review Dashboard (FR09 / UC15)");
    bool found = false;
    for (int i = 0; i < store.getAppealCount(); i++) {
        const Appeal& a = store.getAppealAt(i);
        if (a.isPending()) {
            Citation* c = store.findCitationById(a.getCitationId());
            string info = a.getAppealId() + " | Citation: " + a.getCitationId();
            if (c != nullptr) {
                info += " | Plate: " + c->getCitedPlate() +
                        " | Fine: " + view.formatMoney(c->getFineAmount()) +
                        " | Paid: " + string(c->getWasPaid() ? "Yes" : "No");
            }
            info += " | Reason: " + a.getReason();
            view.showMessage(info);
            found = true;
        }
    }
    if (!found) {
        view.showMessage("No pending appeals.");
        return;
    }

    Appeal* appeal = store.findAppealById(view.promptString("Appeal ID to review"));
    if (appeal == nullptr || !appeal->isPending()) {
        view.showError("Invalid or already resolved appeal.");
        return;
    }
    Citation* c = store.findCitationById(appeal->getCitationId());
    if (c == nullptr) return;

    view.showMessage("1. Uphold   2. Reduce   3. Waive");
    int choice = view.promptInt("Decision (1-3)");

    string decision;
    double newFine = c->getFineAmount();
    if (choice == 1) {
        decision = "Uphold";
    } else if (choice == 2) {
        decision = "Reduce";
        newFine = view.promptDouble("Reduced fine amount (EGP)");
        if (newFine < 0.0 || newFine >= c->getFineAmount()) {
            view.showError("Reduced fine must be >= 0 and less than current fine.");
            return;
        }
    } else if (choice == 3) {
        decision = "Waive";
        newFine = 0.0;
    } else {
        view.showError("Invalid choice.");
        return;
    }

    string justification = view.promptString("Mandatory justification");
    if (justification.empty()) {
        view.showError("Justification is mandatory (UC15).");
        return;
    }

    supervisor.reviewAppeal(appeal->getAppealId(), decision, newFine);
    appeal->recordDecision(decision, justification);
    appeal->setReviewerId(supervisor.getUserId());

    if (decision == "Uphold") c->setStatus(c->getWasPaid() ? "paid" : "issued (unpaid)");
    else if (decision == "Reduce") { c->adjustFine(newFine); c->setStatus("reduced"); }
    else { c->adjustFine(0.0); c->setStatus("waived"); }

    storage->saveAll();
    view.showMessage("Appeal resolved (" + decision + "). Citation status: " + c->getStatus());
    if (c->getWasPaid() && (decision == "Reduce" || decision == "Waive")) {
        view.showMessage("Refund flagged for FinanceStaff (UC17).");
    }

    string recipient = c->getCitedPlate();
    if (Vehicle* v = store.findVehicleByPlate(c->getCitedPlate())) {
        if (User* owner = store.findUserById(v->getOwnerId())) recipient = owner->getEmail();
    }
    view.showNotification(recipient, "Appeal " + appeal->getAppealId() + " decision: " + decision +
                                     ". New fine: " + view.formatMoney(c->getFineAmount()));
}

void GateEnforcementController::viewTransactionLogs() {
    view.showHeader("Payment & Refund Transaction Logs (FR10)");
    if (store.getTransactionCount() == 0) {
        view.showMessage("No transactions recorded.");
        return;
    }
    for (int i = 0; i < store.getTransactionCount(); i++) {
        const PaymentTransaction& t = store.getTransactionAt(i);
        view.showMessage(t.getTransactionId() + " | " + t.getPaidAt() +
                         " | User: " + t.getUserId() + " | " + t.getPaymentType() +
                         " | Ref: " + t.getReferenceId() +
                         " | Paid: " + view.formatMoney(t.getAmount()) +
                         " | Refunded: " + view.formatMoney(t.getRefundedAmount()) +
                         " | Status: " + t.getStatus());
    }
}

void GateEnforcementController::processRefund() {
    view.showHeader("Process Refund via Payment Gateway (FR10 / UC17)");

    view.showMessage("-- Appealed Paid Citations Awaiting Refund --");
    bool anyFlagged = false;
    for (int i = 0; i < store.getCitationCount(); i++) {
        const Citation& c = store.getCitationAt(i);
        if (c.getWasPaid() && (c.getStatus() == "reduced" || c.getStatus() == "waived")) {
            PaymentTransaction* tx = store.findPaidTransactionByRef(c.getCitationId());
            double due = c.getOriginalFineAmount() - c.getFineAmount();
            view.showMessage("Citation " + c.getCitationId() + " (" + c.getStatus() +
                             ") | Suggested Refund: " + view.formatMoney(due) +
                             " | Tx: " + (tx != nullptr ? tx->getTransactionId() : "N/A"));
            anyFlagged = true;
        }
    }
    if (!anyFlagged) view.showMessage("None pending.");

    view.showDivider();
    view.showMessage("-- Eligible Paid Transactions --");
    bool anyTx = false;
    for (int i = 0; i < store.getTransactionCount(); i++) {
        const PaymentTransaction& t = store.getTransactionAt(i);
        if (t.getStatus() == "Paid" || t.getStatus() == "Partially Refunded") {
            view.showMessage(t.getTransactionId() + " | " + t.getPaymentType() + " | Ref: " + t.getReferenceId() +
                             " | Paid: " + view.formatMoney(t.getAmount()) +
                             " | Refunded: " + view.formatMoney(t.getRefundedAmount()));
            anyTx = true;
        }
    }
    if (!anyTx) {
        view.showMessage("No eligible transactions.");
        return;
    }

    PaymentTransaction* tx = store.findTransactionById(view.promptString("Transaction ID to refund"));
    if (tx == nullptr) {
        view.showError("Transaction not found.");
        return;
    }

    double refundAmount = view.promptDouble("Refund amount (EGP)");
    if (!tx->refund(refundAmount)) {
        view.showError("Invalid refund amount or status.");
        return;
    }

    Citation* c = store.findCitationById(tx->getReferenceId());
    if (c != nullptr && c->getWasPaid() && (c->getStatus() == "reduced" || c->getStatus() == "waived")) {
        c->setStatus("refunded");
    }

    storage->saveAll();
    view.showMessage("Refund of " + view.formatMoney(refundAmount) + " processed. Status: " + tx->getStatus());
    if (c != nullptr && c->getStatus() == "refunded") {
        view.showMessage("Linked Citation " + c->getCitationId() + " updated to: refunded.");
    }
}

void GateEnforcementController::generateFinancialReport() {
    view.showHeader("Financial Revenue & Refund Report (FR10 / UC20)");
    double totalRev = 0.0, totalRef = 0.0, permitRev = 0.0, visitorRev = 0.0, fineRev = 0.0;
    int paidCount = 0, refundCount = 0;

    for (int i = 0; i < store.getTransactionCount(); i++) {
        const PaymentTransaction& t = store.getTransactionAt(i);
        if (t.getStatus() == "Paid" || t.getStatus() == "Refunded" || t.getStatus() == "Partially Refunded") {
            totalRev += t.getAmount();
            paidCount++;
            if (t.getPaymentType() == "Permit") permitRev += t.getAmount();
            else if (t.getPaymentType() == "VisitorPass") visitorRev += t.getAmount();
            else if (t.getPaymentType() == "Fine") fineRev += t.getAmount();
        }
        if (t.getRefundedAmount() > 0.0) {
            totalRef += t.getRefundedAmount();
            refundCount++;
        }
    }

    view.showMessage("Completed Payments:  " + to_string(paidCount));
    view.showMessage("  Permits Revenue:   " + view.formatMoney(permitRev));
    view.showMessage("  Visitor Passes:    " + view.formatMoney(visitorRev));
    view.showMessage("  Fines Revenue:     " + view.formatMoney(fineRev));
    view.showMessage("Gross Total Revenue: " + view.formatMoney(totalRev));
    view.showMessage("Total Refunds (" + to_string(refundCount) + "):   " + view.formatMoney(totalRef));
    view.showMessage("NET REVENUE:         " + view.formatMoney(totalRev - totalRef));
}
