#include "Citation.h"

using namespace std;

Citation::Citation() {
    fineAmount = 0.0;
    wasPaid = false;
    originalFineAmount = 0.0;
}

Citation::Citation(const string& id,
                   const string& date,
                   const string& plate,
                   const string& violation,
                   double fine,
                   const string& citStatus,
                   const string& officer,
                   const string& zone,
                   const string& evidence,
                   bool paidFlag,
                   double origFine) {
    citationId = id;
    issuedAt = date;
    citedPlate = plate;
    violationType = violation;
    fineAmount = fine;
    status = citStatus;
    officerId = officer;
    zoneId = zone;
    evidenceNote = evidence;
    wasPaid = paidFlag;
    originalFineAmount = origFine;
}

bool Citation::canAppeal(const string& currentDate) const {
    if (status != "issued (unpaid)" && status != "paid") {
        return false;
    }
    return !currentDate.empty() && currentDate >= issuedAt;
}

void Citation::adjustFine(double newAmount) {
    if (newAmount >= 0.0) {
        fineAmount = newAmount;
    }
}

void Citation::markAsPaid() {
    status = "paid";
    wasPaid = true;
}

string Citation::getCitationId() const { return citationId; }
string Citation::getIssuedAt() const { return issuedAt; }
string Citation::getCitedPlate() const { return citedPlate; }
string Citation::getViolationType() const { return violationType; }
double Citation::getFineAmount() const { return fineAmount; }
string Citation::getStatus() const { return status; }
string Citation::getOfficerId() const { return officerId; }
string Citation::getZoneId() const { return zoneId; }
string Citation::getEvidenceNote() const { return evidenceNote; }
bool Citation::getWasPaid() const { return wasPaid; }
double Citation::getOriginalFineAmount() const { return originalFineAmount; }

void Citation::setStatus(const string& newStatus) { status = newStatus; }
