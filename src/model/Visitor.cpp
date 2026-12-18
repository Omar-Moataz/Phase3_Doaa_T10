#include "Visitor.h"

using namespace std;

Visitor::Visitor(const string& id,
                 const string& name,
                 const string& mail,
                 const string& phone,
                 const string& token,
                 const string& expiresAt)
    : User(id, name, mail, phone) {
    oneTimeToken = token;
    tokenExpiresAt = expiresAt;
}

bool Visitor::requestPass(const string& plateNumber) {
    return !plateNumber.empty();
}

bool Visitor::payFine(const string& citationId) {
    return !citationId.empty();
}

bool Visitor::submitAppeal(const string& citationId, const string& reason) {
    return !citationId.empty() && !reason.empty();
}

bool Visitor::isTokenValid(const string& currentTime) const {
    return !oneTimeToken.empty() && !tokenExpiresAt.empty() && currentTime <= tokenExpiresAt;
}

string Visitor::getRole() const { return "Visitor"; }

string Visitor::getOneTimeToken() const { return oneTimeToken; }
string Visitor::getTokenExpiresAt() const { return tokenExpiresAt; }

void Visitor::setOneTimeToken(const string& token, const string& expiresAt) {
    oneTimeToken = token;
    tokenExpiresAt = expiresAt;
}
