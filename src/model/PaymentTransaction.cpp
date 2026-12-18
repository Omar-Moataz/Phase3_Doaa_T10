#include "PaymentTransaction.h"

using namespace std;

PaymentTransaction::PaymentTransaction() {
    amount = 0.0;
    refundedAmount = 0.0;
}

PaymentTransaction::PaymentTransaction(const string& id,
                                       double amt,
                                       const string& type,
                                       const string& txStatus,
                                       const string& date,
                                       const string& refId,
                                       const string& uId,
                                       double refunded) {
    transactionId = id;
    amount = amt;
    paymentType = type;
    status = txStatus;
    paidAt = date;
    referenceId = refId;
    userId = uId;
    refundedAmount = refunded;
}

bool PaymentTransaction::processPayment() {
    if (amount < 0.0) {
        status = "Failed";
        return false;
    }
    status = "Paid";
    return true;
}

bool PaymentTransaction::refund(double refundAmount) {
    if (status != "Paid" && status != "Partially Refunded") {
        return false;
    }
    if (refundAmount <= 0.0 || (refundedAmount + refundAmount) > amount + 0.001) {
        return false;
    }
    refundedAmount += refundAmount;
    if (refundedAmount >= amount - 0.001) {
        refundedAmount = amount;
        status = "Refunded";
    } else {
        status = "Partially Refunded";
    }
    return true;
}

string PaymentTransaction::getTransactionId() const { return transactionId; }
double PaymentTransaction::getAmount() const { return amount; }
string PaymentTransaction::getPaymentType() const { return paymentType; }
string PaymentTransaction::getStatus() const { return status; }
string PaymentTransaction::getPaidAt() const { return paidAt; }
string PaymentTransaction::getReferenceId() const { return referenceId; }
string PaymentTransaction::getUserId() const { return userId; }
double PaymentTransaction::getRefundedAmount() const { return refundedAmount; }

void PaymentTransaction::setStatus(const string& newStatus) { status = newStatus; }
