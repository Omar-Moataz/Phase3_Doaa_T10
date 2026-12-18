#ifndef GATE_LOG_H
#define GATE_LOG_H

#include <string>

class GateLog {
private:
    std::string logId;
    std::string timestamp;
    std::string capturedPlate;
    double confidenceScore;
    std::string decision;
    bool flaggedForReview;
    std::string gateId;
    std::string zoneId;
    std::string passId;
    std::string direction;

public:
    GateLog();
    GateLog(const std::string& id,
            const std::string& time,
            const std::string& plate,
            double confidence,
            const std::string& dec,
            bool flagged,
            const std::string& gId,
            const std::string& zId,
            const std::string& pId,
            const std::string& dir);

    void flagForGuardReview();
    bool isFlagged() const;

    std::string getLogId() const;
    std::string getTimestamp() const;
    std::string getCapturedPlate() const;
    double getConfidenceScore() const;
    std::string getDecision() const;
    std::string getGateId() const;
    std::string getZoneId() const;
    std::string getPassId() const;
    std::string getDirection() const;

    void setDecision(const std::string& newDecision);
    void clearFlag();
    void setPassId(const std::string& newPassId);
};

#endif
