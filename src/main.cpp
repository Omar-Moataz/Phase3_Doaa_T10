#include "interfaces/IStorage.h"
#include "interfaces/IPaymentMethod.h"
#include "storage/DataStore.h"
#include "service/CardPayment.h"
#include "view/ConsoleView.h"
#include "controller/GateEnforcementController.h"
#include "controller/PermitController.h"

using namespace std;

int main() {
    // Concrete dependencies wired once here and injected via interfaces (DIP)
    DataStore dataStore("data");
    IStorage* storage = &dataStore;
    storage->loadAll();

    CardPayment cardPayment;
    IPaymentMethod* paymentMethod = &cardPayment;

    ConsoleView view;
    GateEnforcementController gateController(dataStore, storage, paymentMethod, view);
    PermitController permitController(dataStore, storage, paymentMethod, view, gateController);

    permitController.run();

    return 0;
}
