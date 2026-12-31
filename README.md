# At-home escape room

A Node-RED-powered control system for running an at-home escape room. The project includes a manager console, a room display, a shared countdown timer, hints, scene and video controls, and a live camera/microphone link between two browsers.

The starter story is set in a North Pole toy factory on Christmas Eve. Players are elves trying to escape with the final presents before Santa's sleigh departs. See [`story/README.md`](./story/README.md) for the canonical story and creative direction.

## What it includes

- **Command console:** Start, pause, reset, and configure the game timer; send and manage hints; configure an ordered story and room-scene carousel; and play media in the room.
- **Room display:** Shows the countdown and current hint, plays room media, and lets the room operator configure the camera, microphone, and sound.
- **Live room stream:** The browsers exchange connection setup messages through Node-RED, then stream camera and microphone media directly between each other using WebRTC.
- **Node-RED flow:** Serves the browser clients, manages game state, and exposes the API used by both pages.
- **Media and story references:** Includes organized audio, video, and image folders along with setup and story documentation.

Game state and signaling queues are held in memory and reset when Node-RED restarts. Saved hint-library entries, story-asset assignments, and scene presets are stored in the command browser's local storage. The camera/microphone stream is peer-to-peer and is not recorded.

## Repository layout

| Path | Purpose |
| --- | --- |
| [`flows/`](./flows/) | Importable Node-RED flow and browser clients |
| [`flows/public/console.html`](./flows/public/console.html) | Manager console |
| [`flows/public/room.html`](./flows/public/room.html) | Room display and settings |
| [`media/`](./media/) | Room audio, video, and image assets |
| [`setup/README.md`](./setup/README.md) | Node-RED installation, network, HTTPS, and operating instructions |
| [`story/README.md`](./story/README.md) | Canonical story, player goals, and creative guidance |

## Getting started

1. Install and configure Node-RED on the computer that will host the console and media.
2. Configure Node-RED to serve `flows/public/` at `/` and `media/` at `/media`, as described in the [setup guide](./setup/README.md).
3. Import [`flows/escape-room.json`](./flows/escape-room.json) into Node-RED and deploy it.
4. Open `/console.html` on the command computer and `/room.html` on the room computer.
5. To use the room computer's camera and microphone, serve the pages over HTTPS and allow browser access to those devices.

The intended arrangement is two computers on the same trusted private Wi-Fi network. The starter WebRTC configuration uses host ICE candidates, so the network must allow the computers to communicate directly. Do not expose Node-RED or the room stream to the public internet; review the networking and access-control guidance in the [setup guide](./setup/README.md) before use.

## Working with the project

The browser clients use native JavaScript modules and do not require a build step. The [flow documentation](./flows/README.md) describes the API, timer behavior, media controls, scenes, hints, and signaling. Put permitted media files in the folders described in [`media/README.md`](./media/README.md), then use **Refresh file list** in the console.

Keep the story and future clues, announcements, and visuals consistent with the [story reference](./story/README.md). Only add media that you have permission to use.
