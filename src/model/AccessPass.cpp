#include "AccessPass.h"

using namespace std;

AccessPass::AccessPass(const string& id,
                       const string& qr,
                       const string& fromDate,
                       const string& untilDate,
                       const string& passStatus) {
    passId = id;
    qrCode = qr;
    validFrom = fromDate;
    validUntil = untilDate;
    status = passStatus;
}

string AccessPass::generateQR() {
    qrCode = "QR-" + passId + "-" + validUntil;
    return qrCode;
}

bool AccessPass::isValidAt(const string& currentTime) const {
    if (status != "active") {
        return false;
    }
    return currentTime >= validFrom && currentTime <= validUntil;
}

void AccessPass::deactivate() {
    status = "deactivated";
}

string AccessPass::getPassId() const { return passId; }
string AccessPass::getQrCode() const { return qrCode; }
string AccessPass::getValidFrom() const { return validFrom; }
string AccessPass::getValidUntil() const { return validUntil; }
string AccessPass::getStatus() const { return status; }

void AccessPass::setStatus(const string& newStatus) { status = newStatus; }
void AccessPass::setValidUntil(const string& newExpiry) { validUntil = newExpiry; }
