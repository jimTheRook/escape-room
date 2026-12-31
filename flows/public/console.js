import { createHintsController } from "./console/hints.js";
import { createMediaController } from "./console/media.js";
import { createRoomStreamController } from "./console/room-stream.js";
import { createStoryScenesController } from "./console/story-scenes.js";

const timer = document.querySelector("#timer");
const connection = document.querySelector("#connection");
const gameStatus = document.querySelector("#gameStatus");
const message = document.querySelector("#message");
const clockPlay = document.querySelector("#clockPlay");
const clockPause = document.querySelector("#clockPause");
const clockReset = document.querySelector("#clockReset");
let timerStatus = "ready";
let messageTimeout;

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

function showMessage(text) {
  message.textContent = text;
  clearTimeout(messageTimeout);
  messageTimeout = setTimeout(() => { message.textContent = ""; }, 5000);
}

function formatTime(seconds) {
  const wholeSeconds = Math.floor(seconds);
  const mins = Math.floor(wholeSeconds / 60);
  return `${String(mins).padStart(2, "0")}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function renderTimer(state) {
  timerStatus = state.status;
  timer.textContent = formatTime(state.remainingSeconds);
  timer.classList.toggle("is-low", state.remainingSeconds <= 15 * 60);
  const displayStatus = state.status === "finished"
    ? (state.outcome === "success" ? "successfully completed" : state.outcome === "failure" ? "failure" : "time expired")
    : state.status;
  gameStatus.textContent = `Status: ${displayStatus}`;
  clockPlay.disabled = state.status === "running";
  clockPlay.setAttribute("aria-label", state.status === "paused" ? "Resume timer" : "Start timer");
  clockPlay.title = state.status === "paused" ? "Resume timer" : "Start timer";
  clockPause.disabled = state.status !== "running";
  clockReset.disabled = false;
  const duration = document.querySelector("#duration");
  if (document.activeElement !== duration) duration.value = Math.round(state.durationSeconds / 60);
}

function renderState(state) {
  renderTimer(state);
  mediaController.render(state.mediaPlayback, state.mediaCommand);
  hintsController.render(state);
  storyScenesController.render(state);
}

async function refreshState() {
  try {
    renderState(await request("/api/state"));
    connection.textContent = "Connected to Node-RED";
  } catch (error) {
    connection.textContent = `Node-RED unavailable: ${error.message}`;
  }
}

async function control(body) {
  const state = await request("/api/control", { method: "POST", body: JSON.stringify(body) });
  if (body.action === "hint") hintsController.recordLocallySentHint(state);
  if (body.action === "reset") hintsController.clearLocallySentHints();
  renderState(state);
  showMessage("Command sent.");
}

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      const action = button.dataset.action;
      await control({ action });
      if (action === "reset" && await storyScenesController.resetCarousel()) {
        showMessage("Game reset; carousel returned to its first asset.");
      }
    } catch (error) {
      showMessage(error.message);
    }
  });
});

clockPlay.addEventListener("click", async () => {
  try {
    await control({ action: timerStatus === "paused" ? "resume" : "start" });
  } catch (error) {
    showMessage(error.message);
  }
});

document.querySelector("#durationForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await control({ action: "setDuration", seconds: Number(document.querySelector("#duration").value) * 60 });
  } catch (error) {
    showMessage(error.message);
  }
});

const hintsController = createHintsController({ control, showMessage });
const storyScenesController = createStoryScenesController({ control, showMessage });
const mediaController = createMediaController({
  request,
  control,
  refreshState,
  showMessage,
  hints: hintsController,
  scenes: storyScenesController
});
const roomStreamController = createRoomStreamController({ request, showMessage });

refreshState();
mediaController.loadCatalog();
setInterval(refreshState, 1000);
roomStreamController.start();
