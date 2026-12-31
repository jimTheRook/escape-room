const hintForm = document.querySelector("#hintForm");
const hintText = document.querySelector("#hintText");
const hintSound = document.querySelector("#hintSound");
const hintSoundStatus = document.querySelector("#hintSoundStatus");
const hintScreenStatus = document.querySelector("#hintScreenStatus");
const hintHistory = document.querySelector("#hintHistory");
const savedHintDialog = document.querySelector("#savedHintDialog");
const savedHintForm = document.querySelector("#savedHintForm");
const savedHintName = document.querySelector("#savedHintName");
const savedHintCategory = document.querySelector("#savedHintCategory");
const savedHintCategoryFilter = document.querySelector("#savedHintCategoryFilter");
const savedHintCategories = document.querySelector("#savedHintCategories");
const savedHintText = document.querySelector("#savedHintText");
const saveHintButton = document.querySelector("#saveHintButton");
const cancelHintEditButton = document.querySelector("#cancelHintEdit");
const addSavedHintButton = document.querySelector("#addSavedHint");
const savedHintLibrary = document.querySelector("#savedHintLibrary");
const savedHintSelectionStatus = document.querySelector("#savedHintSelectionStatus");
const sendSavedHintButton = document.querySelector("#sendSavedHint");
const savedHintsStorageKey = "escapeRoomSavedHints";
const builtInSavedHints = [
  {
    id: "builtin-workshop-banter-01",
    name: "Tiny Search Party",
    category: "Workshop Banter",
    text: "The toy soldiers have formed a tiny search party. Try not to let them find everything first."
  },
  {
    id: "builtin-workshop-banter-02",
    name: "Lights Out, Wits On",
    category: "Workshop Banter",
    text: "The workshop lights are out, not your wits. Look for a manual way to move forward."
  },
  {
    id: "builtin-workshop-banter-03",
    name: "Supervisor's Scorecard",
    category: "Workshop Banter",
    text: "That was a gift-wrapped performance. The supervisors award your teamwork five gold stars."
  },
  {
    id: "builtin-workshop-banter-04",
    name: "A New Angle",
    category: "Workshop Banter",
    text: "Your search strategy could use a little more elf. Shake things up and try a new angle."
  },
  {
    id: "builtin-workshop-banter-05",
    name: "Workshop-Approved",
    category: "Workshop Banter",
    text: "Excellent sleuthing, elves. The whole workshop would be impressed with that progress."
  },
  {
    id: "builtin-workshop-banter-06",
    name: "Wrapping Table Challenge",
    category: "Workshop Banter",
    text: "The wrapping table called. It wants its hiding skills back. Keep searching!"
  },
  {
    id: "builtin-workshop-banter-07",
    name: "Clockwork Comeback",
    category: "Workshop Banter",
    text: "The clock is ticking, but this team still has time for a clever comeback."
  },
  {
    id: "builtin-workshop-banter-08",
    name: "Sleigh Crew Cheers",
    category: "Workshop Banter",
    text: "A fine bit of teamwork. The sleigh-loading crew would be proud of you."
  },
  {
    id: "builtin-workshop-banter-09",
    name: "No Power, No Problem",
    category: "Workshop Banter",
    text: "No power, no problem. You're proving that teamwork runs on more than electricity."
  },
  {
    id: "builtin-workshop-banter-10",
    name: "Ready for Takeoff",
    category: "Workshop Banter",
    text: "The presents are ready, and so are you. Keep going and get this crew to the sleigh."
  }
];

export function createHintsController({ control, showMessage }) {
  let locallySentHints = [];
  let savedHints = [];
  let editingSavedHintId = null;
  let selectedSavedHintId = null;
  let savedHintsStorageAvailable = true;

  function loadSavedHints() {
    try {
      const storedHints = localStorage.getItem(savedHintsStorageKey);
      if (storedHints === null) return [];
      const parsedHints = JSON.parse(storedHints);
      if (!Array.isArray(parsedHints) || parsedHints.some((hint) => (
        !hint
        || typeof hint.id !== "string"
        || typeof hint.name !== "string"
        || hint.name.trim().length === 0
        || hint.name.length > 80
        || (hint.category !== undefined && (
          typeof hint.category !== "string"
          || hint.category.trim().length === 0
          || hint.category.length > 80
        ))
        || typeof hint.text !== "string"
        || hint.text.trim().length === 0
        || hint.text.length > 500
      ))) {
        throw new Error("Saved hint data is invalid.");
      }
      return parsedHints.map((hint) => ({ ...hint, category: hint.category || "General" }));
    } catch (error) {
      savedHintsStorageAvailable = false;
      showMessage(`Saved hint library unavailable: ${error.message}`);
      return [];
    }
  }

  function persistSavedHints(nextHints) {
    if (!savedHintsStorageAvailable) {
      showMessage("Cannot update the saved hint library because its stored data could not be read.");
      return false;
    }
    try {
      localStorage.setItem(savedHintsStorageKey, JSON.stringify(nextHints));
      return true;
    } catch (error) {
      showMessage(`Could not save the hint library: ${error.message}`);
      return false;
    }
  }

  function resetSavedHintForm() {
    editingSavedHintId = null;
    savedHintForm.reset();
    saveHintButton.textContent = "Save hint";
  }

  function savedHintCategoryNames() {
    return [...new Set([...builtInSavedHints, ...savedHints].map((hint) => hint.category))]
      .sort((left, right) => left.localeCompare(right));
  }

  function renderSavedHintCategories() {
    const selectedCategory = savedHintCategoryFilter.value;
    const categories = savedHintCategoryNames();
    savedHintCategoryFilter.replaceChildren(new Option("All folders/types", ""));
    savedHintCategories.replaceChildren();
    for (const category of categories) {
      savedHintCategoryFilter.append(new Option(category, category));
      savedHintCategories.append(new Option(category, category));
    }
    savedHintCategoryFilter.value = categories.includes(selectedCategory) ? selectedCategory : "";
  }

  function openSavedHintDialog(hint = null) {
    resetSavedHintForm();
    if (hint) {
      editingSavedHintId = hint.id;
      savedHintName.value = hint.name;
      savedHintCategory.value = hint.category;
      savedHintText.value = hint.text;
      saveHintButton.textContent = "Save changes";
      document.querySelector("#savedHintDialogHeading").textContent = "Edit library hint";
    } else {
      savedHintCategory.value = savedHintCategoryFilter.value || savedHintCategoryNames()[0] || "General";
      document.querySelector("#savedHintDialogHeading").textContent = "Add a library hint";
    }
    savedHintDialog.showModal();
    savedHintName.focus();
  }

  function renderSavedHintLibrary() {
    renderSavedHintCategories();
    savedHintLibrary.replaceChildren();
    const hints = [...builtInSavedHints, ...savedHints];
    if (hints.length === 0) {
      selectedSavedHintId = null;
      sendSavedHintButton.disabled = true;
      savedHintSelectionStatus.textContent = "Add a hint to the library before sending one.";
      const item = document.createElement("li");
      item.textContent = "No saved hints yet. Use + to add one.";
      savedHintLibrary.append(item);
      return;
    }

    const selectedCategory = savedHintCategoryFilter.value;
    const visibleHints = selectedCategory
      ? hints.filter((hint) => hint.category === selectedCategory)
      : hints;
    if (!visibleHints.some((hint) => hint.id === selectedSavedHintId)) selectedSavedHintId = null;
    if (visibleHints.length === 0) {
      sendSavedHintButton.disabled = true;
      savedHintSelectionStatus.textContent = "Select a hint to send it.";
      const item = document.createElement("li");
      item.textContent = "No hints in this folder/type.";
      savedHintLibrary.append(item);
      return;
    }

    for (const hint of visibleHints) {
      const item = document.createElement("li");
      const category = document.createElement("p");
      category.className = "saved-hint-category";
      category.textContent = hint.category;
      const name = document.createElement("h4");
      name.className = "saved-hint-name";
      name.textContent = hint.name;
      const heading = document.createElement("div");
      heading.className = "saved-hint-heading";
      const selection = document.createElement("input");
      selection.type = "radio";
      selection.name = "savedHintSelection";
      selection.checked = hint.id === selectedSavedHintId;
      selection.setAttribute("aria-label", `Select ${hint.name} for sending`);
      selection.addEventListener("change", () => {
        selectedSavedHintId = hint.id;
        sendSavedHintButton.disabled = false;
        savedHintSelectionStatus.textContent = `Selected: ${hint.name}.`;
      });
      heading.append(selection, name);
      const text = document.createElement("p");
      text.className = "saved-hint-text";
      text.textContent = hint.text;
      item.append(category, heading, text);

      if (!builtInSavedHints.some((builtInHint) => builtInHint.id === hint.id)) {
        const actions = document.createElement("div");
        actions.className = "saved-hint-actions";
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => openSavedHintDialog(hint));
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", () => {
          if (!window.confirm(`Delete the saved hint "${hint.name}"?`)) return;
          const nextHints = savedHints.filter((savedHint) => savedHint.id !== hint.id);
          if (!persistSavedHints(nextHints)) return;
          savedHints = nextHints;
          if (selectedSavedHintId === hint.id) selectedSavedHintId = null;
          if (editingSavedHintId === hint.id) resetSavedHintForm();
          renderSavedHintLibrary();
          showMessage("Saved hint deleted.");
        });
        actions.append(editButton, deleteButton);
        item.append(actions);
      }
      savedHintLibrary.append(item);
    }
    const selectedHint = visibleHints.find((hint) => hint.id === selectedSavedHintId);
    sendSavedHintButton.disabled = !selectedHint;
    savedHintSelectionStatus.textContent = selectedHint
      ? `Selected: ${selectedHint.name}.`
      : "Select a hint to send it.";
  }

  function renderHintHistory(state) {
    const history = Array.isArray(state.hintHistory) ? [...state.hintHistory] : [];
    if (!state.hint && history.length === 0 && state.mediaCommand?.action === "stop") {
      clearLocallySentHints();
    }
    for (const entry of locallySentHints) {
      if (!history.some((serverEntry) => serverEntry.revision === entry.revision && serverEntry.text === entry.text)) {
        history.push(entry);
      }
    }
    if (history.length > 50) history.splice(0, history.length - 50);
    const activeRevision = state.hintRevision;
    const activeHint = Boolean(state.hint);
    hintScreenStatus.textContent = activeHint
      ? `Currently on the room screen: ${state.hint}`
      : "No hint is currently on the room screen.";

    hintHistory.replaceChildren();
    if (history.length === 0) {
      const emptyItem = document.createElement("li");
      emptyItem.textContent = "No hints sent yet.";
      hintHistory.append(emptyItem);
      return;
    }

    for (const entry of [...history].reverse()) {
      const item = document.createElement("li");
      const text = document.createElement("span");
      text.textContent = entry.text;
      const status = document.createElement("span");
      const isVisible = activeHint && entry.revision === activeRevision;
      status.className = `hint-entry-status${isVisible ? " is-visible" : ""}`;
      if (isVisible) {
        status.setAttribute("role", "img");
        status.setAttribute("aria-label", "Currently displayed on the room screen");
        status.title = "Currently displayed on the room screen";
        status.textContent = "✓";
      } else {
        status.textContent = "Cleared";
      }
      item.append(text, status);
      hintHistory.append(item);
    }
  }

  hintForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await control({
        action: "hint",
        text: hintText.value,
        soundEffect: hintSound.value
      });
      hintText.value = "";
    } catch (error) {
      showMessage(error.message);
    }
  });

  sendSavedHintButton.addEventListener("click", async () => {
    const selectedCategory = savedHintCategoryFilter.value;
    const hint = [...builtInSavedHints, ...savedHints].find((savedHint) => (
      savedHint.id === selectedSavedHintId
      && (!selectedCategory || savedHint.category === selectedCategory)
    ));
    if (!hint) {
      selectedSavedHintId = null;
      renderSavedHintLibrary();
      showMessage("Select a saved hint before sending.");
      return;
    }
    try {
      await control({ action: "hint", text: hint.text, soundEffect: hintSound.value });
    } catch (error) {
      showMessage(error.message);
    }
  });

  savedHintForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = savedHintName.value.trim();
    const category = savedHintCategory.value.trim();
    const text = savedHintText.value.trim();
    if (!name || name.length > 80 || !category || category.length > 80 || !text || text.length > 500) {
      showMessage("Enter a hint name and folder/type (up to 80 characters each) and hint text (up to 500 characters).");
      return;
    }

    const isEditing = Boolean(editingSavedHintId);
    const hintId = editingSavedHintId || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const nextHints = editingSavedHintId
      ? savedHints.map((hint) => (hint.id === editingSavedHintId ? { ...hint, name, category, text } : hint))
      : [...savedHints, { id: hintId, name, category, text }];
    if (!persistSavedHints(nextHints)) return;
    savedHints = nextHints;
    selectedSavedHintId = hintId;
    renderSavedHintCategories();
    savedHintCategoryFilter.value = category;
    savedHintDialog.close();
    renderSavedHintLibrary();
    showMessage(isEditing ? "Saved hint updated." : "Hint added to the library.");
  });

  savedHintDialog.addEventListener("close", resetSavedHintForm);
  addSavedHintButton.addEventListener("click", () => openSavedHintDialog());
  cancelHintEditButton.addEventListener("click", () => savedHintDialog.close());
  savedHintCategoryFilter.addEventListener("change", renderSavedHintLibrary);
  document.querySelector("#clearHint").addEventListener("click", async () => {
    try {
      await control({ action: "clearHint" });
    } catch (error) {
      showMessage(error.message);
    }
  });

  function recordLocallySentHint(state) {
    locallySentHints.push({ text: state.hint, revision: state.hintRevision });
    if (locallySentHints.length > 50) locallySentHints.shift();
  }

  function clearLocallySentHints() {
    locallySentHints = [];
  }

  function setSoundEffectsLoading() {
    hintSoundStatus.textContent = "Loading sound effects...";
  }

  function setSoundEffects(files) {
    hintSound.replaceChildren(new Option("No sound", ""));
    for (const filename of files) hintSound.append(new Option(filename, filename));
    hintSoundStatus.textContent = files.length
      ? "The selected sound plays with each new hint."
      : "No supported sound effects found.";
  }

  function setSoundEffectsError(error) {
    hintSoundStatus.textContent = error.message;
  }

  savedHints = loadSavedHints();
  renderSavedHintLibrary();

  return {
    recordLocallySentHint,
    clearLocallySentHints,
    render: renderHintHistory,
    setSoundEffects,
    setSoundEffectsError,
    setSoundEffectsLoading
  };
}
