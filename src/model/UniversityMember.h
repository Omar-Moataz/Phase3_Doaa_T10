#ifndef UNIVERSITY_MEMBER_H
#define UNIVERSITY_MEMBER_H

#include "User.h"
#include <string>

class UniversityMember : public User {
private:
    std::string ssoId;
    std::string memberType; // "Student" or "Staff"
    std::string department;
    bool isActive;

public:
    UniversityMember(const std::string& id,
                     const std::string& name,
                     const std::string& mail,
                     const std::string& phone,
                     const std::string& sso,
                     const std::string& type,
                     const std::string& dept,
                     bool active);

    bool registerVehicle(const std::string& plateNumber, const std::string& vehicleType);
    bool applyForPermit(const std::string& vehicleId, const std::string& permitTier);
    bool sponsorVisitorPass(const std::string& passId);
    bool payFine(const std::string& citationId);
    bool submitAppeal(const std::string& citationId, const std::string& reason);
    bool isActiveMember() const;

    std::string getRole() const override;

    std::string getSsoId() const;
    std::string getMemberType() const;
    std::string getDepartment() const;
    void setActive(bool active);
};

#endif
