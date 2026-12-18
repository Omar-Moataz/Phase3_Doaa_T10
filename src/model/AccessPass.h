#ifndef ACCESS_PASS_H
#define ACCESS_PASS_H

#include <string>

class AccessPass {
protected:
    std::string passId;
    std::string qrCode;
    std::string validFrom;  // YYYY-MM-DD
    std::string validUntil; // YYYY-MM-DD
    std::string status;     // "pending eligibility", "ineligible", "pending payment", "active", "expired", "deactivated"

public:
    AccessPass(const std::string& passId,
               const std::string& qrCode,
               const std::string& validFrom,
               const std::string& validUntil,
               const std::string& status);
    virtual ~AccessPass() = default;

    std::string generateQR();
    bool isValidAt(const std::string& currentTime) const;
    void deactivate();

    virtual std::string getPassType() const = 0;
    virtual std::string getAuthorizedPlate() const = 0;
    virtual bool allowsFacultyZone() const = 0;

    std::string getPassId() const;
    std::string getQrCode() const;
    std::string getValidFrom() const;
    std::string getValidUntil() const;
    std::string getStatus() const;

    void setStatus(const std::string& newStatus);
    void setValidUntil(const std::string& newExpiry);
};

#endif
