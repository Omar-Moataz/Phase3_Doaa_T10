#ifndef APPEAL_H
#define APPEAL_H

#include <string>

class Appeal {
private:
    std::string appealId;
    std::string submittedAt;
    std::string reason;
    std::string decision;
    std::string reviewerJustification;
    std::string citationId;
    std::string reviewerId;

public:
    Appeal();
    Appeal(const std::string& id,
           const std::string& date,
           const std::string& appealReason,
           const std::string& appealDecision,
           const std::string& justification,
           const std::string& citId,
           const std::string& revId);

    bool isPending() const;
    void recordDecision(const std::string& newDecision, const std::string& justification);

    std::string getAppealId() const;
    std::string getSubmittedAt() const;
    std::string getReason() const;
    std::string getDecision() const;
    std::string getReviewerJustification() const;
    std::string getCitationId() const;
    std::string getReviewerId() const;

    void setReviewerId(const std::string& id);
};

#endif
