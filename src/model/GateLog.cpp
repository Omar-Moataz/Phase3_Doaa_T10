#include "GateLog.h"

using namespace std;

GateLog::GateLog() {
    confidenceScore = 0.0;
    flaggedForReview = false;
}

GateLog::GateLog(const string& id,
                 const string& time,
                 const string& plate,
                 double confidence,
                 const string& dec,
                 bool flagged,
                 const string& gId,
                 const string& zId,
                 const string& pId,
                 const string& dir) {
    logId = id;
    timestamp = time;
    capturedPlate = plate;
    confidenceScore = confidence;
    decision = dec;
    flaggedForReview = flagged;
    gateId = gId;
    zoneId = zId;
    passId = pId;
    direction = dir;
}

void GateLog::flagForGuardReview() {
    flaggedForReview = true;
    decision = "Pending Guard Review";
}

bool GateLog::isFlagged() const { return flaggedForReview; }

string GateLog::getLogId() const { return logId; }
string GateLog::getTimestamp() const { return timestamp; }
string GateLog::getCapturedPlate() const { return capturedPlate; }
double GateLog::getConfidenceScore() const { return confidenceScore; }
string GateLog::getDecision() const { return decision; }
string GateLog::getGateId() const { return gateId; }
string GateLog::getZoneId() const { return zoneId; }
string GateLog::getPassId() const { return passId; }
string GateLog::getDirection() const { return direction; }

void GateLog::setDecision(const string& newDecision) { decision = newDecision; }
void GateLog::clearFlag() { flaggedForReview = false; }
void GateLog::setPassId(const string& newPassId) { passId = newPassId; }
