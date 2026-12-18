#ifndef PAYMENT_TRANSACTION_H
#define PAYMENT_TRANSACTION_H

#include <string>

class PaymentTransaction {
private:
    std::string transactionId;
    double amount;
    std::string paymentType;
    std::string status;
    std::string paidAt;
    std::string referenceId;
    std::string userId;
    double refundedAmount;

public:
    PaymentTransaction();
    PaymentTransaction(const std::string& id,
                       double amt,
                       const std::string& type,
                       const std::string& txStatus,
                       const std::string& date,
                       const std::string& refId,
                       const std::string& uId,
                       double refunded);

    bool processPayment();
    bool refund(double refundAmount);

    std::string getTransactionId() const;
    double getAmount() const;
    std::string getPaymentType() const;
    std::string getStatus() const;
    std::string getPaidAt() const;
    std::string getReferenceId() const;
    std::string getUserId() const;
    double getRefundedAmount() const;

    void setStatus(const std::string& newStatus);
};

#endif
