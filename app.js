const STORAGE_KEY = "daily-state-mvp-v1";
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

/**
 * @typedef {Object} DayEntry
 * @property {string} date
 * @property {number} score
 * @property {string[]} tags
 * @property {string=} note
 */

/**
 * @typedef {Object} AppState
 * @property {Record<string, DayEntry>} entries
 * @property {{id:string,name:string}[]} tags
 */

/** @type {AppState} */
let state = loadState();
let currentViewDate = new Date();
let selectedDate = null;

const monthLabel = document.getElementById("monthLabel");
const prevMonthBtn = document.getElementById("prevMonthBtn");
const nextMonthBtn = document.getElementById("nextMonthBtn");
const weekdayRow = document.getElementById("weekdayRow");
const calendarGrid = document.getElementById("calendarGrid");
const editorPanel = document.getElementById("editorPanel");
const closeEditorBtn = document.getElementById("closeEditorBtn");
const editorDateLabel = document.getElementById("editorDateLabel");
const scoreInput = document.getElementById("scoreInput");
const scoreValue = document.getElementById("scoreValue");
const selectedTags = document.getElementById("selectedTags");
const newTagInput = document.getElementById("newTagInput");
const addTagBtn = document.getElementById("addTagBtn");
const tagList = document.getElementById("tagList");
const noteInput = document.getElementById("noteInput");
const hoverCard = document.getElementById("hoverCard");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importFileInput = document.getElementById("importFileInput");

init();

function init() {
  renderWeekdays();
  renderCalendar();
  bindEvents();
}

function bindEvents() {
  prevMonthBtn.addEventListener("click", () => {
    currentViewDate = new Date(currentViewDate.getFullYear(), currentViewDate.getMonth() - 1, 1);
    renderCalendar();
  });

  nextMonthBtn.addEventListener("click", () => {
    currentViewDate = new Date(currentViewDate.getFullYear(), currentViewDate.getMonth() + 1, 1);
    renderCalendar();
  });

  closeEditorBtn.addEventListener("click", closeEditor);

  scoreInput.addEventListener("input", () => {
    scoreValue.textContent = scoreInput.value;
    saveCurrentEditingEntry();
  });

  noteInput.addEventListener("input", () => {
    saveCurrentEditingEntry();
  });

  addTagBtn.addEventListener("click", addTagFromInput);
  newTagInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addTagFromInput();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeEditor();
  });

  exportBtn.addEventListener("click", exportAsJson);
  importBtn.addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", importFromJsonFile);
}

function renderWeekdays() {
  weekdayRow.innerHTML = "";
  WEEKDAYS.forEach((day) => {
    const node = document.createElement("div");
    node.className = "weekday";
    node.textContent = day;
    weekdayRow.appendChild(node);
  });
}

function renderCalendar() {
  calendarGrid.innerHTML = "";

  const year = currentViewDate.getFullYear();
  const month = currentViewDate.getMonth();
  monthLabel.textContent = `${year} 年 ${month + 1} 月`;

  const firstDay = new Date(year, month, 1);
  const startWeekDay = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const totalCells = Math.ceil((startWeekDay + daysInMonth) / 7) * 7;

  for (let idx = 0; idx < totalCells; idx += 1) {
    const dayOffset = idx - startWeekDay + 1;
    let dateObj;
    let outsideMonth = false;

    if (dayOffset <= 0) {
      dateObj = new Date(year, month - 1, prevMonthDays + dayOffset);
      outsideMonth = true;
    } else if (dayOffset > daysInMonth) {
      dateObj = new Date(year, month + 1, dayOffset - daysInMonth);
      outsideMonth = true;
    } else {
      dateObj = new Date(year, month, dayOffset);
    }

    const dateKey = toDateKey(dateObj);
    const entry = state.entries[dateKey] || null;

    const cell = document.createElement("button");
    cell.className = "day-cell" + (outsideMonth ? " outside-month" : "");
    cell.type = "button";
    cell.dataset.date = dateKey;
    cell.style.background = getColor(entry ? entry.score : null);
    cell.textContent = String(dateObj.getDate());
    cell.setAttribute("aria-label", dateKey);

    cell.addEventListener("click", () => {
      openEditor(dateKey);
    });

    cell.addEventListener("mouseenter", (event) => showHover(event, dateKey));
    cell.addEventListener("mousemove", positionHover);
    cell.addEventListener("mouseleave", hideHover);

    calendarGrid.appendChild(cell);
  }
}

function openEditor(dateKey) {
  selectedDate = dateKey;
  const created = ensureEntryExists(dateKey);
  if (created) {
    saveState();
    renderCalendar();
  }

  editorPanel.classList.add("open");
  editorPanel.setAttribute("aria-hidden", "false");

  const entry = state.entries[dateKey];
  editorDateLabel.textContent = dateKey;
  scoreInput.value = String(entry.score);
  scoreValue.textContent = String(entry.score);
  noteInput.value = entry.note ?? "";

  renderTagList();
  renderSelectedTags();
}

function closeEditor() {
  selectedDate = null;
  editorPanel.classList.remove("open");
  editorPanel.setAttribute("aria-hidden", "true");
}

function renderTagList() {
  tagList.innerHTML = "";
  const currentTags = selectedDate ? state.entries[selectedDate]?.tags ?? [] : [];

  state.tags.forEach((tag) => {
    const row = document.createElement("div");
    row.className = "tag-item";

    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = currentTags.includes(tag.name);
    checkbox.addEventListener("change", () => {
      if (!selectedDate) return;

      const nextSet = new Set(state.entries[selectedDate]?.tags ?? []);
      if (checkbox.checked) nextSet.add(tag.name);
      else nextSet.delete(tag.name);

      ensureEntryExists(selectedDate);
      state.entries[selectedDate].tags = Array.from(nextSet);
      saveState();
      renderSelectedTags();
      renderCalendar();
    });

    label.appendChild(checkbox);
    label.append(` ${tag.name}`);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "删除";
    delBtn.addEventListener("click", () => {
      deleteTag(tag.id);
    });

    row.appendChild(label);
    row.appendChild(delBtn);
    tagList.appendChild(row);
  });
}

function renderSelectedTags() {
  selectedTags.innerHTML = "";
  if (!selectedDate) return;

  const tags = state.entries[selectedDate]?.tags ?? [];
  if (!tags.length) {
    selectedTags.textContent = "暂无已选 tag";
    return;
  }

  tags.forEach((tag) => {
    const badge = document.createElement("span");
    badge.className = "tag-badge";
    badge.textContent = tag;
    selectedTags.appendChild(badge);
  });
}

function addTagFromInput() {
  const name = newTagInput.value.trim();
  if (!name) return;

  const exists = state.tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase());
  if (exists) {
    newTagInput.value = "";
    return;
  }

  state.tags.push({ id: createId(), name });
  saveState();
  newTagInput.value = "";
  renderTagList();
}

function deleteTag(tagId) {
  const target = state.tags.find((tag) => tag.id === tagId);
  if (!target) return;

  state.tags = state.tags.filter((tag) => tag.id !== tagId);
  Object.values(state.entries).forEach((entry) => {
    entry.tags = entry.tags.filter((name) => name !== target.name);
  });
  saveState();
  renderTagList();
  renderSelectedTags();
  renderCalendar();
}

function saveCurrentEditingEntry() {
  if (!selectedDate) return;
  ensureEntryExists(selectedDate);

  const nextScore = Number(scoreInput.value);
  state.entries[selectedDate].score = clampScore(nextScore);
  state.entries[selectedDate].note = noteInput.value;
  saveState();
  renderCalendar();
}

function ensureEntryExists(dateKey) {
  if (state.entries[dateKey]) return false;
  state.entries[dateKey] = {
    date: dateKey,
    score: 5,
    tags: [],
    note: ""
  };
  return true;
}

function showHover(event, dateKey) {
  const entry = state.entries[dateKey];
  if (!entry) return;

  hoverCard.innerHTML = "";
  const scoreLine = document.createElement("div");
  scoreLine.textContent = `Score: ${entry.score}`;
  hoverCard.appendChild(scoreLine);

  const tagsWrap = document.createElement("div");
  tagsWrap.className = "hover-tags";
  if (entry.tags.length === 0) {
    const none = document.createElement("span");
    none.textContent = "No tags";
    tagsWrap.appendChild(none);
  } else {
    entry.tags.forEach((name) => {
      const tag = document.createElement("span");
      tag.className = "hover-tag";
      tag.textContent = name;
      tagsWrap.appendChild(tag);
    });
  }
  hoverCard.appendChild(tagsWrap);

  hoverCard.classList.add("show");
  hoverCard.setAttribute("aria-hidden", "false");
  positionHover(event);
}

function positionHover(event) {
  hoverCard.style.left = `${event.clientX + 14}px`;
  hoverCard.style.top = `${event.clientY + 14}px`;
}

function hideHover() {
  hoverCard.classList.remove("show");
  hoverCard.setAttribute("aria-hidden", "true");
}

function clampScore(score) {
  if (!Number.isFinite(score)) return 5;
  return Math.min(10, Math.max(1, Math.round(score)));
}

function getColor(score) {
  if (!score) return "#ffffff";
  const hue = ((score - 1) / 9) * 120;
  return `hsl(${hue}, 70%, 60%)`;
}

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return defaultState();
    return {
      entries: parsed.entries ?? {},
      tags: parsed.tags ?? defaultTags()
    };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function exportAsJson() {
  const content = JSON.stringify(state, null, 2);
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const stamp = toDateKey(new Date());
  anchor.href = url;
  anchor.download = `humi-backup-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function importFromJsonFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    state = normalizeState(parsed);
    saveState();
    renderCalendar();
    if (selectedDate) openEditor(selectedDate);
  } catch {
    alert("导入失败：JSON 格式不正确或数据结构无效。");
  } finally {
    importFileInput.value = "";
  }
}

function defaultState() {
  return {
    entries: {},
    tags: defaultTags()
  };
}

function normalizeState(input) {
  if (!input || typeof input !== "object") throw new Error("invalid");

  const safeTags = Array.isArray(input.tags)
    ? input.tags
        .filter((item) => item && typeof item.name === "string")
        .map((item) => ({
          id: typeof item.id === "string" && item.id ? item.id : createId(),
          name: item.name.trim()
        }))
        .filter((item) => item.name.length > 0)
    : defaultTags();

  const safeEntries = {};
  if (input.entries && typeof input.entries === "object") {
    Object.entries(input.entries).forEach(([dateKey, rawEntry]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
      if (!rawEntry || typeof rawEntry !== "object") return;

      const score = clampScore(Number(rawEntry.score));
      const tags = Array.isArray(rawEntry.tags)
        ? rawEntry.tags.filter((name) => typeof name === "string" && name.trim()).map((name) => name.trim())
        : [];
      const note = typeof rawEntry.note === "string" ? rawEntry.note : "";

      safeEntries[dateKey] = {
        date: dateKey,
        score,
        tags: Array.from(new Set(tags)),
        note
      };
    });
  }

  return {
    entries: safeEntries,
    tags: safeTags.length ? safeTags : defaultTags()
  };
}

function defaultTags() {
  return [
    { id: createId(), name: "burnout" },
    { id: createId(), name: "tired" },
    { id: createId(), name: "focused" },
    { id: createId(), name: "social" },
    { id: createId(), name: "procrastination" }
  ];
}
