#include "Gate.h"

using namespace std;

Gate::Gate() {
    isOnline = true;
    confidenceThreshold = 85.0;
    barrierOpen = false;
}

Gate::Gate(const string& id,
           const string& location,
           const string& dir,
           bool online,
           double threshold,
           const string& zId) {
    gateId = id;
    locationName = location;
    direction = dir;
    isOnline = online;
    confidenceThreshold = threshold;
    zoneId = zId;
    barrierOpen = false;
}

bool Gate::verifyPlate(const string& plateNumber, double confidence) const {
    return isOnline && !plateNumber.empty() && confidence >= confidenceThreshold;
}

bool Gate::verifyQR(const string& qrCode) const {
    return isOnline && !qrCode.empty();
}

void Gate::openBarrier() {
    barrierOpen = true;
}

void Gate::setOnline(bool online) {
    isOnline = online;
}

string Gate::getGateId() const { return gateId; }
string Gate::getLocationName() const { return locationName; }
string Gate::getDirection() const { return direction; }
bool Gate::getIsOnline() const { return isOnline; }
double Gate::getConfidenceThreshold() const { return confidenceThreshold; }
string Gate::getZoneId() const { return zoneId; }
bool Gate::isBarrierOpen() const { return barrierOpen; }

void Gate::setConfidenceThreshold(double threshold) {
    if (threshold >= 0.0 && threshold <= 100.0) {
        confidenceThreshold = threshold;
    }
}
