#include "ParkingAdministrator.h"

using namespace std;

ParkingAdministrator::ParkingAdministrator(const string& id,
                                           const string& name,
                                           const string& mail,
                                           const string& phone,
                                           const string& level)
    : User(id, name, mail, phone) {
    adminLevel = level;
}

void ParkingAdministrator::approveVehicle(const string& vehicleId, bool approved) {
    (void)vehicleId;
    (void)approved;
}

void ParkingAdministrator::configureZoneCapacity(const string& zoneId, int capacity) {
    (void)zoneId;
    (void)capacity;
}

string ParkingAdministrator::getRole() const { return "ParkingAdministrator"; }
string ParkingAdministrator::getAdminLevel() const { return adminLevel; }
