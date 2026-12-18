#include "UniversityMember.h"

using namespace std;

UniversityMember::UniversityMember(const string& id,
                                   const string& name,
                                   const string& mail,
                                   const string& phone,
                                   const string& sso,
                                   const string& type,
                                   const string& dept,
                                   bool active)
    : User(id, name, mail, phone) {
    ssoId = sso;
    memberType = type;
    department = dept;
    isActive = active;
}

bool UniversityMember::registerVehicle(const string& plateNumber, const string& vehicleType) {
    return isActive && !plateNumber.empty() && !vehicleType.empty();
}

bool UniversityMember::applyForPermit(const string& vehicleId, const string& permitTier) {
    return isActive && !vehicleId.empty() && !permitTier.empty();
}

bool UniversityMember::sponsorVisitorPass(const string& passId) {
    return isActive && memberType == "Staff" && !passId.empty();
}

bool UniversityMember::payFine(const string& citationId) {
    return !citationId.empty();
}

bool UniversityMember::submitAppeal(const string& citationId, const string& reason) {
    return !citationId.empty() && !reason.empty();
}

bool UniversityMember::isActiveMember() const { return isActive; }
string UniversityMember::getRole() const { return memberType; }

string UniversityMember::getSsoId() const { return ssoId; }
string UniversityMember::getMemberType() const { return memberType; }
string UniversityMember::getDepartment() const { return department; }
void UniversityMember::setActive(bool active) { isActive = active; }
