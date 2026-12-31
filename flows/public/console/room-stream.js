export function createRoomStreamController({ request, showMessage }) {
  const roomVideo = document.querySelector("#roomVideo");
  const streamStatus = document.querySelector("#streamStatus");
  const remoteAudioButton = document.querySelector("#enableRemoteAudio");
  let signalBusy = false;
  let activeRoomSession = null;
  let peer = null;
  let pendingCandidates = [];

  function renderRemoteAudioControl() {
    const enabled = Boolean(roomVideo.srcObject) && !roomVideo.muted;
    remoteAudioButton.disabled = !roomVideo.srcObject;
    remoteAudioButton.setAttribute("aria-label", enabled ? "Disable remote audio" : "Enable remote audio");
    remoteAudioButton.title = enabled ? "Disable remote audio" : "Enable remote audio";
    remoteAudioButton.setAttribute("aria-pressed", String(enabled));
  }

  function closePeer() {
    if (peer) peer.close();
    peer = null;
    pendingCandidates = [];
    roomVideo.srcObject = null;
    roomVideo.muted = true;
    renderRemoteAudioControl();
  }

  async function sendSignal({ to, type, sessionId, data }) {
    try {
      await request("/api/signals", {
        method: "POST",
        body: JSON.stringify({ from: "command", to, type, sessionId, data })
      });
    } catch (error) {
      streamStatus.textContent = `Signaling error: ${error.message}`;
    }
  }

  function createPeer(sessionId) {
    closePeer();
    const activePeer = new RTCPeerConnection({ iceServers: [] });
    peer = activePeer;
    activePeer.ontrack = (event) => {
      roomVideo.srcObject = event.streams[0];
      renderRemoteAudioControl();
      streamStatus.textContent = "Room stream connected. Remote audio is muted.";
    };
    activePeer.onconnectionstatechange = () => {
      if (peer !== activePeer) return;
      streamStatus.textContent = `Room stream: ${activePeer.connectionState}`;
    };
    activePeer.onicecandidate = (event) => {
      if (peer !== activePeer) return;
      if (event.candidate) sendSignal({ to: "room", type: "candidate", sessionId, data: event.candidate });
    };
  }

  async function handleSignal(signal) {
    if (signal.type === "hello" && signal.from === "room") {
      activeRoomSession = signal.sessionId;
      createPeer(activeRoomSession);
      streamStatus.textContent = "Room laptop connected; waiting for camera offer…";
      return;
    }
    if (!activeRoomSession || signal.sessionId !== activeRoomSession || !peer) return;

    if (signal.type === "offer") {
      await peer.setRemoteDescription(signal.data);
      for (const candidate of pendingCandidates) await peer.addIceCandidate(candidate);
      pendingCandidates = [];
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal({ to: "room", type: "answer", sessionId: activeRoomSession, data: peer.localDescription });
    } else if (signal.type === "candidate" && signal.data) {
      if (peer.remoteDescription) await peer.addIceCandidate(signal.data);
      else pendingCandidates.push(signal.data);
    } else if (signal.type === "bye") {
      closePeer();
      activeRoomSession = null;
      streamStatus.textContent = "Room camera disconnected.";
    }
  }

  async function pollSignals() {
    if (signalBusy) return;
    signalBusy = true;
    try {
      const { messages } = await request("/api/signals?client=command");
      for (const signal of messages) {
        try {
          await handleSignal(signal);
        } catch (error) {
          streamStatus.textContent = `WebRTC setup failed: ${error.message}`;
        }
      }
    } catch (error) {
      streamStatus.textContent = `Signaling unavailable: ${error.message}`;
    } finally {
      signalBusy = false;
    }
  }

  remoteAudioButton.addEventListener("click", async () => {
    if (!roomVideo.muted) {
      roomVideo.muted = true;
      renderRemoteAudioControl();
      streamStatus.textContent = "Remote audio muted. The camera stream remains connected.";
      return;
    }

    roomVideo.muted = false;
    try {
      await roomVideo.play();
      renderRemoteAudioControl();
      streamStatus.textContent = "Remote audio enabled.";
    } catch (error) {
      roomVideo.muted = true;
      renderRemoteAudioControl();
      showMessage(`Could not enable remote audio: ${error.message}`);
    }
  });

  function start() {
    pollSignals();
    setInterval(pollSignals, 500);
  }

  return { start };
}
