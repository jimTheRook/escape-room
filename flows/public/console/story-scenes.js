const storySettingsStorageKey = "escapeRoomStorySettings";
const defaultScene = {
  id: "builtin-workshop",
  name: "Workshop",
  filename: "Magical North Pole Elf Factory.png"
};
const storyMoments = ["intro", "success", "failure"];
const emptyStoryAssets = { intro: null, success: null, failure: null };
const safeFilenamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const safeImageFilenamePattern = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}$/;
const imageExtensionPattern = /\.(png|jpe?g|webp|gif)$/i;
const videoExtensionPattern = /\.(mp4|webm|ogv)$/i;
const maxCarouselItems = 200;
const carouselStoryTypeLabels = {
  intro: { image: "Intro image", video: "Intro video" },
  success: { image: "Success image", video: "Success video" },
  failure: { image: "Failure image", video: "Failure video" }
};

function imageCarouselItem(scene) {
  return {
    id: `scene:${scene.id}`,
    type: "image",
    sceneId: scene.id,
    name: scene.name,
    filename: scene.filename
  };
}

function videoCarouselItem(filename, name = filename.slice(0, 80), moment = "") {
  return {
    id: moment ? `story:${moment}:${filename}` : `video:${filename}`,
    type: "video",
    name,
    filename,
    ...(moment ? { moment } : {})
  };
}

function storyImageCarouselItem(filename, moment) {
  return {
    id: `story:${moment}:image:${filename}`,
    type: "image",
    name: filename.slice(0, 80),
    filename,
    moment
  };
}

function storyCarouselItem(asset, moment) {
  return asset.type === "video"
    ? videoCarouselItem(asset.filename, asset.filename.slice(0, 80), moment)
    : storyImageCarouselItem(asset.filename, moment);
}

export function createStoryScenesController({ control, showMessage }) {
  const introVideo = document.querySelector("#introVideo");
  const successVideo = document.querySelector("#successVideo");
  const failureVideo = document.querySelector("#failureVideo");
  const sceneStatus = document.querySelector("#sceneStatus");
  const carouselSequence = document.querySelector("#carouselSequence tbody");
  const addCarouselAssetButton = document.querySelector("#addCarouselAsset");
  const addCarouselAssetForm = document.querySelector("#addCarouselAssetForm");
  const carouselAssetType = document.querySelector("#carouselAssetType");
  const carouselAssetFile = document.querySelector("#carouselAssetFile");
  const carouselAssetName = document.querySelector("#carouselAssetName");
  const autoAdvanceVideos = document.querySelector("#autoAdvanceVideos");
  const sceneCarousel = document.querySelector("#sceneCarousel");
  const storySceneDialog = document.querySelector("#storySceneDialog");
  let videoFiles = [];
  let imageFiles = [];
  let storageAvailable = true;
  let settings = {
    storyAssets: { ...emptyStoryAssets },
    scenes: [],
    carousel: [imageCarouselItem(defaultScene)],
    autoAdvance: false
  };
  let expandedCarouselItemId = null;
  let lastAutoAdvancedCommandId = null;

  function isSafeFilename(filename, extensionPattern, allowSpaces = false) {
    return typeof filename === "string"
      && (allowSpaces ? safeImageFilenamePattern : safeFilenamePattern).test(filename)
      && extensionPattern.test(filename);
  }

  function allScenes(scenes = settings.scenes) {
    return [defaultScene, ...scenes];
  }

  function migratedCarousel(scenes, storyAssets) {
    const carousel = allScenes(scenes).map(imageCarouselItem);
    for (const moment of storyMoments) {
      const asset = storyAssets[moment];
      if (asset) carousel.push(storyCarouselItem(asset, moment));
    }
    return carousel;
  }

  function isValidCarouselItem(item, sceneById, storyAssets) {
    if (
      !item
      || typeof item.id !== "string"
      || typeof item.name !== "string"
      || item.name.trim().length === 0
      || item.name.length > 80
      || typeof item.filename !== "string"
    ) return false;

    if (item.type === "image") {
      if (item.moment !== undefined) {
        const asset = storyAssets[item.moment];
        return storyMoments.includes(item.moment)
          && item.id === `story:${item.moment}:image:${item.filename}`
          && !("sceneId" in item)
          && asset?.type === "image"
          && asset.filename === item.filename
          && isSafeFilename(item.filename, imageExtensionPattern, true);
      }
      const scene = sceneById.get(item.sceneId);
      return item.id === `scene:${item.sceneId}`
        && Boolean(scene)
        && item.name === scene.name
        && item.filename === scene.filename
        && isSafeFilename(item.filename, imageExtensionPattern, true);
    }
    if (item.type !== "video" || "sceneId" in item || !isSafeFilename(item.filename, videoExtensionPattern)) {
      return false;
    }
    if (item.moment === undefined) return item.id === `video:${item.filename}`;
    const asset = storyAssets[item.moment];
    return storyMoments.includes(item.moment)
      && item.id === `story:${item.moment}:${item.filename}`
      && asset?.type === "video"
      && asset.filename === item.filename;
  }

  function loadSettings() {
    try {
      const stored = localStorage.getItem(storySettingsStorageKey);
      if (stored === null) return;
      const parsed = JSON.parse(stored);
      const savedStoryAssets = parsed?.storyAssets ?? parsed?.storyVideos;
      const scenes = parsed?.scenes;
      if (!savedStoryAssets || typeof savedStoryAssets !== "object" || Array.isArray(savedStoryAssets)) {
        throw new Error("Saved story and scene settings are invalid.");
      }
      const storyAssets = {};
      for (const moment of storyMoments) {
        const savedAsset = savedStoryAssets[moment];
        if (savedAsset === "" || savedAsset === null) {
          storyAssets[moment] = null;
        } else if (typeof savedAsset === "string") {
          const type = videoExtensionPattern.test(savedAsset)
            ? "video"
            : imageExtensionPattern.test(savedAsset)
              ? "image"
              : "";
          const extensionPattern = type === "video" ? videoExtensionPattern : imageExtensionPattern;
          if (!type || !isSafeFilename(savedAsset, extensionPattern, type === "image")) {
            throw new Error("Saved story and scene settings are invalid.");
          }
          storyAssets[moment] = { type, filename: savedAsset };
        } else if (
          savedAsset
          && ["image", "video"].includes(savedAsset.type)
          && isSafeFilename(
            savedAsset.filename,
            savedAsset.type === "video" ? videoExtensionPattern : imageExtensionPattern,
            savedAsset.type === "image"
          )
        ) {
          storyAssets[moment] = { type: savedAsset.type, filename: savedAsset.filename };
        } else {
          throw new Error("Saved story and scene settings are invalid.");
        }
      }
      if (
        !Array.isArray(scenes)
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
        || (parsed.autoAdvance !== undefined && typeof parsed.autoAdvance !== "boolean")
      ) {
        throw new Error("Saved story and scene settings are invalid.");
      }
      const sceneById = new Map(allScenes(scenes).map((scene) => [scene.id, scene]));
      const carousel = parsed.carousel === undefined
        ? migratedCarousel(scenes, storyAssets)
        : parsed.carousel;
      if (
        !Array.isArray(carousel)
        || carousel.length > maxCarouselItems
        || carousel.some((item) => !isValidCarouselItem(item, sceneById, storyAssets))
        || new Set(carousel.map((item) => item.id)).size !== carousel.length
      ) {
        throw new Error("Saved room carousel settings are invalid.");
      }
      settings = {
        storyAssets,
        scenes,
        carousel,
        autoAdvance: parsed.autoAdvance === true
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

  function storyAssetValue(asset) {
    return asset ? `${asset.type}:${asset.filename}` : "";
  }

  function storyAssetFromValue(value) {
    if (!value) return null;
    const separator = value.indexOf(":");
    if (separator < 0) return null;
    return { type: value.slice(0, separator), filename: value.slice(separator + 1) };
  }

  function isStoryAssetAvailable(asset) {
    if (!asset) return true;
    return asset.type === "video"
      ? videoFiles.includes(asset.filename)
      : asset.type === "image" && imageFiles.includes(asset.filename);
  }

  function renderStoryAssetSelect(select, asset) {
    select.replaceChildren(new Option("No asset selected", ""));
    const videoOptions = document.createElement("optgroup");
    videoOptions.label = "Videos";
    if (videoFiles.length) {
      for (const filename of videoFiles) videoOptions.append(new Option(filename, `video:${filename}`));
    } else {
      videoOptions.append(new Option("No supported videos found", "", true, true));
    }
    select.append(videoOptions);

    const imageOptions = document.createElement("optgroup");
    imageOptions.label = "Images";
    if (imageFiles.length) {
      for (const filename of imageFiles) imageOptions.append(new Option(filename, `image:${filename}`));
    } else {
      imageOptions.append(new Option("No supported images found", "", true, true));
    }
    select.append(imageOptions);
    if (asset && !isStoryAssetAvailable(asset)) {
      select.append(new Option(`Missing ${asset.type}: ${asset.filename}`, storyAssetValue(asset)));
    }
    select.value = storyAssetValue(asset);
  }

  function renderStoryAssets() {
    renderStoryAssetSelect(introVideo, settings.storyAssets.intro);
    renderStoryAssetSelect(successVideo, settings.storyAssets.success);
    renderStoryAssetSelect(failureVideo, settings.storyAssets.failure);
  }

  function filesForType(type) {
    return type === "image" ? imageFiles : videoFiles;
  }

  function renderAssetFileOptions(select, type, filename = "") {
    const files = filesForType(type);
    select.replaceChildren(new Option(
      files.length ? "Choose a file..." : `No supported ${type} files found`,
      ""
    ));
    for (const file of files) select.append(new Option(file, file));
    if (filename && !files.includes(filename)) {
      select.append(new Option(`Missing: ${filename}`, filename));
    }
    select.value = filename;
    select.disabled = files.length === 0 && !filename;
  }

  function renderAddAssetFileOptions() {
    const selectedFilename = carouselAssetFile.value;
    renderAssetFileOptions(carouselAssetFile, carouselAssetType.value, selectedFilename);
    if (filesForType(carouselAssetType.value).includes(selectedFilename)) {
      carouselAssetFile.value = selectedFilename;
    }
    if (carouselAssetFile.value && !carouselAssetName.value) {
      carouselAssetName.value = carouselAssetFile.value.replace(/\.[^.]+$/, "");
    }
  }

  function makeCarouselItemEditor(item) {
    const form = document.createElement("form");
    form.className = "carousel-item-editor";
    form.dataset.itemId = item.id;

    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Carousel name";
    const nameInput = document.createElement("input");
    nameInput.name = "name";
    nameInput.maxLength = 80;
    nameInput.required = true;
    nameInput.value = item.name;
    nameLabel.append(nameInput);
    form.append(nameLabel);

    const assetLabel = document.createElement("label");
    assetLabel.textContent = item.type === "image" ? "Background image" : "Video file";
    const assetSelect = document.createElement("select");
    assetSelect.name = "filename";
    assetSelect.required = true;
    renderAssetFileOptions(assetSelect, item.type, item.filename);
    assetLabel.append(assetSelect);
    form.append(assetLabel);

    if (item.sceneId === defaultScene.id) {
      const note = document.createElement("p");
      note.className = "field-status";
      note.textContent = "Saving changes to the built-in scene creates an editable named scene.";
      form.append(note);
    }

    const actions = document.createElement("div");
    actions.className = "carousel-form-actions";
    const save = document.createElement("button");
    save.type = "submit";
    save.textContent = "Save changes";
    actions.append(save);
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => {
      expandedCarouselItemId = null;
      renderCarouselSequence();
    });
    actions.append(cancel);
    form.append(actions);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveCarouselItem(item, nameInput.value.trim(), assetSelect.value);
    });
    return form;
  }

  function renderCarouselSequence() {
    carouselSequence.replaceChildren();
    if (settings.carousel.length === 0) {
      const emptyRow = document.createElement("tr");
      const emptyCell = document.createElement("td");
      emptyCell.className = "carousel-empty";
      emptyCell.colSpan = 4;
      emptyCell.textContent = "No assets yet. Use the add button to create a room scene or add a video.";
      emptyRow.append(emptyCell);
      carouselSequence.append(emptyRow);
      return;
    }

    settings.carousel.forEach((item, index) => {
      const row = document.createElement("tr");
      const assetCell = document.createElement("td");
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "carousel-row-toggle";
      toggle.setAttribute("aria-expanded", String(expandedCarouselItemId === item.id));
      if (expandedCarouselItemId === item.id) {
        toggle.setAttribute("aria-controls", `carousel-editor-${index}`);
      }
      toggle.textContent = item.name;
      const toggleEditor = () => {
        expandedCarouselItemId = expandedCarouselItemId === item.id ? null : item.id;
        renderCarouselSequence();
      };
      toggle.addEventListener("click", toggleEditor);
      row.addEventListener("click", (event) => {
        if (event.target.closest("button")) return;
        toggleEditor();
      });
      assetCell.append(toggle);
      if (item.moment) {
        const subtitle = document.createElement("span");
        subtitle.className = "carousel-row-subtitle";
        subtitle.textContent = `${item.moment} story asset`;
        assetCell.append(subtitle);
      }
      row.append(assetCell);

      const typeCell = document.createElement("td");
      typeCell.textContent = item.type === "image" ? "Room scene" : item.moment ? `${item.moment} video` : "Video";
      row.append(typeCell);

      const orderCell = document.createElement("td");
      const orderActions = document.createElement("div");
      orderActions.className = "carousel-row-actions";
      const moveUp = document.createElement("button");
      moveUp.type = "button";
      moveUp.textContent = "↑";
      moveUp.title = "Move up";
      moveUp.setAttribute("aria-label", `Move ${item.name} up`);
      moveUp.disabled = index === 0;
      moveUp.addEventListener("click", () => moveCarouselItem(index, -1));
      orderActions.append(moveUp);
      const moveDown = document.createElement("button");
      moveDown.type = "button";
      moveDown.textContent = "↓";
      moveDown.title = "Move down";
      moveDown.setAttribute("aria-label", `Move ${item.name} down`);
      moveDown.disabled = index === settings.carousel.length - 1;
      moveDown.addEventListener("click", () => moveCarouselItem(index, 1));
      orderActions.append(moveDown);
      orderCell.append(orderActions);
      row.append(orderCell);

      const actionsCell = document.createElement("td");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-carousel-item";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${item.name} from carousel`);
      remove.addEventListener("click", () => removeCarouselItem(item.id));
      actionsCell.append(remove);
      row.append(actionsCell);
      carouselSequence.append(row);

      if (expandedCarouselItemId === item.id) {
        const editorRow = document.createElement("tr");
        const editorCell = document.createElement("td");
        editorCell.colSpan = 4;
        const editor = makeCarouselItemEditor(item);
        editor.id = `carousel-editor-${index}`;
        editorCell.append(editor);
        editorRow.append(editorCell);
        carouselSequence.append(editorRow);
      }
    });
  }

  function saveCarouselItem(item, name, filename) {
    if (!name || name.length > 80 || !filesForType(item.type).includes(filename)) {
      showMessage(`Enter a name and choose an available ${item.type} file.`);
      return;
    }

    let scenes = [...settings.scenes];
    let storyAssets = { ...settings.storyAssets };
    let updatedItem;
    if (item.moment) {
      storyAssets[item.moment] = { type: item.type, filename };
      updatedItem = item.type === "video"
        ? videoCarouselItem(filename, name, item.moment)
        : { ...storyImageCarouselItem(filename, item.moment), name };
    } else if (item.sceneId) {
      const existingScene = allScenes().find((scene) => scene.id === item.sceneId);
      if (!existingScene) {
        showMessage("That saved room scene is no longer available.");
        return;
      }
      if (allScenes().some((scene) => scene.id !== existingScene.id && scene.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        showMessage("A room scene with that name already exists.");
        return;
      }
      const scene = {
        id: existingScene.id === defaultScene.id
          ? `${Date.now()}-${Math.random().toString(36).slice(2)}`
          : existingScene.id,
        name,
        filename
      };
      scenes = existingScene.id === defaultScene.id
        ? [...scenes, scene]
        : scenes.map((savedScene) => (savedScene.id === scene.id ? scene : savedScene));
      updatedItem = imageCarouselItem(scene);
    } else {
      updatedItem = videoCarouselItem(filename, name);
    }

    if (settings.carousel.some((otherItem) => otherItem.id !== item.id && otherItem.id === updatedItem.id)) {
      showMessage("That asset is already in the room carousel.");
      return;
    }
    const carousel = settings.carousel.map((currentItem) => (
      currentItem.id === item.id ? updatedItem : currentItem
    ));
    if (!persistSettings({ ...settings, storyAssets, scenes, carousel })) return;
    expandedCarouselItemId = updatedItem.id;
    renderStoryAssets();
    renderCarouselSequence();
    showMessage(`Updated "${name}".`);
  }

  function renderRoomCarousel(state) {
    sceneCarousel.replaceChildren();
    const command = state.mediaCommand;
    const playback = state.mediaPlayback;
    const activeStoryVideo = command?.type === "video"
      && command.presentation === "story"
      && command.action !== "stop";
    const matchingStoryItem = settings.carousel.find((item) => (
      item.type === "video" && item.filename === command?.filename && item.moment
    ));
    const activeStoryMoment = command?.moment || playback?.moment || matchingStoryItem?.moment || "intro";
    const playbackMatchesCommand = playback?.commandId === command?.id;
    const activeScene = state.scene || defaultScene;
    const activeItem = activeStoryVideo
      ? settings.carousel.find((item) => (
        item.type === "video"
        && item.filename === command.filename
        && (item.moment || "intro") === activeStoryMoment
      ))
      : settings.carousel.find((item) => (
        item.type === "image"
        && item.filename === activeScene.filename
        && item.name === activeScene.name
        && (item.moment || "") === (activeScene.moment || "")
      ));

    if (settings.carousel.length === 0) {
      const empty = document.createElement("p");
      empty.className = "field-status";
      empty.textContent = "No room scenes or story videos are in the carousel. Add them in Story & room setup.";
      sceneCarousel.append(empty);
      return;
    }

    for (const item of settings.carousel) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "scene-card";
      button.setAttribute("aria-pressed", String(item.id === activeItem?.id));
      const available = item.type === "image"
        ? imageFiles.includes(item.filename)
        : videoFiles.includes(item.filename);
      button.disabled = !available;
      const isActiveVideo = item.type === "video"
        && activeStoryVideo
        && item.filename === command.filename
        && (item.moment || "intro") === activeStoryMoment;
      const currentPlayback = isActiveVideo && playbackMatchesCommand ? playback : null;
      const isPlaying = ["playing", "looping"].includes(currentPlayback?.status);
      const isPaused = currentPlayback?.status === "paused";
      const endingLabel = item.moment === "success"
        ? "success ending"
        : item.moment === "failure"
          ? "failure ending"
          : "";
      const actionLabel = item.type === "video"
        ? isPlaying ? "Pause" : isPaused ? "Resume" : "Play"
        : "Show";
      const storyDescription = item.moment
        ? carouselStoryTypeLabels[item.moment][item.type]
        : "";
      const accessibleLabel = endingLabel
        ? `${actionLabel} ${item.name} as the ${endingLabel}`
        : `${actionLabel} ${item.name}`;
      button.setAttribute("aria-label", accessibleLabel);
      button.title = `${accessibleLabel} in the room`;

      if (item.type === "image") {
        const image = document.createElement("img");
        image.src = `/media/images/${encodeURIComponent(item.filename)}`;
        image.alt = "";
        button.append(image);
      } else {
        const preview = document.createElement("span");
        preview.className = "scene-card-preview";
        preview.setAttribute("aria-hidden", "true");
        preview.textContent = isPlaying ? "Ⅱ" : "▶";
        button.append(preview);
      }

      const name = document.createElement("strong");
      name.className = "scene-card-name";
      name.textContent = item.name;
      button.append(name);
      const type = document.createElement("span");
      type.className = "scene-card-type";
      type.textContent = storyDescription || (item.type === "video" ? "Video · click to play or pause" : "Room image");
      button.append(type);
      if (item.type === "video") {
        const duration = Number(currentPlayback?.duration) || 0;
        const currentTime = Math.min(Number(currentPlayback?.currentTime) || 0, duration);
        const progress = document.createElement("progress");
        progress.className = "scene-card-progress";
        progress.max = duration || 1;
        progress.value = currentPlayback ? currentTime : 0;
        progress.setAttribute("aria-label", `${item.name} video progress`);
        button.append(progress);
        const time = document.createElement("span");
        time.className = "scene-card-time";
        time.textContent = `${formatCarouselTime(currentTime)} / ${formatCarouselTime(duration)}`;
        button.append(time);
      }
      button.addEventListener("click", () => {
        if (item.type === "video" && isActiveVideo && playbackMatchesCommand) {
          if (["playing", "looping"].includes(playback.status)) {
            void sendCarouselMediaAction("pauseMedia");
            return;
          }
          if (playback.status === "paused") {
            void sendCarouselMediaAction("resumeMedia");
            return;
          }
        }
        void activateCarouselItem(item);
      });
      sceneCarousel.append(button);
    }

    if (
      settings.autoAdvance
      && activeStoryVideo
      && playbackMatchesCommand
      && playback.status === "finished"
      && lastAutoAdvancedCommandId !== command.id
    ) {
      const currentIndex = settings.carousel.findIndex((item) => item.id === activeItem?.id);
      const nextItem = currentIndex >= 0 ? settings.carousel[currentIndex + 1] : null;
      if (nextItem) {
        lastAutoAdvancedCommandId = command.id;
        void activateCarouselItem(nextItem);
      }
    }
  }

  function formatCarouselTime(seconds) {
    const wholeSeconds = Math.floor(seconds);
    const mins = Math.floor(wholeSeconds / 60);
    return `${String(mins).padStart(2, "0")}:${String(wholeSeconds % 60).padStart(2, "0")}`;
  }

  async function sendCarouselMediaAction(action) {
    try {
      await control({ action });
    } catch (error) {
      showMessage(error.message);
    }
  }

  async function activateCarouselItem(item, { resetting = false } = {}) {
    try {
      if (item.type === "image") {
        await control({
          action: "setScene",
          name: item.name,
          filename: item.filename,
          ...(item.moment && !resetting ? { moment: item.moment } : {})
        });
      } else {
        await control({
          action: "storyVideo",
          moment: resetting ? "intro" : item.moment || "intro",
          filename: item.filename
        });
      }
      return true;
    } catch (error) {
      showMessage(resetting
        ? `Could not show the first carousel asset: ${error.message}`
        : error.message);
      return false;
    }
  }

  async function resetCarousel() {
    const firstItem = settings.carousel[0];
    if (!firstItem) {
      showMessage("Game reset, but the carousel has no assets to display.");
      return false;
    }
    const available = firstItem.type === "image"
      ? imageFiles.includes(firstItem.filename)
      : videoFiles.includes(firstItem.filename);
    if (!available) {
      showMessage(`Game reset, but the first carousel asset "${firstItem.name}" is unavailable.`);
      return false;
    }
    return activateCarouselItem(firstItem, { resetting: true });
  }

  function moveCarouselItem(index, offset) {
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= settings.carousel.length) return;
    const carousel = [...settings.carousel];
    [carousel[index], carousel[nextIndex]] = [carousel[nextIndex], carousel[index]];
    if (persistSettings({ ...settings, carousel })) {
      renderCarouselSequence();
    }
  }

  function removeCarouselItem(itemId) {
    const removedItem = settings.carousel.find((item) => item.id === itemId);
    const carousel = settings.carousel.filter((item) => item.id !== itemId);
    const scenes = removedItem?.sceneId
      ? settings.scenes.filter((scene) => scene.id !== removedItem.sceneId)
      : settings.scenes;
    if (!persistSettings({ ...settings, scenes, carousel })) return;
    if (expandedCarouselItemId === itemId) expandedCarouselItemId = null;
    renderCarouselSequence();
  }

  function setCatalog(catalog) {
    videoFiles = Array.isArray(catalog.video) ? catalog.video : [];
    if (!Array.isArray(catalog.images)) {
      showMessage("Image asset list unavailable. Deploy the current Escape Room flow, then refresh the file list.");
    }
    imageFiles = Array.isArray(catalog.images) ? catalog.images : [];
    renderStoryAssets();
    renderAddAssetFileOptions();
    renderCarouselSequence();
  }

  function render(state) {
    const scene = state.scene;
    sceneStatus.textContent = scene
      ? `Current room scene: ${scene.name} (${scene.filename}).`
      : "Using the room's default background.";
    renderRoomCarousel(state);
  }

  for (const [select, moment] of [
    [introVideo, "intro"],
    [successVideo, "success"],
    [failureVideo, "failure"]
  ]) {
    select.addEventListener("change", () => {
      const asset = storyAssetFromValue(select.value);
      if (select.value && (!asset || !isStoryAssetAvailable(asset))) {
        showMessage("Choose an available image or video for this story moment.");
        renderStoryAssets();
        return;
      }
      let carousel = settings.carousel.filter((item) => item.moment !== moment);
      if (asset) {
        const storyItem = storyCarouselItem(asset, moment);
        const genericIndex = carousel.findIndex((item) => (
          item.type === asset.type
          && item.filename === asset.filename
          && !item.moment
          && item.type === "video"
        ));
        if (genericIndex >= 0) {
          carousel = carousel.map((item, index) => (index === genericIndex ? storyItem : item));
        } else {
          carousel = [...carousel, storyItem];
        }
      }
      if (carousel.length > maxCarouselItems) {
        showMessage("The room carousel can contain at most 200 items.");
        renderStoryAssets();
        return;
      }
      const nextSettings = {
        ...settings,
        storyAssets: { ...settings.storyAssets, [moment]: asset },
        carousel
      };
      if (persistSettings(nextSettings)) {
        renderStoryAssets();
        renderCarouselSequence();
      }
    });
  }

  addCarouselAssetButton.addEventListener("click", () => {
    addCarouselAssetForm.hidden = false;
    renderAddAssetFileOptions();
    carouselAssetType.focus();
  });

  document.querySelector("#cancelAddCarouselAsset").addEventListener("click", () => {
    addCarouselAssetForm.reset();
    addCarouselAssetForm.hidden = true;
    renderAddAssetFileOptions();
  });

  carouselAssetType.addEventListener("change", () => {
    carouselAssetFile.value = "";
    carouselAssetName.value = "";
    renderAddAssetFileOptions();
  });

  carouselAssetFile.addEventListener("change", () => {
    if (carouselAssetFile.value) {
      carouselAssetName.value = carouselAssetFile.value.replace(/\.[^.]+$/, "");
    }
  });

  addCarouselAssetForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const type = carouselAssetType.value;
    const filename = carouselAssetFile.value;
    const name = carouselAssetName.value.trim();
    if (!filesForType(type).includes(filename) || !name || name.length > 80) {
      showMessage(`Choose an available ${type} file and enter a carousel name.`);
      return;
    }
    if (settings.carousel.length >= maxCarouselItems) {
      showMessage("The room carousel can contain at most 200 items.");
      return;
    }
    if (type === "video" && settings.carousel.some((item) => item.type === "video" && item.filename === filename)) {
      showMessage("That video is already in the room carousel.");
      return;
    }
    let item;
    let scenes = settings.scenes;
    if (type === "image") {
      if (settings.scenes.length >= 100) {
        showMessage("The console can save at most 100 room scenes.");
        return;
      }
      if (allScenes().some((scene) => scene.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        showMessage("A room scene with that name already exists.");
        return;
      }
      const scene = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name,
        filename
      };
      scenes = [...settings.scenes, scene];
      item = imageCarouselItem(scene);
    } else {
      item = videoCarouselItem(filename, name);
    }
    if (!persistSettings({ ...settings, scenes, carousel: [...settings.carousel, item] })) return;
    expandedCarouselItemId = item.id;
    renderCarouselSequence();
    addCarouselAssetForm.reset();
    addCarouselAssetForm.hidden = true;
    renderAddAssetFileOptions();
    showMessage(`Added "${name}" to the room carousel.`);
  });

  autoAdvanceVideos.addEventListener("change", () => {
    const nextSettings = { ...settings, autoAdvance: autoAdvanceVideos.checked };
    if (!persistSettings(nextSettings)) {
      autoAdvanceVideos.checked = settings.autoAdvance;
      return;
    }
    showMessage(nextSettings.autoAdvance
      ? "Videos will advance to the next carousel item when they finish."
      : "Automatic video advance is off.");
  });

  document.querySelector("#openStorySetup").addEventListener("click", () => {
    storySceneDialog.showModal();
  });
  document.querySelector("#closeStorySetup").addEventListener("click", () => {
    storySceneDialog.close();
  });

  loadSettings();
  autoAdvanceVideos.checked = settings.autoAdvance;
  renderStoryAssets();
  renderAddAssetFileOptions();
  renderCarouselSequence();

  return { render, setCatalog, resetCarousel };
}
