#ifndef IPAYMENT_METHOD_H
#define IPAYMENT_METHOD_H

#include <string>

class IPaymentMethod {
public:
    virtual ~IPaymentMethod() = default;
    virtual bool pay(double amount) = 0;
    virtual std::string getMethodName() const = 0;
};

#endif
