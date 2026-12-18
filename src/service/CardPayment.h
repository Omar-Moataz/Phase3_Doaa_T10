#ifndef CARD_PAYMENT_H
#define CARD_PAYMENT_H

#include "../interfaces/IPaymentMethod.h"
#include <string>

class CardPayment : public IPaymentMethod {
public:
    bool pay(double amount) override;
    std::string getMethodName() const override;
};

#endif
