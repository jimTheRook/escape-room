import { createRoomCameraController } from "./room/camera.js";
import { createRoomMediaController } from "./room/media.js";

const timer = document.querySelector("#timer");
const hint = document.querySelector("#hint");
const connection = document.querySelector("#connection");
let lastHintRevision = null;
let lastScene = null;

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    cache: "no-store"
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(`Node-RED returned HTTP ${response.status} instead of JSON. Confirm the Escape Room flow is imported and deployed.`);
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

const mediaController = createRoomMediaController({ request });
const cameraController = createRoomCameraController({
  request,
  setConnectionMessage: (text) => { connection.textContent = text; }
});

async function refreshState() {
  try {
    const state = await request("/api/state");
    timer.textContent = formatTime(state.remainingSeconds);
    timer.classList.toggle("is-low", state.remainingSeconds <= 15 * 60);
    const sceneKey = state.scene ? `${state.scene.name}\u0000${state.scene.filename}` : "";
    if (sceneKey !== lastScene) {
      if (state.scene) {
        document.body.style.setProperty(
          "--room-background",
          `url("/media/images/${encodeURIComponent(state.scene.filename)}")`
        );
      } else {
        document.body.style.removeProperty("--room-background");
      }
      lastScene = sceneKey;
    }
    hint.textContent = state.hint;
    const hintRevision = state.hintRevision ?? 0;
    if (state.hint) {
      hint.classList.add("has-hint");
      if (hintRevision !== lastHintRevision) {
        hint.classList.remove("hint-arrive");
        void hint.offsetWidth;
        hint.classList.add("hint-arrive");
      }
    } else {
      hint.classList.remove("has-hint", "hint-arrive");
    }
    lastHintRevision = hintRevision;
    connection.textContent = "";
    if (state.mediaCommand) await mediaController.applyCommand(state.mediaCommand, state.mediaPlayback);
  } catch (error) {
    connection.textContent = `Factory control room unavailable: ${error.message}`;
  }
}

refreshState();
mediaController.start();
setInterval(refreshState, 1000);
cameraController.start();
