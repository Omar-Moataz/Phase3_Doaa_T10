#include "Appeal.h"

using namespace std;

Appeal::Appeal() {
    decision = "Pending";
}

Appeal::Appeal(const string& id,
               const string& date,
               const string& appealReason,
               const string& appealDecision,
               const string& justification,
               const string& citId,
               const string& revId) {
    appealId = id;
    submittedAt = date;
    reason = appealReason;
    decision = appealDecision;
    reviewerJustification = justification;
    citationId = citId;
    reviewerId = revId;
}

bool Appeal::isPending() const { return decision == "Pending"; }

void Appeal::recordDecision(const string& newDecision, const string& justification) {
    decision = newDecision;
    reviewerJustification = justification;
}

string Appeal::getAppealId() const { return appealId; }
string Appeal::getSubmittedAt() const { return submittedAt; }
string Appeal::getReason() const { return reason; }
string Appeal::getDecision() const { return decision; }
string Appeal::getReviewerJustification() const { return reviewerJustification; }
string Appeal::getCitationId() const { return citationId; }
string Appeal::getReviewerId() const { return reviewerId; }

void Appeal::setReviewerId(const string& id) { reviewerId = id; }
