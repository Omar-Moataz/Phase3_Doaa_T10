#include "User.h"

using namespace std;

User::User(const string& id,
           const string& name,
           const string& mail,
           const string& phone) {
    userId = id;
    fullName = name;
    email = mail;
    phoneNumber = phone;
}

void User::updateContactInfo(const string& newEmail, const string& newPhone) {
    email = newEmail;
    phoneNumber = newPhone;
}

string User::getUserId() const { return userId; }
string User::getFullName() const { return fullName; }
string User::getEmail() const { return email; }
string User::getPhoneNumber() const { return phoneNumber; }
