#!/bin/bash
cd "$(dirname "$0")/.."
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
echo "HablaChat Vivastreet sign-in"
echo "Sign in in the Chrome window. This Terminal stays open."
echo
./venv/bin/python3 -u scripts/vivastreet_signin.py
echo
echo "Done. You can close this Terminal window."
read -r -p "Press Enter to close…"
