#ifndef VISITOR_PASS_H
#define VISITOR_PASS_H

#include "AccessPass.h"
#include <string>

class VisitorPass : public AccessPass {
private:
    std::string temporaryPlate;
    bool isHostSponsored;
    std::string visitorId;
    std::string sponsorHostId;

public:
    VisitorPass(const std::string& passId,
                const std::string& qrCode,
                const std::string& validFrom,
                const std::string& validUntil,
                const std::string& status,
                const std::string& temporaryPlate,
                bool isHostSponsored,
                const std::string& visitorId,
                const std::string& sponsorHostId);

    void approveByHost(const std::string& hostId);

    std::string getPassType() const override;
    std::string getAuthorizedPlate() const override;
    bool allowsFacultyZone() const override;

    std::string getTemporaryPlate() const;
    bool getIsHostSponsored() const;
    std::string getVisitorId() const;
    std::string getSponsorHostId() const;
};

#endif
