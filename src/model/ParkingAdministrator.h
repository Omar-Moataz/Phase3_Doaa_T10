#ifndef PARKING_ADMINISTRATOR_H
#define PARKING_ADMINISTRATOR_H

#include "User.h"
#include <string>

class ParkingAdministrator : public User {
private:
    std::string adminLevel;

public:
    ParkingAdministrator(const std::string& userId,
                         const std::string& fullName,
                         const std::string& email,
                         const std::string& phoneNumber,
                         const std::string& adminLevel);

    void approveVehicle(const std::string& vehicleId, bool approved);
    void configureZoneCapacity(const std::string& zoneId, int capacity);
    std::string getRole() const override;

    std::string getAdminLevel() const;
};

#endif
