import csv
import os
import shutil
import subprocess
import tempfile
import unittest


class TestSCPMSAcceptance(unittest.TestCase):
    """
    Phase 3 Automated Acceptance Test Suite (+10 Bonus)
    Directly maps to Section 10 Acceptance Test Cases (AT-01, AT-02, AT-07, AT-08, AT-09, AT-10).
    Runs scpms.exe inside an isolated temporary directory so the real data/ folder is never modified.
    """

    PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    EXE_NAME = "scpms.exe"

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="scpms_at_")
        src_exe = os.path.join(self.PROJECT_ROOT, self.EXE_NAME)
        src_data = os.path.join(self.PROJECT_ROOT, "data")

        if not os.path.exists(src_exe):
            self.fail(f"Compiled executable not found at {src_exe}. Run build.bat first.")

        self.exe_path = os.path.join(self.temp_dir, self.EXE_NAME)
        shutil.copy2(src_exe, self.exe_path)
        if os.path.isdir(src_data):
            shutil.copytree(src_data, os.path.join(self.temp_dir, "data"))

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def run_cli(self, input_lines):
        payload = "\n".join(str(x) for x in input_lines) + "\n"
        result = subprocess.run(
            [self.exe_path],
            cwd=self.temp_dir,
            input=payload,
            text=True,
            capture_output=True,
            timeout=15,
        )
        self.assertEqual(
            result.returncode,
            0,
            f"scpms.exe exited with code {result.returncode}. stderr: {result.stderr}",
        )
        return result.stdout

    def read_temp_csv(self, filename):
        path = os.path.join(self.temp_dir, "data", filename)
        with open(path, mode="r", newline="", encoding="utf-8") as f:
            return list(csv.DictReader(f))

    # ------------------------------------------------------------------
    # AT-01 (FR01): Active University Member SSO Login
    # ------------------------------------------------------------------
    def test_AT01_active_member_sso_login(self):
        # Main menu: 1 (SSO Login) -> stu101 -> 0 (Logout) -> 0 (Exit)
        out = self.run_cli(["1", "stu101", "0", "0"])
        self.assertIn("Welcome, Ahmed Ali [Student]", out)
        self.assertIn("Student Dashboard - Ahmed Ali", out)
        self.assertNotIn("Access DENIED", out)

    # ------------------------------------------------------------------
    # AT-02 (FR01): Inactive University Account Denied Access
    # ------------------------------------------------------------------
    def test_AT02_inactive_account_denied(self):
        # Main menu: 1 (SSO Login) -> stu999 (inactive) -> 0 (Exit)
        out = self.run_cli(["1", "stu999", "0"])
        self.assertIn("Access DENIED", out)
        self.assertIn("INACTIVE", out)
        self.assertNotIn("Student Dashboard", out)

    # ------------------------------------------------------------------
    # AT-07 (FR04): Live Occupancy Updates on Entry and Exit
    # ------------------------------------------------------------------
    def test_AT07_live_occupancy_entry_and_exit(self):
        # Verify initial Z1 occupancy = 50 (capacity 200 -> 150 free)
        zones_before = {z["zoneId"]: z for z in self.read_temp_csv("zones.csv")}
        self.assertEqual(zones_before["Z1"]["totalCapacity"], "200")
        self.assertEqual(zones_before["Z1"]["currentOccupancy"], "50")

        # 1. Authorized vehicle ABC123 enters Z1 via G1 (ANPR, 95% confidence)
        out_entry = self.run_cli(["3", "G1", "1", "ABC123", "95", "0"])
        self.assertIn("Entry APPROVED (Pass P1)", out_entry)
        self.assertIn("Free spaces in Z1: 149", out_entry)

        zones_after_entry = {z["zoneId"]: z for z in self.read_temp_csv("zones.csv")}
        self.assertEqual(zones_after_entry["Z1"]["currentOccupancy"], "51")

        # 2. Vehicle ABC123 exits Z1 via G2
        out_exit = self.run_cli(["3", "G2", "ABC123", "0"])
        self.assertIn("[BARRIER GATE G2] Barrier OPENED (Exit).", out_exit)
        self.assertIn("Zone Z1 free spaces: 150", out_exit)

        zones_after_exit = {z["zoneId"]: z for z in self.read_temp_csv("zones.csv")}
        self.assertEqual(zones_after_exit["Z1"]["currentOccupancy"], "50")

    # ------------------------------------------------------------------
    # AT-08 (FR05): Automated Gate Entry with Valid Active Permit
    # ------------------------------------------------------------------
    def test_AT08_automated_gate_entry_valid_permit(self):
        out = self.run_cli(["3", "G1", "1", "ABC123", "95", "0"])
        self.assertIn("[BARRIER GATE G1] Barrier OPENED (Entry).", out)
        self.assertIn("Entry APPROVED (Pass P1)", out)

        logs = self.read_temp_csv("gate_logs.csv")
        self.assertTrue(len(logs) >= 1)
        last_log = logs[-1]
        self.assertEqual(last_log["capturedPlate"], "ABC123")
        self.assertEqual(last_log["decision"], "Approved")
        self.assertEqual(last_log["passId"], "P1")
        self.assertEqual(last_log["flaggedForReview"], "0")

    # ------------------------------------------------------------------
    # AT-09 (FR05): Unauthorized / Unregistered Vehicle Denied Gate Entry
    # ------------------------------------------------------------------
    def test_AT09_unauthorized_vehicle_denied_gate_entry(self):
        out = self.run_cli(["3", "G1", "1", "UNREG999", "95", "0"])
        self.assertIn("Access DENIED", out)
        self.assertIn("Barrier CLOSED", out)
        self.assertNotIn("Barrier OPENED", out)

        logs = self.read_temp_csv("gate_logs.csv")
        self.assertTrue(len(logs) >= 1)
        last_log = logs[-1]
        self.assertEqual(last_log["capturedPlate"], "UNREG999")
        self.assertEqual(last_log["decision"], "Denied")
        self.assertEqual(last_log["flaggedForReview"], "0")

    # ------------------------------------------------------------------
    # AT-10 (FR06): Low-Confidence ANPR Routed to Gate Guard Fallback
    # ------------------------------------------------------------------
    def test_AT10_low_confidence_anpr_manual_guard_fallback(self):
        # Confidence 60% < configured threshold 85%
        out = self.run_cli(["3", "G1", "1", "ABC123", "60", "0"])
        self.assertIn("Low ANPR confidence", out)
        self.assertIn("routed to Gate Guard", out)
        self.assertNotIn("Barrier OPENED", out)

        logs = self.read_temp_csv("gate_logs.csv")
        self.assertTrue(len(logs) >= 1)
        last_log = logs[-1]
        self.assertEqual(last_log["capturedPlate"], "ABC123")
        self.assertEqual(last_log["decision"], "Pending Guard Review")
        self.assertEqual(last_log["flaggedForReview"], "1")


if __name__ == "__main__":
    unittest.main(verbosity=2)
