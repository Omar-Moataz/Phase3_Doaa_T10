#ifndef VISITOR_H
#define VISITOR_H

#include "User.h"
#include <string>

class Visitor : public User {
private:
    std::string oneTimeToken;
    std::string tokenExpiresAt;

public:
    Visitor(const std::string& id,
            const std::string& name,
            const std::string& mail,
            const std::string& phone,
            const std::string& token,
            const std::string& expiresAt);

    bool requestPass(const std::string& plateNumber);
    bool payFine(const std::string& citationId);
    bool submitAppeal(const std::string& citationId, const std::string& reason);
    bool isTokenValid(const std::string& currentTime) const;

    std::string getRole() const override;

    std::string getOneTimeToken() const;
    std::string getTokenExpiresAt() const;
    void setOneTimeToken(const std::string& token, const std::string& expiresAt);
};

#endif
