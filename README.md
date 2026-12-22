# Companion on Windows and Android

With Python 3.9+ on PATH, run `python -m pip install -r requirements.txt` once in this folder. Double-click start.cmd. Choose one connection per run.

1. Shared Wi-Fi. Connect both devices to the same trusted network and press 1. Guest networks may block device-to-device connections.
2. Laptop Wi-Fi hotspot. In Windows Settings > Network & internet > Mobile hotspot, choose Share over Wi-Fi. Edit the network properties to select 2.4 GHz when available. Use a private password. Enable the hotspot and connect the phone to its Wi-Fi name. Press 2 in start.cmd or run start-hotspot.cmd. The launcher waits for the virtual adapter and prints its own URL and pairing code. The router address will not work on this link. Hotspot sharing can also share the laptop's internet connection. Availability depends on the adapter and driver.

Optional USB cable (start-usb.cmd only). Connect the unlocked Android phone with a data cable and run start-usb.cmd. Search Android Settings for USB tethering and enable it. The launcher waits for a Windows RNDIS or NCM network adapter. Charging alone and file transfer do not create a network. USB debugging is unnecessary. Tethering may share mobile data with Windows.

Open the printed address in Chrome on Android. Enter the six-digit code from the launcher once. Each successful pairing rotates the code. The browser remembers the connection for up to one year at the same address. To revoke access, stop the server, delete %LOCALAPPDATA%\Companion\phone.key and restart. Local HTTP is unencrypted. If Windows Firewall blocks access, scope any inbound allowance to the selected interface, phone address and TCP port 8765.

Keep the laptop awake and console open. Press Ctrl+C before switching modes, then restart and use the new link. If the address changes, relaunch. The server never falls back to another network. Browser storage including the focus timer is specific to the address.

The backend serves an explicit list of files and GET /api/status. web/app.js handles connectivity and fullscreen. web/eyes.js controls blinking and gaze independently.

## Now playing

Refresh the phone page after updates. Play music in the Spotify desktop app or a YouTube video in Chrome or Edge on this PC. Windows media controls must be enabled. Keep the playing YouTube tab selected briefly so its window title can be matched to Windows playback metadata. Background playback stays identified until the title changes or playback pauses. If nothing appears, select the YouTube tab again.

Windows PowerShell runs media.ps1 through media.py every session. The phone shows one active item, updated within about four seconds. Paired devices can see the current title, artist or channel and source. Paused sessions and unidentified browser media are excluded. No account tokens or playback history are stored.

## Playback control

Tap the recessed button below the eyes to pause or resume. A dim button means no identified session is available. Paused titles stay hidden. Anyone paired on the selected network can operate the button. Only use it with trusted devices.
Previous and next are enabled when the selected Windows media session supports them. The progress bar is read-only and appears when Windows provides a duration. The clock uses the display device time.

## Task completion banner

Refresh the phone once and keep the companion open and awake. The Python server watches new local Codex task events across chats. It skips existing records on startup. The private link carries completion time, freshness, an event counter and flags for work in progress and failed or interrupted tasks. No chat text, titles or identifiers are sent. The banner lasts 18 seconds and can be tapped to dismiss in either view. This depends on the local session format. It does not watch chatgpt.com browser tabs, remote-only tasks, or deliver lock-screen push notifications.

## MUSIC-01 | Spotify edge selector

One-time setup on the Windows laptop

1. With a Premium account, open https://developer.spotify.com/dashboard and create an app for personal use. A suggested name is Desktop Companion. Choose Web API if prompted. Register this exact redirect URI, without a trailing slash.

       http://127.0.0.1:8766/callback

2. Copy the public Client ID from the app settings. Double-click connect-spotify.cmd in this folder, paste the ID and press Enter. Never paste a client secret or password. Approve the requested top tracks and playback permissions in the browser on the laptop. This optional feature uses pywin32 for Windows user encryption. If missing, run python -m pip install pywin32.
3. Sign in to the Spotify desktop app on Windows once. You can then close it. Selecting a song launches the desktop app when closed or when Spotify reports no active device. Allow up to 15 seconds for Windows to confirm playback. Refresh the companion on Android. If the server is stopped, use start.cmd first.

Touch and hold the leftmost 30 pixels of the home screen, away from the corners. Start slightly inside the edge if Android's Back gesture takes over. Drag up for lower ranks or down for higher ranks. Hold near the top or bottom to scroll farther. Release to play the highlighted track on Spotify's active device. A stationary tap shorter than 300 ms does nothing. Swipe inward by a third of the display width (up to 140 pixels) to cancel. Focus mode disables the selector.

Spotify supplies up to 20 playable top tracks for its medium-term range. The PC keeps metadata in memory for 30 minutes. The phone preloads the artwork. A failed connection may leave cached rows available, but playback needs internet. Windows media sessions provide the now-playing display for local playback. If your active Spotify device is elsewhere, the Windows player may not reflect it.

The sign-in uses PKCE and a temporary laptop-only callback. The refresh credential is encrypted for your Windows user at %LOCALAPPDATA%\Companion\spotify.dpapi. To disconnect, remove the app in Spotify account settings, delete that file and refresh the phone. Protect the private companion link. Anyone paired on the network can view top tracks and request playback.

Developer tests use python test_selector.py with Playwright and local Chrome. Tests simulate Spotify traffic and never start music.

## Procedural eyes

When playback is stopped, tap the eyes once for curiosity, twice for hearts, or three times quickly for annoyance. Hold for 600 ms and release for a shy glance. Use the existing media controls, left edge selector and Focus timer as usual. During playback, touch gestures leave the eyes alone. Windows app peak meters select calm capsules, swaying arches or energetic bouncing eyes. The beat is simulated. No microphone or audio recording is used. Browser levels can include other tabs. Without a usable meter the eyes default to swaying arches. For a new PC, install the optional meter with python -m pip install pycaw. Battery reactions depend on browser support and may be unavailable on local HTTP.

The phone renders the eyes locally. motion.js draws matching SVG curves and runs a small spring animation library. emotions.js resolves the current activity, temporary reactions, micro movements and system signals. eyes.js owns the render clock, gestures and battery events. It pauses rendering in hidden tabs. No camera is used.

To tune timings, set window.companionTimings before loading eyes.js. Keys match the defaults in emotions.js in milliseconds. Use botEvent("notification") for a generic notification, botEvent("working", true) for work in progress and botEvent("working", false) when it ends. Local task completion triggers five seconds of happy eyes. A task_failed or turn_aborted record triggers confusion then sadness. The watcher cannot infer a failure from the text of a normal reply.

Run node test_emotions.js for timer and priority checks. Run python -m unittest test_selector test_bot for browser tests in Chrome with Playwright.

## Laptop volume

Drag the right slider up or down on the home screen. It controls Windows master volume on the default playback device and preserves the mute setting. The number shows percent. Changes made on the laptop sync through the regular status check. Focus mode hides the slider. Anyone with the private link on your network can adjust the volume. On a new PC install pycaw with python -m pip install pycaw. The slider hides when no endpoint is available.

## Alcatel cable shortcut

Double-click start-usb.cmd and leave it open. Unlock the phone, plug in a USB data cable and turn on USB tethering in Settings > More > Tethering & portable hotspot. Use the address printed in that window, which differs from the Wi-Fi address. The first connection from this browser at that address needs the new six-digit code. If tethering turns off when you unplug, re-enable it and relaunch if the address changed. The phone can share its mobile data connection with Windows while tethering.
