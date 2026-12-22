"""Select a single active Wi-Fi or Android tether adapter on Windows."""
from ipaddress import IPv4Address
import subprocess
import time

QUERY = r"""
foreach ($adapter in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($adapter.OperationalStatus -ne 'Up') { continue }
    if ($adapter.Description -match 'Microsoft Wi-Fi Direct Virtual Adapter|Microsoft Hosted Network Virtual Adapter') { $kind = 'hotspot' }
    elseif ($adapter.NetworkInterfaceType -eq 'Wireless80211') { $kind = 'wifi' }
    elseif ($adapter.Description -match 'RNDIS|Remote NDIS|Remote Network Driver Interface|USB.*(NCM|Tether)|CDC.*NCM|Android.*Ethernet|Mobile.*NCM') { $kind = 'usb' }
    else { continue }
    foreach ($entry in $adapter.GetIPProperties().UnicastAddresses) {
        if ($entry.Address.AddressFamily -eq 'InterNetwork') {
            "$kind $($entry.Address.IPAddressToString)"
        }
    }
}
"""


def addresses(mode):
    result = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive",
                             "-Command", QUERY], capture_output=True, text=True,
                            timeout=12, check=True, creationflags=subprocess.CREATE_NO_WINDOW)
    for line in result.stdout.splitlines():
        kind, value = line.split()
        ip = IPv4Address(value)
        if kind == mode and not (ip.is_unspecified or ip.is_loopback or ip.is_link_local or ip.is_multicast):
            yield str(ip)


def wait(mode):
    if mode == "hotspot":
        print("Turn on Windows Mobile hotspot. Share over Wi-Fi and choose 2.4 GHz.")
        print("Connect the phone to that hotspot and keep this window open.")
    elif mode == "usb":
        print("Connect a USB data cable and enable USB tethering on Android.")
    else:
        print("Connect the laptop and phone to the same trusted Wi-Fi.")
    print("Waiting for the selected network. Ctrl+C cancels.", flush=True)
    while True:
        host = next(addresses(mode), None)
        if host:
            return host
        time.sleep(3)
