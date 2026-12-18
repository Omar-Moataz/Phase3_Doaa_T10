#ifndef USER_H
#define USER_H

#include <string>

class User {
protected:
    std::string userId;
    std::string fullName;
    std::string email;
    std::string phoneNumber;

public:
    User(const std::string& userId,
         const std::string& fullName,
         const std::string& email,
         const std::string& phoneNumber);
    virtual ~User() = default;

    void updateContactInfo(const std::string& email, const std::string& phone);
    virtual std::string getRole() const = 0;

    std::string getUserId() const;
    std::string getFullName() const;
    std::string getEmail() const;
    std::string getPhoneNumber() const;
};

#endif
