export function createRoomMediaController({ request }) {
  const mediaStatus = document.querySelector("#mediaStatus");
  const mediaVideo = document.querySelector("#mediaVideo");
  const enableSoundButton = document.querySelector("#enableSound");
  const disableSoundButton = document.querySelector("#disableSound");
  let lastMediaId = null;
  let audioContext = null;
  const audioGains = new WeakMap();
  const mediaFadeDuration = 2;
  let pendingBuffer = null;
  let musicSource = null;
  let sfxSource = null;
  let videoFadeFrame = null;
  let activePlayback = null;
  let playbackReportPending = false;
  let playbackReportRunning = false;

  function ensureAudioContext() {
    if (!audioContext) {
      audioContext = new AudioContext();
      audioContext.addEventListener("statechange", () => {
        renderSoundControls();
        if (activePlayback && activePlayback.type !== "video" && ["playing", "looping", "paused"].includes(activePlayback.status)) {
          activePlayback.status = audioContext.state === "running"
            ? (activePlayback.type === "music" ? "looping" : "playing")
            : "paused";
          publishPlayback();
        }
      });
    }
    return audioContext;
  }

  function renderSoundControls() {
    const enabled = audioContext?.state === "running";
    enableSoundButton.disabled = enabled;
    disableSoundButton.disabled = !enabled;
  }

  function playbackPosition(playback) {
    if (playback.type === "video") return Math.min(mediaVideo.currentTime || 0, playback.duration);
    if (!audioContext || playback.startedAt === null) return playback.offset || 0;
    const elapsed = (playback.offset || 0) + Math.max(0, audioContext.currentTime - playback.startedAt);
    return playback.type === "music" && playback.duration > 0
      ? elapsed % playback.duration
      : Math.min(elapsed, playback.duration);
  }

  function publishPlayback() {
    if (!activePlayback) return;
    playbackReportPending = true;
    if (playbackReportRunning) return;
    playbackReportRunning = true;
    void (async () => {
      while (playbackReportPending) {
        playbackReportPending = false;
        const playback = activePlayback;
        if (!playback) break;
        const currentTime = playbackPosition(playback);
        try {
          await request("/api/control", {
            method: "POST",
            body: JSON.stringify({
              action: "mediaStatus",
              commandId: playback.commandId,
              status: playback.status,
              currentTime,
              duration: playback.duration
            })
          });
        } catch (error) {
          mediaStatus.textContent = `Could not report playback to the console: ${error.message}`;
        }
      }
      playbackReportRunning = false;
      if (playbackReportPending) publishPlayback();
    })();
  }

  function stopAudioSource(source) {
    if (!source) return;
    const gain = audioGains.get(source);
    if (!gain || !audioContext) {
      try { source.stop(); } catch {}
      return;
    }
    const now = audioContext.currentTime;
    const stopTime = now + mediaFadeDuration;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, stopTime);
    try { source.stop(stopTime); } catch {}
  }

  function releaseAudioSource(source) {
    if (musicSource === source) musicSource = null;
    if (sfxSource === source) sfxSource = null;
  }

  function stopVideo() {
    if (videoFadeFrame !== null) cancelAnimationFrame(videoFadeFrame);
    videoFadeFrame = null;
    mediaVideo.pause();
    mediaVideo.removeAttribute("src");
    mediaVideo.load();
    mediaVideo.volume = 1;
    mediaVideo.style.display = "none";
    mediaVideo.classList.remove("story-video");
    if (activePlayback?.type === "video" && activePlayback.status === "stopping") {
      activePlayback.status = "stopped";
      publishPlayback();
    }
  }

  function fadeVideoOut() {
    if (mediaVideo.paused || mediaVideo.volume === 0) {
      stopVideo();
      return;
    }
    if (videoFadeFrame !== null) cancelAnimationFrame(videoFadeFrame);
    const initialVolume = mediaVideo.volume;
    const startTime = performance.now();
    const fadeFrame = (now) => {
      const progress = Math.min((now - startTime) / (mediaFadeDuration * 1000), 1);
      mediaVideo.volume = initialVolume * (1 - progress);
      if (progress < 1) {
        videoFadeFrame = requestAnimationFrame(fadeFrame);
      } else {
        stopVideo();
      }
    };
    videoFadeFrame = requestAnimationFrame(fadeFrame);
  }

  function stopRoomMedia() {
    const hasAudio = Boolean(musicSource || sfxSource);
    const hasVideoSource = Boolean(mediaVideo.getAttribute("src"));
    const hasVideo = hasVideoSource && !mediaVideo.paused;
    const fadeAudio = hasAudio && audioContext?.state === "running";
    const isFading = fadeAudio || hasVideo;
    if (!activePlayback) {
      activePlayback = { commandId: lastMediaId, type: "", filename: "", duration: 0, currentTime: 0, status: "stopped" };
    }
    activePlayback.commandId = lastMediaId;
    activePlayback.status = isFading ? "stopping" : "stopped";
    publishPlayback();
    if (fadeAudio) {
      stopAudioSource(musicSource);
      stopAudioSource(sfxSource);
    } else {
      stopAudioSourceImmediately(musicSource);
      stopAudioSourceImmediately(sfxSource);
    }
    musicSource = null;
    sfxSource = null;
    pendingBuffer = null;
    if (hasVideo) fadeVideoOut();
    else stopVideo();
    mediaStatus.textContent = isFading ? "Fading out room media." : "Room media stopped.";
  }

  function startAudioBuffer(type, filename, buffer, commandId, offset = 0, existingPlayback = null) {
    const context = ensureAudioContext();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = type === "music";
    source.connect(gain);
    gain.connect(context.destination);
    audioGains.set(source, gain);
    if (type === "music") {
      stopAudioSource(musicSource);
      musicSource = source;
    } else {
      stopAudioSource(sfxSource);
      sfxSource = source;
    }
    const playback = existingPlayback || { commandId, type, filename };
    playback.commandId = commandId;
    playback.type = type;
    playback.filename = filename;
    playback.duration = buffer.duration;
    playback.buffer = buffer;
    playback.offset = offset;
    playback.currentTime = offset;
    playback.startedAt = context.currentTime;
    playback.source = source;
    playback.status = context.state === "running"
      ? (type === "music" ? "looping" : "playing")
      : "paused";
    activePlayback = playback;
    source.addEventListener("ended", () => {
      releaseAudioSource(source);
      if (activePlayback !== playback || playback.source !== source) return;
      playback.currentTime = playbackPosition(playback);
      playback.offset = playback.currentTime;
      playback.source = null;
      playback.startedAt = null;
      playback.status = ["stopping", "stopped"].includes(playback.status) ? "stopped" : "finished";
      publishPlayback();
    });
    source.start(0, offset);
    publishPlayback();
    mediaStatus.textContent = `Playing ${filename}`;
  }

  async function playAudio(type, filename, commandId) {
    const path = type === "music" ? "music" : "sfx";
    const response = await fetch(`/media/audio/${path}/${encodeURIComponent(filename)}`);
    if (!response.ok) throw new Error(`Could not load ${filename} (${response.status})`);
    const buffer = await ensureAudioContext().decodeAudioData(await response.arrayBuffer());
    if (commandId !== lastMediaId) return;
    if (audioContext.state !== "running") {
      pendingBuffer = { type, filename, buffer, commandId };
      activePlayback = { commandId, type, filename, buffer, duration: buffer.duration, currentTime: 0, offset: 0, startedAt: null, status: "pending" };
      publishPlayback();
      mediaStatus.textContent = "Media is ready. Click Enable room sound to play it.";
      return;
    }
    startAudioBuffer(type, filename, buffer, commandId);
  }

  function stopAudioSourceImmediately(source) {
    if (!source) return;
    try { source.stop(); } catch {}
  }

  async function restorePlayback(command, previousPlayback) {
    const offset = command.action === "seek"
      ? command.seconds
      : (command.seconds ?? previousPlayback.currentTime ?? 0);
    if (command.type === "video") {
      stopVideo();
      const metadataReady = new Promise((resolve, reject) => {
        mediaVideo.addEventListener("loadedmetadata", resolve, { once: true });
        mediaVideo.addEventListener("error", () => reject(new Error(`Could not load ${command.filename}`)), { once: true });
      });
      mediaVideo.src = `/media/video/${encodeURIComponent(command.filename)}`;
      mediaVideo.style.display = "block";
      if (command.presentation === "story" || previousPlayback.presentation === "story") {
        mediaVideo.classList.add("story-video");
      }
      await metadataReady;
      if (command.id !== lastMediaId) return;
      const duration = Number.isFinite(mediaVideo.duration) ? mediaVideo.duration : 0;
      const currentTime = Math.min(offset, Math.max(0, duration - 0.01));
      mediaVideo.currentTime = currentTime;
      const playback = {
        commandId: command.id,
        type: "video",
        filename: command.filename,
        duration,
        currentTime,
        offset: currentTime,
        startedAt: null,
        presentation: command.presentation || previousPlayback.presentation || "",
        status: "paused"
      };
      activePlayback = playback;
      if (command.action === "resume" || (command.action === "seek" && command.resume)) {
        await mediaVideo.play();
        if (activePlayback !== playback || command.id !== lastMediaId) return;
        playback.status = "playing";
      } else {
        mediaVideo.pause();
      }
      publishPlayback();
      return;
    }

    const path = command.type === "music" ? "music" : "sfx";
    const response = await fetch(`/media/audio/${path}/${encodeURIComponent(command.filename)}`);
    if (!response.ok) throw new Error(`Could not load ${command.filename} (${response.status})`);
    const buffer = await ensureAudioContext().decodeAudioData(await response.arrayBuffer());
    if (command.id !== lastMediaId) return;
    const currentTime = command.type === "music" && buffer.duration > 0
      ? offset % buffer.duration
      : Math.min(offset, Math.max(0, buffer.duration - 0.01));
    const playback = {
      commandId: command.id,
      type: command.type,
      filename: command.filename,
      buffer,
      duration: buffer.duration,
      currentTime,
      offset: currentTime,
      startedAt: null,
      status: "paused"
    };
    activePlayback = playback;
    if (command.action === "resume" || (command.action === "seek" && command.resume)) {
      startAudioBuffer(command.type, command.filename, buffer, command.id, currentTime, playback);
    } else {
      publishPlayback();
    }
  }

  async function applyMediaTransport(command, previousPlayback) {
    let playback = activePlayback;
    if (!playback && previousPlayback && previousPlayback.type === command.type) {
      await restorePlayback(command, previousPlayback);
      return;
    }
    if (!playback || playback.type !== command.type) {
      activePlayback = {
        commandId: command.id,
        type: command.type,
        filename: command.filename,
        duration: 0,
        currentTime: 0,
        offset: 0,
        startedAt: null,
        status: "error"
      };
      publishPlayback();
      return;
    }

    playback.commandId = command.id;
    if (command.action === "pause") {
      playback.currentTime = playbackPosition(playback);
      playback.offset = playback.currentTime;
      playback.startedAt = null;
      playback.status = "paused";
      if (playback.type === "video") {
        mediaVideo.pause();
      } else {
        const source = playback.source;
        playback.source = null;
        releaseAudioSource(source);
        stopAudioSourceImmediately(source);
      }
      publishPlayback();
      return;
    }

    if (command.action === "resume") {
      if (playback.type === "video") {
        try {
          await mediaVideo.play();
          if (activePlayback !== playback || command.id !== lastMediaId) return;
          playback.status = "playing";
          publishPlayback();
        } catch (error) {
          playback.status = "error";
          publishPlayback();
          mediaStatus.textContent = `Could not resume ${playback.filename}: ${error.message}`;
        }
      } else if (playback.buffer) {
        if (playback.source) {
          playback.status = audioContext?.state === "running"
            ? (playback.type === "music" ? "looping" : "playing")
            : "paused";
          publishPlayback();
        } else {
          startAudioBuffer(playback.type, playback.filename, playback.buffer, command.id, playback.offset || 0, playback);
        }
      }
      return;
    }

    const duration = playback.duration;
    const targetTime = playback.type === "music" && duration > 0
      ? command.seconds % duration
      : Math.min(command.seconds, Math.max(0, duration - 0.01));
    const wasPlaying = ["playing", "looping"].includes(playback.status);
    if (playback.type === "video") {
      mediaVideo.currentTime = targetTime;
      playback.currentTime = targetTime;
      publishPlayback();
    } else {
      const source = playback.source;
      playback.source = null;
      releaseAudioSource(source);
      stopAudioSourceImmediately(source);
      playback.currentTime = targetTime;
      playback.offset = targetTime;
      playback.startedAt = null;
      if (wasPlaying && playback.buffer) {
        startAudioBuffer(playback.type, playback.filename, playback.buffer, command.id, targetTime, playback);
      } else {
        publishPlayback();
      }
    }
  }

  async function applyMediaCommand(command, previousPlayback) {
    lastMediaId = command.id;
    if (command.action === "stop") {
      stopRoomMedia();
      return;
    }
    if (["pause", "resume", "seek"].includes(command.action)) {
      try {
        await applyMediaTransport(command, previousPlayback);
      } catch (error) {
        if (command.id === lastMediaId) {
          if (!activePlayback || activePlayback.commandId !== command.id) {
            activePlayback = {
              commandId: command.id,
              type: command.type,
              filename: command.filename,
              duration: 0,
              currentTime: 0,
              offset: 0,
              startedAt: null,
              status: "error"
            };
          } else {
            activePlayback.status = "error";
          }
          publishPlayback();
        }
        mediaStatus.textContent = `Media control failed: ${error.message}`;
        if (command.presentation === "story") stopVideo();
      }
      return;
    }
    pendingBuffer = null;
    activePlayback = {
      commandId: command.id,
      type: command.type,
      filename: command.filename,
      duration: 0,
      currentTime: 0,
      startedAt: null,
      status: "pending"
    };
    publishPlayback();
    try {
      if (command.type === "video") {
        stopAudioSource(musicSource);
        stopAudioSource(sfxSource);
        musicSource = null;
        sfxSource = null;
        pendingBuffer = null;
        stopVideo();
        activePlayback = {
          commandId: command.id,
          type: "video",
          filename: command.filename,
          duration: 0,
          currentTime: 0,
          startedAt: null,
          status: "pending"
        };
        mediaVideo.src = `/media/video/${encodeURIComponent(command.filename)}`;
        mediaVideo.style.display = "block";
        if (command.presentation === "story") mediaVideo.classList.add("story-video");
        const playback = activePlayback;
        playback.presentation = command.presentation || "";
        await mediaVideo.play();
        if (activePlayback !== playback || command.id !== lastMediaId) return;
        playback.duration = Number.isFinite(mediaVideo.duration) ? mediaVideo.duration : 0;
        playback.status = "playing";
        publishPlayback();
        mediaStatus.textContent = `Playing ${command.filename}`;
      } else {
        stopVideo();
        await playAudio(command.type, command.filename, command.id);
      }
    } catch (error) {
      if (command.id === lastMediaId && activePlayback?.commandId === command.id) {
        activePlayback.status = "error";
        publishPlayback();
        mediaStatus.textContent = `Media error: ${error.message}`;
        if (command.presentation === "story") stopVideo();
      }
    }
  }

  mediaVideo.addEventListener("ended", () => {
    if (activePlayback?.type !== "video" || activePlayback.status !== "playing") return;
    const isStoryVideo = activePlayback.presentation === "story";
    activePlayback.currentTime = activePlayback.duration;
    activePlayback.status = "finished";
    publishPlayback();
    if (isStoryVideo) stopVideo();
  });

  enableSoundButton.addEventListener("click", async () => {
    try {
      await ensureAudioContext().resume();
      if (pendingBuffer) {
        const { type, filename, buffer, commandId } = pendingBuffer;
        pendingBuffer = null;
        startAudioBuffer(type, filename, buffer, commandId);
      }
      mediaStatus.textContent = "Room sound enabled.";
      renderSoundControls();
    } catch (error) {
      mediaStatus.textContent = `Could not enable sound: ${error.message}`;
    }
  });

  disableSoundButton.addEventListener("click", async () => {
    try {
      if (audioContext) await audioContext.suspend();
      mediaStatus.textContent = "Room sound disabled.";
      renderSoundControls();
    } catch (error) {
      mediaStatus.textContent = `Could not disable sound: ${error.message}`;
    }
  });

  function start() {
    renderSoundControls();
    setInterval(() => {
      if (activePlayback && ["pending", "playing", "looping", "paused", "stopping"].includes(activePlayback.status)) publishPlayback();
    }, 1000);
  }

  async function applyCommand(command, previousPlayback) {
    if (!command || command.id === lastMediaId) return;
    lastMediaId = command.id;
    await applyMediaCommand(command, previousPlayback);
  }

  return { applyCommand, start };
}
