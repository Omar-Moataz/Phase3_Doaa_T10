#include "CardPayment.h"
#include <iomanip>
#include <iostream>

using namespace std;

bool CardPayment::pay(double amount) {
    if (amount < 0.0) {
        return false;
    }
    cout << "  [CardPayment Gateway] Processing " << fixed << setprecision(2)
         << amount << " EGP (Hosted PCI-DSS page; no card data stored).\n";
    return true;
}

string CardPayment::getMethodName() const {
    return "Bank Card (Hosted Gateway)";
}
