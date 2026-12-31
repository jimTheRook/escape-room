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
{"action":"setScene","name":"Waiting","filename":"waiting.png","moment":"intro"}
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

Duration is restricted to 60–14,400 seconds. Setting the duration replaces the remaining time; a running timer continues counting down, and a paused timer remains paused. The **Reset game** button restores the configured duration, clears the active hint and sent-hint history, and returns the room to the first carousel asset. That asset is shown with neutral intro behavior so an ending in the first position cannot immediately finish the reset game; the saved hint library and carousel order are unchanged. `filename` must be a single filename, not a path. Audio is selected from `media/audio/sfx/` or `media/audio/music/`; video is selected from `media/video/`; backgrounds are selected from `media/images/`. The picker lists MP3, WAV, OGG, and M4A audio files, MP4, WebM, and OGV video files, and PNG, JPG/JPEG, WebP, and GIF images. The optional `soundEffect` plays from `media/audio/sfx/` each time a hint is sent. Room Media supports pause, resume, seeking, and stop while the room client is connected.

The **Story & room setup** dialog assigns an image or video to the intro, success, and failure moments and manages room scenes and carousel order in one table. Use the add button to create a room scene or add a video, and select a row to edit its name or asset. Selecting an image displays it as the room background; selecting a video starts it immediately on the room display. Video cards in the console carousel toggle play and pause and show their playback progress. Selecting an assigned success or failure image or video also ends the game with that outcome. Room Media controls are for manually selected media; use a carousel card to pause or resume a story video. The manager can reorder the carousel to put a waiting image before the intro and can optionally enable automatic advance to the next item when a video finishes. Selecting another carousel item starts that asset from the beginning; changing to an image stops an active room video.

Story videos play full-screen on the room display and return to the scene when finished. Intro images and videos do not start the timer; selecting a success or failure image or video from the carousel stops the timer and sets the outcome. Timer expiry alone does not choose an ending. `setScene` changes the shared room background immediately; its optional `moment` field applies the intro or ending behavior to a story image.

Story asset assignments, saved scene presets, carousel contents and order, and the automatic-advance preference are stored in the manager console browser's local storage; they are not shared with other browsers. Older saved story-video and scene settings are migrated into the carousel when it is first opened. The active scene and game outcome are held in Node-RED's in-memory state, so they reset when Node-RED restarts. Add files to the media folders and use **Refresh file list** before assigning them.

The media catalog requires `fs`, `path`, and `escapeRoomMediaPath` in Node-RED's `functionGlobalContext`; see the setup guide. It scans only the configured media subfolders and returns safe basenames, never filesystem paths.

The room displays only the latest hint. Sending a new hint replaces and clears the previous one; the console marks which recent hint is currently on the room screen. Up to 50 sent hints are retained in the in-memory state for the console history until the game is reset.

The library includes a built-in, read-only `Workshop Banter` folder with original lighthearted encouragement and teasing. Custom saved hints are stored in the browser's local storage on the command console, so they remain available after a reload but are not shared with other browsers or profiles. Organize custom hints by entering a folder/type when adding one; existing saved hints are assigned to `General`. Select a folder/type, choose a hint, and use **Send selected hint** in the library. The hint sound is set in the Hint settings panel and applies to both one-off and library hints; the same panel can clear the active room hint.

Signaling endpoints are implementation details used by the room and console pages. Queued messages expire after two minutes, are limited in size, and are held in memory only. They contain connection setup messages, not the live media stream.
