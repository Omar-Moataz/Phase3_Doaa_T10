#ifndef PARKING_PERMIT_H
#define PARKING_PERMIT_H

#include "AccessPass.h"
#include <string>

class ParkingPermit : public AccessPass {
private:
    std::string permitTier; // e.g., "Semester", "Annual", "Faculty"
    bool facultyZoneAccess;
    std::string vehicleId;
    std::string ownerId;
    std::string plateNumber;

public:
    ParkingPermit(const std::string& passId,
                  const std::string& qrCode,
                  const std::string& validFrom,
                  const std::string& validUntil,
                  const std::string& status,
                  const std::string& permitTier,
                  bool facultyZoneAccess,
                  const std::string& vehicleId,
                  const std::string& ownerId,
                  const std::string& plateNumber);

    bool renewPermit(const std::string& newExpiry);

    std::string getPassType() const override;
    std::string getAuthorizedPlate() const override;
    bool allowsFacultyZone() const override;

    std::string getPermitTier() const;
    bool hasFacultyZoneAccess() const;
    std::string getVehicleId() const;
    std::string getOwnerId() const;
};

#endif
