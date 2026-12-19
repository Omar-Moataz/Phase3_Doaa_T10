@echo off
echo Compiling Smart Campus Parking Management System (C++17)...
g++ -std=c++17 -Wall -Wextra -static -Isrc src/main.cpp src/model/*.cpp src/service/*.cpp src/storage/*.cpp src/view/*.cpp src/controller/*.cpp -o scpms.exe
if %errorlevel% neq 0 (
    echo Build FAILED!
    exit /b %errorlevel%
)
echo Build SUCCEEDED! Run scpms.exe to start the application.
