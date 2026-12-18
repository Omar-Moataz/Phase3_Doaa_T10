#include "ParkingPermit.h"

using namespace std;

ParkingPermit::ParkingPermit(const string& id,
                             const string& qr,
                             const string& fromDate,
                             const string& untilDate,
                             const string& passStatus,
                             const string& tier,
                             bool facultyAccess,
                             const string& vId,
                             const string& owner,
                             const string& plate)
    : AccessPass(id, qr, fromDate, untilDate, passStatus) {
    permitTier = tier;
    facultyZoneAccess = facultyAccess;
    vehicleId = vId;
    ownerId = owner;
    plateNumber = plate;
}

bool ParkingPermit::renewPermit(const string& newExpiry) {
    if (status != "expired" || newExpiry.empty()) {
        return false;
    }
    validUntil = newExpiry;
    status = "pending payment";
    return true;
}

string ParkingPermit::getPassType() const { return "ParkingPermit"; }
string ParkingPermit::getAuthorizedPlate() const { return plateNumber; }
bool ParkingPermit::allowsFacultyZone() const { return facultyZoneAccess; }

string ParkingPermit::getPermitTier() const { return permitTier; }
bool ParkingPermit::hasFacultyZoneAccess() const { return facultyZoneAccess; }
string ParkingPermit::getVehicleId() const { return vehicleId; }
string ParkingPermit::getOwnerId() const { return ownerId; }
