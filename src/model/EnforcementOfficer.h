#ifndef ENFORCEMENT_OFFICER_H
#define ENFORCEMENT_OFFICER_H

#include "User.h"
#include <string>

class EnforcementOfficer : public User {
private:
    std::string badgeNumber;
    std::string assignedZone;

public:
    EnforcementOfficer(const std::string& userId,
                       const std::string& fullName,
                       const std::string& email,
                       const std::string& phoneNumber,
                       const std::string& badgeNumber,
                       const std::string& assignedZone);

    bool issueCitation(const std::string& plateNumber, const std::string& violationType);
    std::string getAssignedZone() const;
    std::string getRole() const override;

    std::string getBadgeNumber() const;
};

#endif
