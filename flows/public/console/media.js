export function createMediaController({ request, control, refreshState, showMessage, hints, scenes }) {
  const mediaType = document.querySelector("#mediaType");
  const mediaFilename = document.querySelector("#mediaFilename");
  const playMediaButton = document.querySelector("#playMedia");
  const pauseMediaButton = document.querySelector("#pauseMedia");
  const stopMediaButton = document.querySelector("#stopMedia");
  const mediaPlaybackStatus = document.querySelector("#mediaPlaybackStatus");
  const mediaTimeline = document.querySelector("#mediaTimeline");
  const mediaTime = document.querySelector("#mediaTime");
  let mediaCatalog = null;
  let currentMediaPlayback = null;
  let currentMediaCommand = null;
  let mediaTimelineSeeking = false;

  function formatTime(seconds) {
    const wholeSeconds = Math.floor(seconds);
    const mins = Math.floor(wholeSeconds / 60);
    return `${String(mins).padStart(2, "0")}:${String(wholeSeconds % 60).padStart(2, "0")}`;
  }

  function renderMediaOptions() {
    const files = mediaCatalog && mediaCatalog[mediaType.value] ? mediaCatalog[mediaType.value] : [];
    mediaFilename.replaceChildren();
    mediaFilename.append(new Option(files.length ? "Choose a file..." : "No supported files found", ""));
    for (const filename of files) mediaFilename.append(new Option(filename, filename));
    mediaFilename.disabled = files.length === 0;
    playMediaButton.disabled = files.length === 0 || mediaFilename.value === "";
  }

  function renderMediaPlayback(playback, command) {
    currentMediaPlayback = playback;
    currentMediaCommand = command;
    const isCurrentPlayback = Boolean(playback && command && playback.commandId === command.id);
    const isStoryVideo = playback?.presentation === "story" || command?.presentation === "story";
    if (!command) {
      mediaPlaybackStatus.textContent = "No room media has played yet.";
      mediaTimeline.max = "0";
      mediaTimeline.disabled = true;
      mediaTime.textContent = "00:00 / 00:00";
      pauseMediaButton.disabled = true;
      stopMediaButton.disabled = true;
    } else if (!isCurrentPlayback) {
      mediaPlaybackStatus.textContent = command.action === "stop"
        ? "Room media stopped."
        : ["pause", "resume", "seek"].includes(command.action)
          ? "Updating room playback…"
          : `Waiting for the room player to start ${command.filename}…`;
      const duration = playback && playback.type === command.type ? Number(playback.duration) || 0 : 0;
      const requestedTime = command.action === "seek"
        ? Number(command.seconds) || 0
        : Number(playback?.currentTime) || 0;
      const currentTime = playback?.type === "music" && duration > 0
        ? requestedTime % duration
        : Math.min(requestedTime, duration);
      mediaTimeline.max = String(duration);
      if (!mediaTimelineSeeking) {
        mediaTimeline.value = String(currentTime);
        mediaTime.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
      }
      mediaTimeline.disabled = true;
      pauseMediaButton.disabled = true;
      stopMediaButton.disabled = isStoryVideo || command.action === "stop";
    } else {
      const statusLabels = {
        pending: "Loading",
        playing: "Playing",
        looping: "Looping",
        paused: "Paused",
        stopping: "Fading out",
        finished: "Finished",
        stopped: "Stopped",
        error: "Could not play"
      };
      const label = playback.stale
        ? `No recent room update (last status: ${statusLabels[playback.status] || "unknown"})`
        : (statusLabels[playback.status] || "Room player status unavailable");
      const filename = playback.filename || command.filename || "Room media";
      const duration = Number(playback.duration) || 0;
      const rawTime = Number(playback.currentTime) || 0;
      const currentTime = playback.type === "music" && duration > 0
        ? rawTime % duration
        : Math.min(rawTime, duration);
      mediaTimeline.max = String(duration);
      if (!mediaTimelineSeeking) {
        mediaTimeline.value = String(currentTime);
        mediaTime.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
      }
      mediaTimeline.disabled = isStoryVideo || duration === 0 || !["playing", "looping", "paused"].includes(playback.status);
      mediaPlaybackStatus.textContent = isStoryVideo
        ? `Story carousel video ${label.toLowerCase()}: ${filename}. Use its carousel card to pause or resume.`
        : `${label}: ${filename}`;
      pauseMediaButton.disabled = isStoryVideo || !["playing", "looping"].includes(playback.status);
      stopMediaButton.disabled = isStoryVideo || ["stopping", "stopped", "finished", "error"].includes(playback.status);
    }

    const canResume = isCurrentPlayback
      && !isStoryVideo
      && playback.status === "paused"
      && playback.filename === mediaFilename.value
      && playback.type === mediaType.value;
    playMediaButton.disabled = !mediaFilename.value || mediaFilename.disabled;
    playMediaButton.setAttribute("aria-label", canResume ? "Resume room media" : "Play in room");
    playMediaButton.title = canResume ? "Resume room media" : "Play in room";
  }

  async function loadMediaCatalog() {
    const refreshButton = document.querySelector("#refreshMedia");
    refreshButton.disabled = true;
    hints.setSoundEffectsLoading();
    try {
      mediaCatalog = await request("/api/media");
      hints.setSoundEffects(mediaCatalog.sfx);
      scenes.setCatalog(mediaCatalog);
      renderMediaOptions();
    } catch (error) {
      mediaCatalog = null;
      mediaFilename.replaceChildren(new Option("Media list unavailable", ""));
      mediaFilename.disabled = true;
      playMediaButton.disabled = true;
      hints.setSoundEffectsError(error);
      showMessage(`Media list unavailable: ${error.message}`);
    } finally {
      refreshButton.disabled = false;
    }
  }

  document.querySelector("#mediaForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const resumesCurrent = currentMediaPlayback
        && currentMediaCommand
        && currentMediaPlayback.commandId === currentMediaCommand.id
        && currentMediaPlayback.presentation !== "story"
        && currentMediaPlayback.status === "paused"
        && currentMediaPlayback.filename === mediaFilename.value
        && currentMediaPlayback.type === mediaType.value;
      await control(resumesCurrent
        ? { action: "resumeMedia" }
        : { action: "play", type: mediaType.value, filename: mediaFilename.value });
    } catch (error) {
      showMessage(error.message);
    }
  });

  mediaType.addEventListener("change", () => {
    renderMediaOptions();
    renderMediaPlayback(currentMediaPlayback, currentMediaCommand);
  });
  mediaFilename.addEventListener("change", () => {
    playMediaButton.disabled = mediaFilename.value === "";
    renderMediaPlayback(currentMediaPlayback, currentMediaCommand);
  });
  document.querySelector("#refreshMedia").addEventListener("click", loadMediaCatalog);

  pauseMediaButton.addEventListener("click", async () => {
    try {
      await control({ action: "pauseMedia" });
    } catch (error) {
      showMessage(error.message);
    }
  });

  stopMediaButton.addEventListener("click", async () => {
    try {
      await control({ action: "stopMedia" });
    } catch (error) {
      showMessage(error.message);
    }
  });

  mediaTimeline.addEventListener("input", () => {
    mediaTimelineSeeking = true;
    const duration = Number(mediaTimeline.max);
    mediaTime.textContent = `${formatTime(Number(mediaTimeline.value))} / ${formatTime(duration)}`;
  });
  mediaTimeline.addEventListener("change", async () => {
    const seconds = Number(mediaTimeline.value);
    mediaTimelineSeeking = false;
    try {
      await control({ action: "seekMedia", seconds });
    } catch (error) {
      showMessage(error.message);
      await refreshState();
    }
  });

  return {
    loadCatalog: loadMediaCatalog,
    render: renderMediaPlayback
  };
}
