#ifndef SECURITY_SUPERVISOR_H
#define SECURITY_SUPERVISOR_H

#include "User.h"
#include <string>

class SecuritySupervisor : public User {
private:
    std::string shift;

public:
    SecuritySupervisor(const std::string& userId,
                       const std::string& fullName,
                       const std::string& email,
                       const std::string& phoneNumber,
                       const std::string& shift);

    void reviewAppeal(const std::string& appealId, const std::string& decision, double adjustedFine);
    std::string getRole() const override;

    std::string getShift() const;
};

#endif
