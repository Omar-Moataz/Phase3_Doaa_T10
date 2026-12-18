#include "EnforcementOfficer.h"

using namespace std;

EnforcementOfficer::EnforcementOfficer(const string& id,
                                       const string& name,
                                       const string& mail,
                                       const string& phone,
                                       const string& badge,
                                       const string& zone)
    : User(id, name, mail, phone) {
    badgeNumber = badge;
    assignedZone = zone;
}

bool EnforcementOfficer::issueCitation(const string& plateNumber, const string& violationType) {
    return !plateNumber.empty() && !violationType.empty();
}

string EnforcementOfficer::getAssignedZone() const { return assignedZone; }
string EnforcementOfficer::getRole() const { return "EnforcementOfficer"; }
string EnforcementOfficer::getBadgeNumber() const { return badgeNumber; }
