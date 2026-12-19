# Mysuru Express — Swiggy & Zomato Order Bridge (Chrome Extension)

Zero-monthly-cost Chrome Extension (`₹0/mo`) that watches logged-in **Swiggy Partner** and **Zomato Partner** tabs on the restaurant's Windows 10 Counter PC and pushes new incoming orders straight into Firebase RTDB (`orders/delivery/mysuru-express`).

Within 1–2 seconds:
- Orders appear in **Swiggy / Zomato Order Hub** (`?view=delivery`)
- Counter POS automatically prints the KOT/slip on the **same Counter EPSON printer** (when **Online Print: ON** is active)
- Revenue updates in **Reports** and **Statement** (`Swiggy` & `Zomato` cards)

## Install on Counter PC Chrome (2 Minutes)
1. Copy the `mysuru-express-bridge` folder onto the Windows 10 Counter PC (for example `C:\MysuruExpressBridge`).
2. Open **Google Chrome** and type `chrome://extensions` in the address bar.
3. Turn **ON** **Developer mode** (top-right toggle).
4. Click **Load unpacked** → select the `mysuru-express-bridge` folder.
5. Open **Swiggy Partner** and **Zomato Partner** in two Chrome tabs, log in normally, and pin both tabs.

## Quick End-to-End Test
Click the **Mysuru Express Bridge** puzzle icon in Chrome → click **Test Swiggy Print** (or **Test Zomato Print**). It sends a ₹1 test slip straight through Firebase → Counter POS → EPSON Printer + Reports.
