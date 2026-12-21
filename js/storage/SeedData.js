/**
 * @file SeedData.js
 * @description Factory providing the default Phase 3 evaluation seed database (users, zones, gates, permits, citations).
 * @layer Storage
 * @solid SRP (seed fixture data isolated from persistence engine)
 * @trace UC01–UC20, AT-01 to AT-18, Local JSON Data Management
 *
 * Key public methods:
 * - createSeedPayload(helpers) : Returns plain JSON-ready object representing default Phase 3 state.
 */
(function (SCPMS) {
    "use strict";

    class SeedData {
        static createSeedPayload({ today, now, nextYear, lastYearStart, lastYearEnd }) {
            return {
                privacyMaskPlates: false,
                policies: {
                    semesterPermitFee: 500,
                    annualPermitFee: 900,
                    facultyPermitFee: 700,
                    visitorDailyFee: 50,
                    defaultFineRate: 200,
                    anprConfidenceThreshold: 85
                },
                users: [
                    { classType: "UniversityMember", userId: "U1", fullName: "Ahmed Ali", email: "ahmed.ali@cu.edu.eg", phoneNumber: "01000000001", ssoId: "stu101", memberType: "Student", faculty: "Faculty of Engineering", sisStatus: "Active", isActive: true },
                    { classType: "UniversityMember", userId: "U2", fullName: "Omar Graduated", email: "omar.grad@cu.edu.eg", phoneNumber: "01000000002", ssoId: "stu999", memberType: "Student", faculty: "Information Systems", sisStatus: "Inactive", isActive: false },
                    { classType: "UniversityMember", userId: "U3", fullName: "Dr. Mona Hassan", email: "mona.hassan@cu.edu.eg", phoneNumber: "01000000003", ssoId: "stf201", memberType: "Staff", faculty: "Software Engineering", sisStatus: "Active", isActive: true },
                    { classType: "Visitor", userId: "U4", fullName: "Khaled Guest", email: "khaled.guest@gmail.com", phoneNumber: "01000000004", oneTimeToken: "VIS-TOKEN-01", tokenExpiresAt: nextYear, tokenUsed: false },
                    { classType: "EnforcementOfficer", userId: "U5", fullName: "Officer Tarek", email: "tarek.sec@cu.edu.eg", phoneNumber: "01000000005", badgeNumber: "off301", assignedZoneId: "Z1" },
                    { classType: "SecuritySupervisor", userId: "U6", fullName: "Supervisor Hany", email: "hany.sup@cu.edu.eg", phoneNumber: "01000000006", supervisorCode: "sup401", shift: "Morning" },
                    { classType: "ParkingAdministrator", userId: "U7", fullName: "Admin Sara", email: "sara.admin@cu.edu.eg", phoneNumber: "01000000007", loginId: "adm501", adminLevel: "Senior" },
                    { classType: "FinanceStaff", userId: "F1", fullName: "Nadia Finance", email: "nadia.fin@cu.edu.eg", phoneNumber: "01000000008", ssoId: "fin601", department: "University Finance Office", isActive: true }
                ],
                vehicles: [
                    { vehicleId: "V1", plateNumber: "ABC123", vehicleType: "Car", approvalStatus: "approved", ownerId: "U1", makeModel: "Toyota Corolla", rejectionReason: "" },
                    { vehicleId: "V2", plateNumber: "STF456", vehicleType: "Car", approvalStatus: "approved", ownerId: "U3", makeModel: "Hyundai Elantra", rejectionReason: "" },
                    { vehicleId: "V3", plateNumber: "CAI909", vehicleType: "Motorcycle", approvalStatus: "pending", ownerId: "U1", makeModel: "Honda CBR", rejectionReason: "" }
                ],
                passes: [
                    { passType: "ParkingPermit", passId: "P1", qrCode: "QR-P1-ACTIVE", validFrom: today, validUntil: nextYear, status: "active", permitTier: "Semester", facultyZoneAccess: false, vehicleId: "V1", ownerId: "U1", plateNumber: "ABC123" },
                    { passType: "ParkingPermit", passId: "P2", qrCode: `QR-P2-${lastYearEnd}`, validFrom: lastYearStart, validUntil: lastYearEnd, status: "expired", permitTier: "Faculty", facultyZoneAccess: true, vehicleId: "V2", ownerId: "U3", plateNumber: "STF456" }
                ],
                zones: [
                    { zoneId: "Z1", zoneName: "Lot A — Main Engineering Lot", totalCapacity: 200, currentOccupancy: 50, isFacultyOnly: false, accessLabel: "Students & Staff", counterOnline: true, lastUpdatedAt: now },
                    { zoneId: "Z2", zoneName: "Lot B — Faculty Lot", totalCapacity: 150, currentOccupancy: 116, isFacultyOnly: true, accessLabel: "Faculty Only", counterOnline: true, lastUpdatedAt: now },
                    { zoneId: "Z3", zoneName: "Lot C — Central Campus Lot", totalCapacity: 180, currentOccupancy: 98, isFacultyOnly: false, accessLabel: "All Members", counterOnline: true, lastUpdatedAt: now },
                    { zoneId: "Z4", zoneName: "Lot D — Medical Sector Lot", totalCapacity: 100, currentOccupancy: 39, isFacultyOnly: false, accessLabel: "Staff & Visitors", counterOnline: true, lastUpdatedAt: now },
                    { zoneId: "Z5", zoneName: "Lot E — Science & Research Lot", totalCapacity: 80, currentOccupancy: 61, isFacultyOnly: true, accessLabel: "Staff Only", counterOnline: true, lastUpdatedAt: now },
                    { zoneId: "Z6", zoneName: "Lot F — Visitor Lot", totalCapacity: 75, currentOccupancy: 30, isFacultyOnly: false, accessLabel: "Visitors", counterOnline: true, lastUpdatedAt: now }
                ],
                gates: [
                    { gateId: "G1", locationName: "Main Engineering Entrance", direction: "Entry", isOnline: true, confidenceThreshold: 85, zoneId: "Z1" },
                    { gateId: "G2", locationName: "Main Engineering Exit", direction: "Exit", isOnline: true, confidenceThreshold: 85, zoneId: "Z1" },
                    { gateId: "G3", locationName: "Faculty Annex Entrance", direction: "Entry", isOnline: true, confidenceThreshold: 85, zoneId: "Z2" },
                    { gateId: "G4", locationName: "Central Campus Entrance", direction: "Entry", isOnline: true, confidenceThreshold: 85, zoneId: "Z3" },
                    { gateId: "G5", locationName: "Medical Sector Entrance", direction: "Entry", isOnline: true, confidenceThreshold: 85, zoneId: "Z4" },
                    { gateId: "G6", locationName: "Visitor South Gate", direction: "Entry", isOnline: true, confidenceThreshold: 85, zoneId: "Z6" }
                ],
                gateLogs: [
                    { logId: "LOG1", timestamp: now, capturedPlate: "ABC123", confidenceScore: 96, decision: "Approved", flaggedForReview: false, gateId: "G1", zoneId: "Z1", passId: "P1", direction: "Entry", latencyMs: 14, mode: "ANPR" },
                    { logId: "LOG2", timestamp: now, capturedPlate: "STF456", confidenceScore: 94, decision: "Denied", flaggedForReview: false, gateId: "G3", zoneId: "Z2", passId: "", direction: "Entry", latencyMs: 11, mode: "ANPR" }
                ],
                citations: [
                    { citationId: "CIT1", issuedAt: today, citedPlate: "ABC123", violationType: "Parked in Faculty-Only Zone", fineAmount: 200, status: "issued (unpaid)", officerId: "U5", zoneId: "Z2", evidenceNote: "photo_z2_lot.jpg", wasPaid: false, originalFineAmount: 200 }
                ],
                appeals: [],
                transactions: [
                    { transactionId: "TX1", amount: 500, paymentType: "Permit", status: "Paid", paidAt: today, referenceId: "P1", userId: "U1", refundedAmount: 0 }
                ],
                notifications: [
                    { id: "NTF1", timestamp: now, channel: "Email/SMS", recipient: "ahmed.ali@cu.edu.eg", eventType: "Permit Issued", message: "Digital Parking Permit P1 (Semester) is active for plate ABC123. QR: QR-P1-ACTIVE" }
                ]
            };
        }
    }

    SCPMS.SeedData = SeedData;
})(window.SCPMS = window.SCPMS || {});
