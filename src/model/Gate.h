#ifndef GATE_H
#define GATE_H

#include <string>

class Gate {
private:
    std::string gateId;
    std::string locationName;
    std::string direction;
    bool isOnline;
    double confidenceThreshold;
    std::string zoneId;
    bool barrierOpen;

public:
    Gate();
    Gate(const std::string& id,
         const std::string& location,
         const std::string& dir,
         bool online,
         double threshold,
         const std::string& zId);

    bool verifyPlate(const std::string& plateNumber, double confidence) const;
    bool verifyQR(const std::string& qrCode) const;
    void openBarrier();
    void setOnline(bool online);

    std::string getGateId() const;
    std::string getLocationName() const;
    std::string getDirection() const;
    bool getIsOnline() const;
    double getConfidenceThreshold() const;
    std::string getZoneId() const;
    bool isBarrierOpen() const;

    void setConfidenceThreshold(double threshold);
};

#endif
