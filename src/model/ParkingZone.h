#ifndef PARKING_ZONE_H
#define PARKING_ZONE_H

#include <string>

class ParkingZone {
private:
    std::string zoneId;
    std::string zoneName;
    int totalCapacity;
    int currentOccupancy;
    bool isFacultyOnly;

public:
    ParkingZone();
    ParkingZone(const std::string& id,
                const std::string& name,
                int capacity,
                int occupancy,
                bool facultyOnly);

    int getAvailableSpaces() const;
    void recordEntry();
    void recordExit();

    std::string getZoneId() const;
    std::string getZoneName() const;
    int getTotalCapacity() const;
    int getCurrentOccupancy() const;
    bool getIsFacultyOnly() const;

    void setTotalCapacity(int capacity);
};

#endif
