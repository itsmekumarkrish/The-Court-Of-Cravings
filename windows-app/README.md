# Mysuru Express Windows Desktop Apps (Cashier & Owner)

Builds **two standalone Windows `.exe` apps** from the shared Electron shell:

1. **Mysuru Express Cashier** (`dist/cashier/`)
   - `Mysuru-Express-Cashier-Setup-1.0.0.exe` & `Mysuru-Express-Cashier-Portable-1.0.0.exe`
   - Opens straight into **Counter POS (`?view=pos`)** with Cashier-only switching to **Standalone Kitchen View**, plus Web Serial / Bluetooth thermal printer port selection for **Seznik Veer**.
2. **Mysuru Express Owner** (`dist/owner/`)
   - `Mysuru-Express-Owner-Setup-1.0.0.exe` & `Mysuru-Express-Owner-Portable-1.0.0.exe`
   - Opens straight into **Admin Reports (`?view=reports`)** with access to Statement, Menu Manager, Profile, Kitchen, Counter POS, and Company Master HQ.

## Building via GitHub Actions
- Push to GitHub or trigger **Actions → Build Mysuru Express Windows EXEs → Run workflow**.
- Download the `mysuru-express-windows-exes` artifact containing both `cashier/` and `owner/` installers & portable `.exe` files.
