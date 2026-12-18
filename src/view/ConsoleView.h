#ifndef CONSOLE_VIEW_H
#define CONSOLE_VIEW_H

#include <string>

class ConsoleView {
public:
    void showHeader(const std::string& title) const;
    void showMessage(const std::string& msg) const;
    void showError(const std::string& err) const;
    void showNotification(const std::string& recipient, const std::string& message) const;
    void showDivider() const;

    std::string formatMoney(double amount) const;

    int promptMenuChoice(const std::string& title, const std::string options[], int optionCount) const;
    std::string promptString(const std::string& label) const;
    int promptInt(const std::string& label) const;
    double promptDouble(const std::string& label) const;
    bool promptYesNo(const std::string& label) const;
};

#endif
