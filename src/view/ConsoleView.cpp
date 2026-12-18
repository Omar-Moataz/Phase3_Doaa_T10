#include "ConsoleView.h"

#include <iomanip>
#include <iostream>
#include <sstream>

using namespace std;

void ConsoleView::showHeader(const string& title) const {
    cout << "\n============================================================\n";
    cout << "  " << title << "\n";
    cout << "============================================================\n";
}

void ConsoleView::showMessage(const string& msg) const {
    cout << "  " << msg << "\n";
}

void ConsoleView::showError(const string& err) const {
    cout << "  [ERROR] " << err << "\n";
}

void ConsoleView::showNotification(const string& recipient, const string& message) const {
    cout << "  [NOTIFICATION -> " << recipient << "] " << message << "\n";
}

void ConsoleView::showDivider() const {
    cout << "------------------------------------------------------------\n";
}

string ConsoleView::formatMoney(double amount) const {
    ostringstream oss;
    oss << fixed << setprecision(2) << amount << " EGP";
    return oss.str();
}

int ConsoleView::promptMenuChoice(const string& title, const string options[], int optionCount) const {
    showHeader(title);
    for (int i = 0; i < optionCount; i++) {
        cout << "  " << (i + 1) << ". " << options[i] << "\n";
    }
    cout << "  0. Back / Logout\n";
    showDivider();
    return promptInt("Select an option");
}

string ConsoleView::promptString(const string& label) const {
    cout << "  " << label << ": ";
    string input;
    getline(cin, input);
    return input;
}

int ConsoleView::promptInt(const string& label) const {
    while (true) {
        cout << "  " << label << ": ";
        string line;
        if (!getline(cin, line)) return 0;
        stringstream ss(line);
        int value = 0;
        if (ss >> value) return value;
        showError("Please enter a valid integer.");
    }
}

double ConsoleView::promptDouble(const string& label) const {
    while (true) {
        cout << "  " << label << ": ";
        string line;
        if (!getline(cin, line)) return 0;
        stringstream ss(line);
        double value = 0.0;
        if (ss >> value) return value;
        showError("Please enter a valid number.");
    }
}

bool ConsoleView::promptYesNo(const string& label) const {
    while (true) {
        string ans = promptString(label + " (y/n)");
        if (ans == "y" || ans == "Y" || ans == "yes" || ans == "YES") return true;
        if (ans == "n" || ans == "N" || ans == "no" || ans == "NO") return false;
        showError("Please enter 'y' or 'n'.");
    }
}
