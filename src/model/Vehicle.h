#ifndef VEHICLE_H
#define VEHICLE_H

#include <string>

class Vehicle {
private:
    std::string vehicleId;
    std::string plateNumber;
    std::string vehicleType;
    std::string approvalStatus;
    std::string ownerId;

public:
    Vehicle();
    Vehicle(const std::string& id,
            const std::string& plate,
            const std::string& type,
            const std::string& status,
            const std::string& owner);

    void updateApprovalStatus(const std::string& status);

    std::string getVehicleId() const;
    std::string getPlateNumber() const;
    std::string getVehicleType() const;
    std::string getApprovalStatus() const;
    std::string getOwnerId() const;

    void setPlateNumber(const std::string& plate);
    void setVehicleType(const std::string& type);
};

#endif
