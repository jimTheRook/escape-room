# Node-RED flows

Import [`escape-room.json`](./escape-room.json) into Node-RED and deploy it. The flow uses core HTTP In, Function, and HTTP Response nodes; it does not require an extra dashboard palette package.

Serve the sibling `public/` directory as the Node-RED static root and the workspace `media/` directory at `/media`, following the `httpStatic` example in [`../setup/README.md`](../setup/README.md). Then open `/console.html` and `/room.html`. Both pages use native JavaScript modules under `public/console/` and `public/room/`; no build step is required.

## HTTP API

The flow exposes:

- `GET /api/state` — current timer and hint, recent hint history, active room scene, latest room-media command, and playback status.
- `GET /api/media` — supported audio/video/image filenames found in the workspace media folders.
- `POST /api/control` — JSON game/media control command.
- Room clients report playback status and progress through the `mediaStatus` control action; the console displays the room player's elapsed time and completion state.
- `GET /api/signals?client=room|command` — drain short-lived WebRTC messages for a browser role.
- `POST /api/signals` — relay a validated WebRTC signaling message to the other role.

Control request examples:

```json
{"action":"start"}
{"action":"pause"}
{"action":"resume"}
{"action":"reset"}
{"action":"setDuration","seconds":2700}
{"action":"hint","text":"Look beneath the old map.","soundEffect":"elf-singing.mp3"}
{"action":"clearHint"}
{"action":"setScene","name":"Workshop","filename":"Magical North Pole Elf Factory.png"}
{"action":"storyVideo","moment":"intro","filename":"intro.mp4"}
{"action":"storyVideo","moment":"success","filename":"success.mp4"}
{"action":"storyVideo","moment":"failure","filename":"failure.mp4"}
{"action":"play","type":"sfx","filename":"door-open.mp3"}
{"action":"play","type":"music","filename":"tension-loop.mp3"}
{"action":"play","type":"video","filename":"intro.mp4"}
{"action":"pauseMedia"}
{"action":"resumeMedia"}
{"action":"seekMedia","seconds":30}
{"action":"stopMedia"}
```

Duration is restricted to 60–14,400 seconds. Setting the duration replaces the remaining time; a running timer continues counting down, and a paused timer remains paused. The configured duration is also used when resetting the game. `filename` must be a single filename, not a path. Audio is selected from `media/audio/sfx/` or `media/audio/music/`; video is selected from `media/video/`; backgrounds are selected from `media/images/`. The picker lists MP3, WAV, OGG, and M4A audio files, MP4, WebM, and OGV video files, and PNG, JPG/JPEG, WebP, and GIF images. The optional `soundEffect` plays from `media/audio/sfx/` each time a hint is sent. Room Media supports pause, resume, seeking, and stop while the room client is connected.

The **Story & room scenes** console section assigns videos to the intro, success, and failure actions and lets the manager create named background scenes. Story videos play full-screen on the room display and return to the scene when finished. The intro does not start the timer; success and failure are explicit manager actions that stop the timer and set the outcome. Timer expiry alone does not choose an ending. `setScene` changes the shared room background immediately.

Video assignments and saved scene presets are stored in the manager console browser's local storage; they are not shared with other browsers. The active scene and game outcome are held in Node-RED's in-memory state, so they reset when Node-RED restarts. Add files to the media folders and use **Refresh file list** before assigning them.

The media catalog requires `fs`, `path`, and `escapeRoomMediaPath` in Node-RED's `functionGlobalContext`; see the setup guide. It scans only the configured media subfolders and returns safe basenames, never filesystem paths.

The room displays only the latest hint. Sending a new hint replaces and clears the previous one; the console marks which recent hint is currently on the room screen. Up to 50 sent hints are retained in the in-memory state for the console history.

The library includes a built-in, read-only `Workshop Banter` folder with original lighthearted encouragement and teasing. Custom saved hints are stored in the browser's local storage on the command console, so they remain available after a reload but are not shared with other browsers or profiles. Organize custom hints by entering a folder/type when adding one; existing saved hints are assigned to `General`. Select a folder/type, choose a hint, and use **Send selected hint** in the library. The hint sound is set in the Hint settings panel and applies to both one-off and library hints; the same panel can clear the active room hint.

Signaling endpoints are implementation details used by the room and console pages. Queued messages expire after two minutes, are limited in size, and are held in memory only. They contain connection setup messages, not the live media stream.
