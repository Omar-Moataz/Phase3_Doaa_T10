#ifndef CITATION_H
#define CITATION_H

#include <string>

class Citation {
private:
    std::string citationId;
    std::string issuedAt;
    std::string citedPlate;
    std::string violationType;
    double fineAmount;
    std::string status;
    std::string officerId;
    std::string zoneId;
    std::string evidenceNote;
    bool wasPaid;
    double originalFineAmount;

public:
    Citation();
    Citation(const std::string& id,
             const std::string& date,
             const std::string& plate,
             const std::string& violation,
             double fine,
             const std::string& citStatus,
             const std::string& officer,
             const std::string& zone,
             const std::string& evidence,
             bool paidFlag,
             double origFine);

    bool canAppeal(const std::string& currentDate) const;
    void adjustFine(double newAmount);
    void markAsPaid();

    std::string getCitationId() const;
    std::string getIssuedAt() const;
    std::string getCitedPlate() const;
    std::string getViolationType() const;
    double getFineAmount() const;
    std::string getStatus() const;
    std::string getOfficerId() const;
    std::string getZoneId() const;
    std::string getEvidenceNote() const;
    bool getWasPaid() const;
    double getOriginalFineAmount() const;

    void setStatus(const std::string& newStatus);
};

#endif
