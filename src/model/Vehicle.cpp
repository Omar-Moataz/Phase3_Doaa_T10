#include "Vehicle.h"

using namespace std;

Vehicle::Vehicle() {
    approvalStatus = "pending";
}

Vehicle::Vehicle(const string& id,
                 const string& plate,
                 const string& type,
                 const string& status,
                 const string& owner) {
    vehicleId = id;
    plateNumber = plate;
    vehicleType = type;
    approvalStatus = status;
    ownerId = owner;
}

void Vehicle::updateApprovalStatus(const string& status) {
    approvalStatus = status;
}

string Vehicle::getVehicleId() const { return vehicleId; }
string Vehicle::getPlateNumber() const { return plateNumber; }
string Vehicle::getVehicleType() const { return vehicleType; }
string Vehicle::getApprovalStatus() const { return approvalStatus; }
string Vehicle::getOwnerId() const { return ownerId; }

void Vehicle::setPlateNumber(const string& plate) { plateNumber = plate; }
void Vehicle::setVehicleType(const string& type) { vehicleType = type; }
