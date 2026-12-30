const storySettingsStorageKey = "escapeRoomStorySettings";
const defaultScene = {
  id: "builtin-workshop",
  name: "Workshop",
  filename: "Magical North Pole Elf Factory.png"
};
const emptyStoryVideos = { intro: "", success: "", failure: "" };
const safeFilenamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const safeImageFilenamePattern = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}$/;
const imageExtensionPattern = /\.(png|jpe?g|webp|gif)$/i;
const videoExtensionPattern = /\.(mp4|webm|ogv)$/i;

export function createStoryScenesController({ control, showMessage }) {
  const introVideo = document.querySelector("#introVideo");
  const successVideo = document.querySelector("#successVideo");
  const failureVideo = document.querySelector("#failureVideo");
  const scenePreset = document.querySelector("#scenePreset");
  const sceneName = document.querySelector("#sceneName");
  const sceneImage = document.querySelector("#sceneImage");
  const sceneForm = document.querySelector("#sceneForm");
  const applySceneButton = document.querySelector("#applyScene");
  const deleteSceneButton = document.querySelector("#deleteScene");
  const sceneStatus = document.querySelector("#sceneStatus");
  let videoFiles = [];
  let imageFiles = [];
  let storageAvailable = true;
  let settings = { storyVideos: { ...emptyStoryVideos }, scenes: [] };
  let selectedSceneId = defaultScene.id;

  function isSafeFilename(filename, extensionPattern, allowSpaces = false) {
    return typeof filename === "string"
      && (allowSpaces ? safeImageFilenamePattern : safeFilenamePattern).test(filename)
      && extensionPattern.test(filename);
  }

  function loadSettings() {
    try {
      const stored = localStorage.getItem(storySettingsStorageKey);
      if (stored === null) return;
      const parsed = JSON.parse(stored);
      const storyVideos = parsed?.storyVideos;
      const scenes = parsed?.scenes;
      if (
        !storyVideos
        || typeof storyVideos !== "object"
        || !["intro", "success", "failure"].every((moment) => (
          storyVideos[moment] === ""
          || isSafeFilename(storyVideos[moment], videoExtensionPattern)
        ))
        || !Array.isArray(scenes)
        || scenes.length > 100
        || scenes.some((scene) => (
          !scene
          || typeof scene.id !== "string"
          || scene.id.length === 0
          || typeof scene.name !== "string"
          || scene.name.trim().length === 0
          || scene.name.length > 80
          || !isSafeFilename(scene.filename, imageExtensionPattern, true)
        ))
        || new Set(scenes.map((scene) => scene.id)).size !== scenes.length
      ) {
        throw new Error("Saved story and scene settings are invalid.");
      }
      settings = {
        storyVideos: {
          intro: storyVideos.intro,
          success: storyVideos.success,
          failure: storyVideos.failure
        },
        scenes
      };
    } catch (error) {
      storageAvailable = false;
      showMessage(`Story and scene settings unavailable: ${error.message}`);
    }
  }

  function persistSettings(nextSettings) {
    if (!storageAvailable) {
      showMessage("Cannot save story and scene settings because the stored data could not be read.");
      return false;
    }
    try {
      localStorage.setItem(storySettingsStorageKey, JSON.stringify(nextSettings));
      settings = nextSettings;
      return true;
    } catch (error) {
      showMessage(`Could not save story and scene settings: ${error.message}`);
      return false;
    }
  }

  function renderVideoSelect(select, filename) {
    select.replaceChildren(new Option("No video selected", ""));
    for (const availableFilename of videoFiles) {
      select.append(new Option(availableFilename, availableFilename));
    }
    if (filename && !videoFiles.includes(filename)) {
      select.append(new Option(`Missing: ${filename}`, filename));
    }
    select.value = filename;
  }

  function renderStoryVideos() {
    renderVideoSelect(introVideo, settings.storyVideos.intro);
    renderVideoSelect(successVideo, settings.storyVideos.success);
    renderVideoSelect(failureVideo, settings.storyVideos.failure);
    document.querySelector("#playIntro").disabled = !videoFiles.includes(introVideo.value);
    document.querySelector("#playSuccess").disabled = !videoFiles.includes(successVideo.value);
    document.querySelector("#playFailure").disabled = !videoFiles.includes(failureVideo.value);
  }

  function allScenes() {
    return [defaultScene, ...settings.scenes];
  }

  function selectedScene() {
    return allScenes().find((scene) => scene.id === selectedSceneId) || null;
  }

  function renderSceneOptions() {
    scenePreset.replaceChildren();
    for (const scene of allScenes()) {
      const missing = !imageFiles.includes(scene.filename);
      const label = `${scene.name}${missing ? ` — missing ${scene.filename}` : ""}`;
      scenePreset.append(new Option(label, scene.id));
    }
    if (!allScenes().some((scene) => scene.id === selectedSceneId)) {
      selectedSceneId = defaultScene.id;
    }
    scenePreset.value = selectedSceneId;

    sceneImage.replaceChildren(new Option("Choose a background image...", ""));
    for (const filename of imageFiles) sceneImage.append(new Option(filename, filename));
    sceneImage.value = selectedScene()?.filename || "";

    const scene = selectedScene();
    const isAvailable = Boolean(scene && imageFiles.includes(scene.filename));
    applySceneButton.disabled = !isAvailable;
    deleteSceneButton.disabled = !scene || scene.id === defaultScene.id;
    if (scene) {
      sceneName.value = scene.name;
      document.querySelector("#saveScene").textContent = scene.id === defaultScene.id ? "Save as new scene" : "Update scene";
    } else {
      sceneName.value = "";
      document.querySelector("#saveScene").textContent = "Save scene";
    }
  }

  function setCatalog(catalog) {
    videoFiles = Array.isArray(catalog.video) ? catalog.video : [];
    imageFiles = Array.isArray(catalog.images) ? catalog.images : [];
    renderStoryVideos();
    renderSceneOptions();
  }

  function render(state) {
    const scene = state.scene;
    sceneStatus.textContent = scene
      ? `Current room scene: ${scene.name} (${scene.filename}).`
      : "Using the room's default background.";
  }

  async function playStoryVideo(moment, filename) {
    if (!videoFiles.includes(filename)) {
      showMessage("Choose an available video before playing this story moment.");
      return;
    }
    try {
      await control({ action: "storyVideo", moment, filename });
    } catch (error) {
      showMessage(error.message);
    }
  }

  for (const [select, moment] of [
    [introVideo, "intro"],
    [successVideo, "success"],
    [failureVideo, "failure"]
  ]) {
    select.addEventListener("change", () => {
      const nextSettings = {
        ...settings,
        storyVideos: { ...settings.storyVideos, [moment]: select.value }
      };
      if (persistSettings(nextSettings)) renderStoryVideos();
    });
  }

  document.querySelector("#playIntro").addEventListener("click", () => {
    void playStoryVideo("intro", introVideo.value);
  });
  document.querySelector("#playSuccess").addEventListener("click", () => {
    void playStoryVideo("success", successVideo.value);
  });
  document.querySelector("#playFailure").addEventListener("click", () => {
    void playStoryVideo("failure", failureVideo.value);
  });

  scenePreset.addEventListener("change", () => {
    selectedSceneId = scenePreset.value;
    renderSceneOptions();
  });

  applySceneButton.addEventListener("click", async () => {
    const scene = selectedScene();
    if (!scene || !imageFiles.includes(scene.filename)) {
      showMessage("Choose a saved scene with an available background image.");
      return;
    }
    try {
      await control({ action: "setScene", name: scene.name, filename: scene.filename });
    } catch (error) {
      showMessage(error.message);
    }
  });

  deleteSceneButton.addEventListener("click", () => {
    const scene = selectedScene();
    if (!scene || scene.id === defaultScene.id) return;
    const nextScenes = settings.scenes.filter((savedScene) => savedScene.id !== scene.id);
    if (!persistSettings({ ...settings, scenes: nextScenes })) return;
    selectedSceneId = defaultScene.id;
    renderSceneOptions();
    showMessage(`Deleted scene "${scene.name}".`);
  });

  sceneForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = sceneName.value.trim();
    const filename = sceneImage.value;
    if (!name || name.length > 80 || !imageFiles.includes(filename)) {
      showMessage("Enter a scene name and choose an available background image.");
      return;
    }
    const currentScene = selectedScene();
    const isUpdating = currentScene && currentScene.id !== defaultScene.id;
    if (allScenes().some((scene) => scene.id !== currentScene?.id && scene.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      showMessage("A scene with that name already exists.");
      return;
    }
    const scene = {
      id: isUpdating ? currentScene.id : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name,
      filename
    };
    const nextScenes = isUpdating
      ? settings.scenes.map((savedScene) => (savedScene.id === currentScene.id ? scene : savedScene))
      : [...settings.scenes, scene];
    if (!persistSettings({ ...settings, scenes: nextScenes })) return;
    selectedSceneId = scene.id;
    renderSceneOptions();
    showMessage(isUpdating ? `Updated scene "${name}".` : `Saved scene "${name}".`);
  });

  loadSettings();
  renderStoryVideos();
  renderSceneOptions();

  return { render, setCatalog };
}
