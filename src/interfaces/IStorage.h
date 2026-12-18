#ifndef ISTORAGE_H
#define ISTORAGE_H

class IStorage {
public:
    virtual ~IStorage() = default;
    virtual void loadAll() = 0;
    virtual void saveAll() const = 0;
};

#endif
