export function createRoomCameraController({ request, setConnectionMessage }) {
  const cameraStatus = document.querySelector("#cameraStatus");
  const preview = document.querySelector("#preview");
  const cameraDevice = document.querySelector("#cameraDevice");
  const setupPanel = document.querySelector("#setupPanel");
  const setupToggle = document.querySelector("#setupToggle");
  const closeSetupButton = document.querySelector("#closeSetup");
  const startCameraButton = document.querySelector("#startCamera");
  const stopCameraButton = document.querySelector("#stopCamera");
  let signalBusy = false;
  let peer = null;
  let localStream = null;
  let sessionId = null;
  let cameraConnecting = false;
  let pendingCandidates = [];

  function updateSetupToggle() {
    const expanded = setupPanel.open;
    const label = expanded ? "Close room settings" : "Open room settings";
    setupToggle.setAttribute("aria-expanded", String(expanded));
    setupToggle.setAttribute("aria-label", label);
    setupToggle.title = label;
  }

  setupToggle.addEventListener("click", () => {
    if (setupPanel.open) setupPanel.close();
    else {
      setupPanel.showModal();
      updateSetupToggle();
    }
  });
  closeSetupButton.addEventListener("click", () => setupPanel.close());
  setupPanel.addEventListener("close", updateSetupToggle);

  function sendSignal({ to, type, data, sessionId: signalSessionId = sessionId }) {
    return request("/api/signals", {
      method: "POST",
      body: JSON.stringify({ from: "room", to, type, sessionId: signalSessionId, data })
    });
  }

  async function connectCamera() {
    if (peer || cameraConnecting) return;
    cameraConnecting = true;
    startCameraButton.disabled = true;
    cameraStatus.textContent = "Requesting camera and microphone…";
    try {
      const video = cameraDevice.value ? { deviceId: { exact: cameraDevice.value } } : true;
      localStream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      preview.srcObject = localStream;
      await refreshCameraDevices(localStream.getVideoTracks()[0].getSettings().deviceId);
      sessionId = crypto.randomUUID();
      const activePeer = new RTCPeerConnection({ iceServers: [] });
      peer = activePeer;
      for (const track of localStream.getTracks()) activePeer.addTrack(track, localStream);
      activePeer.onconnectionstatechange = () => {
        if (peer !== activePeer) return;
        cameraStatus.textContent = `Camera ready — stream ${activePeer.connectionState}.`;
      };
      activePeer.onicecandidate = (event) => {
        if (peer !== activePeer) return;
        if (event.candidate) sendSignal({ to: "command", type: "candidate", data: event.candidate });
      };
      await sendSignal({ to: "command", type: "hello" });
      const offer = await activePeer.createOffer();
      await activePeer.setLocalDescription(offer);
      await sendSignal({ to: "command", type: "offer", data: activePeer.localDescription });
      cameraStatus.textContent = "Camera is on. Waiting for the command console…";
    } catch (error) {
      cameraStatus.textContent = `Camera setup failed: ${error.message}`;
      const failedSessionId = sessionId;
      if (localStream) localStream.getTracks().forEach((track) => track.stop());
      localStream = null;
      if (peer) peer.close();
      peer = null;
      sessionId = null;
      pendingCandidates = [];
      preview.srcObject = null;
      cameraDevice.disabled = true;
      if (failedSessionId) {
        try {
          await sendSignal({ to: "command", type: "bye", sessionId: failedSessionId });
        } catch (signalError) {
          cameraStatus.textContent += ` Could not notify the console: ${signalError.message}`;
        }
      }
    } finally {
      cameraConnecting = false;
      startCameraButton.disabled = Boolean(peer);
      stopCameraButton.disabled = !peer;
    }
  }

  async function refreshCameraDevices(selectedId) {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "videoinput");
    cameraDevice.replaceChildren();
    devices.forEach((device, index) => {
      const option = document.createElement("option");
      option.value = device.deviceId;
      option.textContent = device.label || `Camera ${index + 1}`;
      cameraDevice.append(option);
    });
    cameraDevice.disabled = devices.length === 0;
    if (selectedId && devices.some((device) => device.deviceId === selectedId)) cameraDevice.value = selectedId;
  }

  cameraDevice.addEventListener("change", async () => {
    if (!peer || !cameraDevice.value) return;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: cameraDevice.value } },
        audio: false
      });
      const nextTrack = nextStream.getVideoTracks()[0];
      const sender = peer.getSenders().find((item) => item.track && item.track.kind === "video");
      if (!sender || !nextTrack) throw new Error("Could not find the active video track");
      await sender.replaceTrack(nextTrack);
      const audioTracks = localStream.getAudioTracks();
      localStream.getVideoTracks().forEach((track) => track.stop());
      localStream = new MediaStream([...audioTracks, nextTrack]);
      preview.srcObject = localStream;
      cameraStatus.textContent = "Camera changed.";
    } catch (error) {
      const activeTrack = localStream && localStream.getVideoTracks()[0];
      if (activeTrack) cameraDevice.value = activeTrack.getSettings().deviceId;
      cameraStatus.textContent = `Could not switch camera: ${error.message}`;
    }
  });

  startCameraButton.addEventListener("click", connectCamera);

  async function disconnectCamera() {
    const stoppingSessionId = sessionId;
    startCameraButton.disabled = true;
    stopCameraButton.disabled = true;
    if (peer) peer.close();
    peer = null;
    if (localStream) localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
    sessionId = null;
    pendingCandidates = [];
    preview.srcObject = null;
    cameraDevice.replaceChildren(new Option("Start camera to select a device", ""));
    cameraDevice.disabled = true;

    let signalError = null;
    if (stoppingSessionId) {
      try {
        await sendSignal({ to: "command", type: "bye", sessionId: stoppingSessionId });
      } catch (error) {
        signalError = error;
      }
    }
    startCameraButton.disabled = false;
    cameraStatus.textContent = signalError
      ? `Camera and microphone are off, but the console was not notified: ${signalError.message}`
      : "Camera and microphone are off.";
  }

  stopCameraButton.addEventListener("click", disconnectCamera);

  async function handleSignal(signal) {
    if (signal.from !== "command" || signal.sessionId !== sessionId || !peer) return;
    if (signal.type === "answer") {
      await peer.setRemoteDescription(signal.data);
      for (const candidate of pendingCandidates) await peer.addIceCandidate(candidate);
      pendingCandidates = [];
    } else if (signal.type === "candidate" && signal.data) {
      if (peer.remoteDescription) await peer.addIceCandidate(signal.data);
      else pendingCandidates.push(signal.data);
    } else if (signal.type === "bye") {
      cameraStatus.textContent = "Command console disconnected.";
    }
  }

  async function pollSignals() {
    if (signalBusy) return;
    signalBusy = true;
    try {
      const { messages } = await request("/api/signals?client=room");
      for (const signal of messages) {
        try {
          await handleSignal(signal);
        } catch (error) {
          cameraStatus.textContent = `WebRTC setup failed: ${error.message}`;
        }
      }
    } catch (error) {
      setConnectionMessage(`Factory connection unavailable: ${error.message}`);
    } finally {
      signalBusy = false;
    }
  }

  window.addEventListener("beforeunload", () => {
    if (peer && sessionId) {
      navigator.sendBeacon("/api/signals", new Blob([JSON.stringify({
        from: "room",
        to: "command",
        type: "bye",
        sessionId
      })], { type: "application/json" }));
    }
    if (localStream) localStream.getTracks().forEach((track) => track.stop());
    if (peer) peer.close();
  });

  function start() {
    pollSignals();
    setInterval(pollSignals, 500);
  }

  return { start };
}
