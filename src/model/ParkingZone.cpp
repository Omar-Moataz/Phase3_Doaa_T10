#include "ParkingZone.h"

using namespace std;

ParkingZone::ParkingZone() {
    totalCapacity = 0;
    currentOccupancy = 0;
    isFacultyOnly = false;
}

ParkingZone::ParkingZone(const string& id,
                         const string& name,
                         int capacity,
                         int occupancy,
                         bool facultyOnly) {
    zoneId = id;
    zoneName = name;
    totalCapacity = capacity;
    currentOccupancy = occupancy;
    isFacultyOnly = facultyOnly;
}

int ParkingZone::getAvailableSpaces() const {
    int freeSpaces = totalCapacity - currentOccupancy;
    return freeSpaces > 0 ? freeSpaces : 0;
}

void ParkingZone::recordEntry() {
    if (currentOccupancy < totalCapacity) {
        currentOccupancy++;
    }
}

void ParkingZone::recordExit() {
    if (currentOccupancy > 0) {
        currentOccupancy--;
    }
}

string ParkingZone::getZoneId() const { return zoneId; }
string ParkingZone::getZoneName() const { return zoneName; }
int ParkingZone::getTotalCapacity() const { return totalCapacity; }
int ParkingZone::getCurrentOccupancy() const { return currentOccupancy; }
bool ParkingZone::getIsFacultyOnly() const { return isFacultyOnly; }

void ParkingZone::setTotalCapacity(int capacity) {
    if (capacity >= currentOccupancy && capacity >= 0) {
        totalCapacity = capacity;
    }
}
