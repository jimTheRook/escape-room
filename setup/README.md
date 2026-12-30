# Escape room setup

This workspace contains a small, LAN-oriented Node-RED starter setup for an at-home escape room. It provides a command console, a room display, game controls, media playback, and a browser-to-browser webcam/audio stream.

## Architecture

```text
Command computer                                      Escape-room laptop
  Node-RED :1880 (or HTTPS)                            Browser: /room.html
  ├── /console.html                                    ├── countdown + hints
  ├── /api/state and /api/control                      ├── sound/music/video playback
  └── /api/signals (short-lived signaling queues)      └── webcam/microphone
           │                                                        │
           └──────── HTTP signaling + direct WebRTC media ─────────┘
```

Node-RED owns the game state and relays WebRTC offer/answer/ICE signaling. The live audio/video itself travels directly between the two browsers over WebRTC; it is not relayed through Node-RED. The intended setup is for the command computer and room laptop to join the same private Wi-Fi network. The starter uses host ICE candidates only, so media can travel directly between the browsers without a cloud media service or TURN server as long as the Wi-Fi allows devices to communicate with each other. Guest Wi-Fi/client isolation or restrictive firewall rules can block this connection.

The state and signaling queues are in memory. A Node-RED restart resets the game and drops pending signaling. Do not expose Node-RED or the camera feed to the public internet.

## Setup steps

1. **Install Node.js and Node-RED on the command computer.** Start Node-RED and open its editor at `http://localhost:1880`.
2. **Configure static files in Node-RED's `settings.js`.**

   1. Find the settings file. When Node-RED starts, its terminal output reports both the **User directory** and **Settings file** paths. The default user directory is usually `~/.node-red` on Linux/macOS or `%USERPROFILE%\.node-red` on Windows; `settings.js` is inside it. If Node-RED is already running as a service, check its startup log or service configuration for the user directory.
   2. Stop Node-RED before editing:
      - If you started it by running `node-red` in a terminal, focus that same terminal and press **Ctrl+C** once. Wait until Node-RED stops and the shell prompt returns. Leave the terminal open; you will use it to start Node-RED again.
      - On Linux, use `sudo systemctl stop nodered.service` only if Node-RED was installed as the standard systemd service. Confirm with `systemctl is-active nodered.service`. If stopping reports **Unit nodered.service not loaded** or the status is **inactive**, that service is not running; skip the service commands. The optional `node-red-stop` command is only available with some installations.
      - On Windows, if Node-RED runs as a service, open **Services** (`services.msc`), find the service used for Node-RED, right-click it, and choose **Stop**. If you launched Node-RED in Command Prompt or PowerShell instead, return to that window and press **Ctrl+C**.
      - If you cannot find the terminal where Node-RED was started, check for a manually launched process with `pgrep -af 'node-red|red.js'`. If it lists a Node-RED process, stop only that process by sending an interrupt to its exact PID: `kill -INT <PID>` (replace `<PID>` with the process ID from the output). If there is no matching process and `http://localhost:1880` does not respond, Node-RED is already stopped.

      Use the same method that started Node-RED; do not force-close its process. Confirm it has stopped before editing `settings.js`.
   3. Make a backup copy of `settings.js`, then open the original in a text editor. It is JavaScript, not JSON. Find the existing `module.exports = {` near the top and its matching closing `};` at the end. Add the following property **inside that object**, before the closing `};`:

   ```js
   httpStatic: [
       { path: "/home/jim/Desktop/GitHub_Apps/escape-room/flows/public", root: "/" },
       { path: "/home/jim/Desktop/GitHub_Apps/escape-room/media", root: "/media" }
   ],
   ```

   These are the current workspace paths. If you move the project, replace them with the new **absolute** paths. On Windows, use forward slashes, for example `"C:/Users/your-name/.../escape-room/media"`. Keep the comma after the array if another setting follows it. If `settings.js` already has an active `httpStatic` property, edit that property instead of adding a second one. Do not replace the rest of the settings file.
   4. Enable the console's media file picker. Find the existing `functionGlobalContext` property in `settings.js` and add these values inside its braces:

      ```js
      functionGlobalContext: {
          fs: require("fs"),
          path: require("path"),
          escapeRoomMediaPath: "/home/jim/Desktop/GitHub_Apps/escape-room/media"
      },
      ```

      If `functionGlobalContext` already has entries, add these to that object rather than creating a second property. Update the media path if you move the workspace. This gives Node-RED Function nodes filesystem access to read the media folders, so only deploy flows you trust and keep the Node-RED editor restricted to you.
   5. Save the file and start Node-RED again using the matching method: run `node-red` in the terminal you stopped, run `sudo systemctl start nodered.service` for the standard Linux systemd service, or choose **Start** for its Windows service in **Services**. Check the startup output or service status for settings-file or syntax errors.
   6. To verify static serving, open `http://localhost:1880/console.html` on the command computer; the room client is at `/room.html`. The controls will report an API error until you import and deploy the flow in the next step. To verify media serving, try opening a known file at `http://localhost:1880/media/audio/sfx/<filename>`; replace `<filename>` with a real file in that folder.
3. **Import the flow.** In the Node-RED editor choose **Menu → Import → select a file**, select [`../flows/escape-room.json`](../flows/escape-room.json), then deploy.
4. **Join both computers to the same private Wi-Fi network.** For Linux Mint as the command computer and Windows 10 as the room laptop:

   1. Connect both computers to the same trusted Wi-Fi name (SSID), not a guest network. On Windows 10, open **Settings → Network & Internet → Wi-Fi → the connected network** and set its network profile to **Private**. Check the router does not have wireless/client/AP isolation enabled.
   2. On Linux Mint, open Terminal and run `ip -4 -brief address`. Find the active wireless interface (often named `wlp...`) and note its IPv4 address, such as `192.168.1.25`. Do not use `127.0.0.1`; that address only means “this computer.” If there are several interfaces, use the address shown for Wi-Fi in **Network Settings**.
   3. Confirm Node-RED is listening for other devices. Run `sudo ss -ltnp | grep ':1880'`. The local address should be `0.0.0.0:1880`, the Linux Wi-Fi address followed by `:1880`, or an IPv6 wildcard. If it shows only `127.0.0.1:1880`, edit the existing `uiHost` setting in Node-RED's `settings.js` to `uiHost: "0.0.0.0",` (or remove a localhost-only override), then restart Node-RED as described above.
   4. On Windows, open **PowerShell** and run `Test-NetConnection -ComputerName <LINUX-IP> -Port 1880`, replacing `<LINUX-IP>` with the address from step 2. `TcpTestSucceeded : True` means Windows can reach Node-RED. If it is false, recheck the Wi-Fi, the listening address, and Linux firewall before continuing.
   5. If Linux Mint's UFW firewall is active, check it with `sudo ufw status verbose`. If it blocks the connection, you can allow just the Windows laptop's address: run `ipconfig` in Windows Command Prompt to find its IPv4 address, then on Linux run `sudo ufw allow from <WINDOWS-IP> to any port 1880 proto tcp`. For a stable rule, reserve that Windows address in the router's DHCP settings. Do not enable a firewall or change router settings blindly; if UFW is inactive, it is not blocking this connection.
   6. Once the port test succeeds, test the static page from the Windows browser at `http://<LINUX-IP>:1880/room.html`. Use the Linux IP (or a trusted hostname), never `localhost`, on the Windows computer. This HTTP check confirms basic reachability only; camera access requires HTTPS as described in the following step.

   Keep this setup on the private Wi-Fi; do not create a router port-forward for Node-RED. Node-RED's `adminAuth` protects the editor, not the custom control API or static pages. If other untrusted devices can join this Wi-Fi, restrict access to port 1880 with a firewall rule or use a separate trusted network.
5. **Enable HTTPS so the room browser can use the camera and microphone.** Browsers require HTTPS for camera/microphone access from another computer. For this two-computer home setup, use `mkcert` to make a certificate trusted by your own computers, then configure Node-RED to use it. Do not set up a reverse proxy as well.

   1. **Make sure the Windows-to-Linux port test from step 4 succeeded.** If `Test-NetConnection` did not report `TcpTestSucceeded : True`, fix that network connection first; HTTPS will not fix a blocked network path.
   2. **Install mkcert on Linux Mint.** In a Linux Mint terminal, run:

      ```sh
      sudo apt install mkcert libnss3-tools
      ```

      Then run `mkcert -install` as your normal Linux user (do not add `sudo`). This creates a local certificate authority and trusts it on Linux Mint. See the [mkcert installation notes](https://github.com/FiloSottile/mkcert#installation) if the package manager cannot find it.
   3. **Create a certificate for the Linux computer's Wi-Fi address.** The current address detected for this computer is `192.168.1.195`; if step 4 shows a different address, substitute that instead. Run:

      ```sh
      mkdir -p /home/jim/.node-red/certs
      chmod 700 /home/jim/.node-red/certs
      mkcert -cert-file /home/jim/.node-red/certs/escape-room.pem \
        -key-file /home/jim/.node-red/certs/escape-room-key.pem \
        192.168.1.195 localhost 127.0.0.1 ::1
      chmod 600 /home/jim/.node-red/certs/escape-room-key.pem
      ```

      Keep `escape-room-key.pem` on the Linux computer; it is the server's private key. If the Wi-Fi address changes later, create a new certificate using the new address.
   4. **Tell Windows 10 to trust the local certificate authority.** On Linux, run `mkcert -CAROOT`; it prints a folder containing `rootCA.pem`. Copy **only `rootCA.pem`** to the Windows computer, for example using a USB drive. Never copy `rootCA-key.pem`—that is the private key for the certificate authority. On Windows, press **Win+R**, enter `certmgr.msc`, and press Enter. In **Trusted Root Certification Authorities → Certificates**, choose **Action → All Tasks → Import**, select `rootCA.pem` (choose **All Files** in the file picker if needed), and complete the import into **Trusted Root Certification Authorities** for the current user. Restart the browser afterward.
   5. **Tell Node-RED to use the certificate.** Stop Node-RED, then open `/home/jim/.node-red/settings.js`. Inside the existing `module.exports = { ... }` object, add this property before its final `};`:

      ```js
      https: {
          key: require("fs").readFileSync("/home/jim/.node-red/certs/escape-room-key.pem"),
          cert: require("fs").readFileSync("/home/jim/.node-red/certs/escape-room.pem")
      },
      ```

      If an active `https` property already exists, edit it rather than adding a duplicate. Keep the comma if another setting follows. Save the file and start Node-RED again. It will now serve HTTPS on port `1880`; use HTTPS, not HTTP.
   6. **Test both computers.** On Linux Mint, open `https://localhost:1880/console.html`. On Windows, open `https://192.168.1.195:1880/room.html` (use the same address you put in the certificate). The browser should show a secure connection without a certificate warning. Then click **Start camera and connect** and allow camera/microphone access. If there is a certificate warning, stop and check that Windows trusts `rootCA.pem` and that the address in the browser matches the one in the certificate; do not bypass the warning.
6. **Put media in the folders under [`../media/`](../media/README.md).** The console lists supported files in the Room Media and Hint Sound menus, and the **Story & room scenes** section assigns videos and background images. Use **Refresh file list** after adding or removing files. Scene presets and story-video assignments are saved in the command console browser; the active scene is shared through Node-RED's in-memory state and resets when Node-RED restarts.
7. **Open the room client** on the escape-room laptop at `https://<command-computer-address>:1880/room.html`. Connect the USB webcam and confirm Windows recognizes it. Click **Start camera and connect**, allow camera/microphone access, choose the USB webcam from the camera selector if it was not selected by default, and click **Enable room sound** when room media should be audible. Use **Stop camera and microphone** to end the stream, and **Disable room sound** to pause room media audio output.
8. **Open the command console** on the command computer at `https://localhost:1880/console.html` (or its trusted LAN HTTPS address). Click **Enable remote audio** to hear the room microphone; click **Disable remote audio** to mute it without disconnecting the video. Use the console to start/pause/reset the timer, change the duration, send hints, assign story videos, apply room scenes, and play or stop room media. Story endings are manager-triggered; time expiring does not automatically play the failure video.
9. **Test before the party.** Verify camera/microphone permissions, remote audio, each media file, timer controls, scene changes, intro and ending videos, and the network path with both computers on the intended Wi-Fi. Keep the browser tabs open and prevent the room laptop from sleeping.

If the browser cannot access the camera, first confirm that the room page is on a trusted HTTPS origin and that the camera is not in use by another application. If the remote video does not connect, confirm both computers are on the same private Wi-Fi and check client-isolation/firewall settings. Host-only ICE is for direct connectivity on the local network; it does not traverse arbitrary NATs.

If Node-RED responds **Cannot GET /console.html**, it has not loaded the static-file setting or is using a different `settings.js`. Stop and restart Node-RED after editing settings, then check its startup output for the **Settings file** path and confirm it is the file you edited. Also confirm that the `httpStatic` paths point to existing project directories.

If the room page reports an HTML/JSON parse error or says Node-RED returned a non-JSON response, the API flow is probably not deployed to the Node-RED instance serving the page. Open the Node-RED editor at `https://localhost:1880/`, import [`../flows/escape-room.json`](../flows/escape-room.json) if needed, and click **Deploy**. Confirm `https://localhost:1880/api/state` displays JSON before reloading the room page. A `404 Cannot GET /api/state` means the API route is not active on that instance.

## Current prototype limits

- Use exactly one room browser tab and one command-console tab. Duplicate tabs poll and drain the same in-memory signaling queues, so they can consume each other's WebRTC messages and prevent the camera stream from connecting.
- Timer, active hint/history, and pending signaling state are not persisted across Node-RED restarts. The categorized saved hint library is stored in the browser's local storage for that console browser and is not shared with other browsers.
- The remote stream is peer-to-peer and is not recorded.
- Console access is intended for a trusted private network. Configure Node-RED authentication and network restrictions for the actual party setup.
- The command computer serves media; the browser must support the file's codec. User interaction may be required to start audio in each browser.
