#include "SecuritySupervisor.h"

using namespace std;

SecuritySupervisor::SecuritySupervisor(const string& id,
                                       const string& name,
                                       const string& mail,
                                       const string& phone,
                                       const string& workShift)
    : User(id, name, mail, phone) {
    shift = workShift;
}

void SecuritySupervisor::reviewAppeal(const string& appealId,
                                      const string& decision,
                                      double adjustedFine) {
    (void)appealId;
    (void)decision;
    (void)adjustedFine;
}

string SecuritySupervisor::getRole() const { return "SecuritySupervisor"; }
string SecuritySupervisor::getShift() const { return shift; }
