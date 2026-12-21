import json
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import unittest


class TestSCPMSAcceptance(unittest.TestCase):
    """
    Phase 3 Automated Acceptance Test Suite (+10 Bonus)
    Uses only the Python standard library and headless Microsoft Edge/Chrome
    to execute all 18 Section 10 Acceptance Tests (AT-01 through AT-18) plus
    an OOP Abstraction & Offline Zero-CORS architecture check directly against
    scpms.html in an isolated temporary browser profile.

    Run with:
        python -m unittest discover -s tests -v
    """

    PROJECT_ROOT = pathlib.Path(__file__).resolve().parent.parent
    HTML_PATH = PROJECT_ROOT / "scpms.html"

    @classmethod
    def _find_browser(cls):
        candidates = [
            shutil.which("msedge"),
            shutil.which("chrome"),
            shutil.which("chromium"),
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        ]
        for path in candidates:
            if path and os.path.exists(path):
                return path
        return None

    @classmethod
    def setUpClass(cls):
        if not cls.HTML_PATH.exists():
            raise unittest.SkipTest(f"scpms.html not found at {cls.HTML_PATH}")

        browser = cls._find_browser()
        if not browser:
            raise RuntimeError(
                "Microsoft Edge or Google Chrome is required to execute headless Web acceptance tests."
            )

        cls.temp_profile = tempfile.mkdtemp(prefix="scpms_edge_")
        uri = cls.HTML_PATH.as_uri() + "?autorun_tests=1"
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            f"--user-data-dir={cls.temp_profile}",
            "--dump-dom",
            uri,
        ]
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
        )
        if proc.returncode != 0:
            raise RuntimeError(
                f"Headless browser exited with code {proc.returncode}. stderr: {proc.stderr[:500]}"
            )

        match = re.search(
            r'<script[^>]*id="scpms-test-report"[^>]*>(.*?)</script>',
            proc.stdout,
            re.DOTALL,
        )
        if not match:
            raise RuntimeError(
                "Could not find <script id='scpms-test-report'> in dumped DOM. "
                "Verify js/app.js runs runAutomatedTestReport() on ?autorun_tests=1."
            )

        cls.report = json.loads(match.group(1).strip())
        cls.results_by_id = {r["id"]: r for r in cls.report.get("results", [])}

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "temp_profile") and os.path.isdir(cls.temp_profile):
            shutil.rmtree(cls.temp_profile, ignore_errors=True)

    def assert_acceptance_passed(self, test_id, expected_fr):
        self.assertIn(test_id, self.results_by_id, f"Missing test result for {test_id}")
        result = self.results_by_id[test_id]
        self.assertEqual(result.get("fr"), expected_fr, f"{test_id} FR mismatch")
        self.assertTrue(
            result.get("passed") is True,
            f"{test_id} ({expected_fr}) failed: {result.get('actual')}",
        )

    # ------------------------------------------------------------------
    # Section 10 Acceptance Test Cases (AT-01 through AT-18)
    # ------------------------------------------------------------------
    def test_AT01_active_member_sso_login(self):
        self.assert_acceptance_passed("AT-01", "FR01")

    def test_AT02_inactive_account_denied(self):
        self.assert_acceptance_passed("AT-02", "FR01")

    def test_AT03_visitor_one_time_token_and_reuse_block(self):
        self.assert_acceptance_passed("AT-03", "FR01")

    def test_AT04_new_student_vehicle_approval_and_permit_issuance(self):
        self.assert_acceptance_passed("AT-04", "FR02")

    def test_AT05_staff_host_sponsored_visitor_pass(self):
        self.assert_acceptance_passed("AT-05", "FR03")

    def test_AT06_visitor_self_reg_paid_qr_pass(self):
        self.assert_acceptance_passed("AT-06", "FR03")

    def test_AT07_live_occupancy_entry_and_exit(self):
        self.assert_acceptance_passed("AT-07", "FR04")

    def test_AT08_automated_gate_entry_valid_permit(self):
        self.assert_acceptance_passed("AT-08", "FR05")

    def test_AT09_unauthorized_vehicle_denied_gate_entry(self):
        self.assert_acceptance_passed("AT-09", "FR05")

    def test_AT10_low_confidence_anpr_manual_guard_fallback(self):
        self.assert_acceptance_passed("AT-10", "FR06")

    def test_AT11_officer_plate_check_and_mandatory_photo_citation(self):
        self.assert_acceptance_passed("AT-11", "FR07")

    def test_AT12_appeal_submission_and_duplicate_block(self):
        self.assert_acceptance_passed("AT-12", "FR08")

    def test_AT13_supervisor_appeal_adjudication_reduce_fine(self):
        self.assert_acceptance_passed("AT-13", "FR09")

    def test_AT14_hosted_payment_and_zero_card_storage(self):
        self.assert_acceptance_passed("AT-14", "FR10")

    def test_AT15_finance_refund_and_financial_csv_report(self):
        self.assert_acceptance_passed("AT-15", "FR10")

    def test_AT16_admin_policy_and_capacity_configuration(self):
        self.assert_acceptance_passed("AT-16", "FR11")

    def test_AT17_consolidated_campus_occupancy_csv_report(self):
        self.assert_acceptance_passed("AT-17", "FR11")

    def test_AT18_automated_notifications_all_four_events(self):
        self.assert_acceptance_passed("AT-18", "FR12")

    # ------------------------------------------------------------------
    # OOP Abstraction & Offline Zero-CORS Architecture Verification
    # ------------------------------------------------------------------
    def test_19_oop_abstraction_and_offline_zero_cors_rules(self):
        self.assertEqual(self.report.get("passed"), 18, "Expected all 18 JS acceptance tests to pass")
        self.assertEqual(self.report.get("failed"), 0, "Expected 0 failed JS acceptance tests")

        oop = self.report.get("oopChecks", {})
        self.assertTrue(oop.get("userAbstract"), "User must throw when instantiated directly")
        self.assertTrue(oop.get("accessPassAbstract"), "AccessPass must throw when instantiated directly")
        self.assertTrue(oop.get("iStorageAbstract"), "IStorage must throw when instantiated directly")
        self.assertTrue(oop.get("iPaymentMethodAbstract"), "IPaymentMethod must throw when instantiated directly")

        js_files = sorted((self.PROJECT_ROOT / "js").rglob("*.js"))
        self.assertEqual(len(js_files), 40, f"Expected 40 modular JS files, found {len(js_files)}")

        forbidden = re.compile(r'type="module"|\bimport\s+|\bexport\s+')
        for target in [self.HTML_PATH] + js_files:
            content = target.read_text(encoding="utf-8")
            self.assertIsNone(
                forbidden.search(content),
                f"Forbidden ES module / CORS syntax found in {target.relative_to(self.PROJECT_ROOT)}",
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
