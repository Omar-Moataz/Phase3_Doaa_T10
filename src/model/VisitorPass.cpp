#include "VisitorPass.h"

using namespace std;

VisitorPass::VisitorPass(const string& id,
                         const string& qr,
                         const string& fromDate,
                         const string& untilDate,
                         const string& passStatus,
                         const string& tempPlate,
                         bool sponsored,
                         const string& vId,
                         const string& hostId)
    : AccessPass(id, qr, fromDate, untilDate, passStatus) {
    temporaryPlate = tempPlate;
    isHostSponsored = sponsored;
    visitorId = vId;
    sponsorHostId = hostId;
}

void VisitorPass::approveByHost(const string& hostId) {
    isHostSponsored = true;
    sponsorHostId = hostId;
    status = "active";
    generateQR();
}

string VisitorPass::getPassType() const { return "VisitorPass"; }
string VisitorPass::getAuthorizedPlate() const { return temporaryPlate; }
bool VisitorPass::allowsFacultyZone() const { return false; }

string VisitorPass::getTemporaryPlate() const { return temporaryPlate; }
bool VisitorPass::getIsHostSponsored() const { return isHostSponsored; }
string VisitorPass::getVisitorId() const { return visitorId; }
string VisitorPass::getSponsorHostId() const { return sponsorHostId; }
