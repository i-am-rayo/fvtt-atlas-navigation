/** Presentation-only helpers for Atlas record windows (Map Marker, Road, Territory).
 * They never read or write documents or settings. */
export const ATLAS_RECORD_WINDOW = { width: 630, height: 720 };
const RECORD_WINDOW_ID = /^fvtt-atlas-(?:road-settings|map-marker-settings|territory-settings)-/;
const WINDOW_KIND = /^fvtt-atlas-(road|map-marker|territory)-settings-/;
const TYPE_ORDER = [/dot/i, /font awesome/i, /foundry|custom|image/i];
const COLLAPSE_STORE = "atlas-ui-collapsed-sections";
/** A section is collapsible when it holds appearance controls. */
const APPEARANCE_CONTROLS = 'input[type="color"], .atlas-number-range, .atlas-settings-segmented-choice, .atlas-marker-display-choices';

/** One default size for every record window, clamped to the viewport. */
export function recordWindowSize(viewport = {
  width: globalThis.innerWidth ?? 1280, height: globalThis.innerHeight ?? 900
}) {
  return {
    width: Math.max(390, Math.min(ATLAS_RECORD_WINDOW.width, viewport.width - 40)),
    height: Math.max(450, Math.min(ATLAS_RECORD_WINDOW.height, viewport.height - 60))
  };
}

export function isRecordWindowId(id) {
  return RECORD_WINDOW_ID.test(String(id ?? ""));
}

/** "road", "map-marker" or "territory" for a record window id, else null. */
export function windowKind(id) {
  return WINDOW_KIND.exec(String(id ?? ""))?.[1] ?? null;
}

/** Storage key for a section's collapsed state: the same section is remembered per window kind. */
export function collapseStateKey(kind, title) {
  return `${kind}:${String(title ?? "").trim().toLowerCase()}`;
}

/** Whether a section starts collapsed.
 *   creating a new item: always open, so everything can be set up
 *   editing an existing item: the section's remembered state, else closed
 *   mode not known: the remembered state, else open (never hides anything unasked) */
export function initialCollapsed({ mode, remembered } = {}) {
  if (mode === "create") return false;
  if (typeof remembered === "boolean") return remembered;
  return mode === "edit";
}

/** True when a computed CSS color is see-through (so the next ancestor decides). */
export function isTransparentColor(color) {
  const value = String(color ?? "").trim().toLowerCase();
  if (!value || value === "transparent") return true;
  const match = /^rgba?\(([^)]*)\)$/.exec(value);
  if (!match) return false;
  const parts = match[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length >= 4 && Number.parseFloat(parts[3]) === 0;
}

/** The first opaque background color found going up from an element. */
function frozenBackground(element) {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const color = globalThis.getComputedStyle?.(node)?.backgroundColor;
    if (color && !isTransparentColor(color)) return color;
  }
  return null;
}

/** First render only, so a window the GM resized is never reset. */
export function applyRecordWindowDefaults(app, options) {
  if (!options?.isFirstRender || !isRecordWindowId(app?.id)) return false;
  app.setPosition?.(recordWindowSize());
  return true;
}

/** Replace the three-choice Map Marker icon type drop-down with toggle buttons.
 * The native select stays in the form and receives change events, so the
 * editor's own handlers, drafts and Save are unchanged. */
export function enhanceMarkerTypeToggle(root) {
  const select = root?.querySelector?.("select#atlas-checkpoint-marker-type");
  if (!select || select.dataset.atlasToggle) return false;
  const options = [...select.options];
  if (options.length < 2 || options.length > 4) return false;
  const rank = option => {
    const index = TYPE_ORDER.findIndex(pattern => pattern.test(option.textContent));
    return index < 0 ? TYPE_ORDER.length : index;
  };
  const ordered = options.map((option, index) => ({ option, index }))
    .sort((a, b) => rank(a.option) - rank(b.option) || a.index - b.index);
  const group = document.createElement("div");
  group.className = "atlas-marker-display-choices atlas-settings-segmented-choice atlas-select-toggle";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Marker icon type");
  const buttons = new Map();
  const sync = () => {
    for (const [value, button] of buttons) {
      button.setAttribute("aria-pressed", String(select.value === value));
      button.disabled = select.disabled;
    }
  };
  for (const { option } of ordered) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = option.textContent;
    button.addEventListener("click", () => {
      if (select.disabled || select.value === option.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      sync();
    });
    buttons.set(option.value, button);
    group.appendChild(button);
  }
  select.addEventListener("change", sync);
  select.dataset.atlasToggle = "1";
  select.hidden = true;
  select.after(group);
  sync();
  return true;
}

function readCollapsed() {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(COLLAPSE_STORE) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch { return {}; }
}

function writeCollapsed(map) {
  try { globalThis.localStorage?.setItem(COLLAPSE_STORE, JSON.stringify(map)); } catch { /* storage unavailable */ }
}

/** Freeze the Map preview like a spreadsheet's first row, and let each
 * appearance section collapse. The window's `data-atlas-mode` ("create" or
 * "edit") and the last choice remembered on this device decide the starting
 * state (see `initialCollapsed`). Nothing is removed from the form, so hidden
 * fields still save. Safe to call repeatedly: handled sections are marked. */
let nextSectionId=0;
export function enhanceAppearanceSections(root, kind) {
  if (!root?.querySelectorAll || !kind) return 0;
  const mode = root.dataset?.atlasMode;
  const collapsed = readCollapsed();
  let count = 0;
  for (const fieldset of root.querySelectorAll("fieldset")) {
    if (fieldset.dataset.atlasSection || fieldset.closest?.("[data-atlas-static-sections]")) continue;
    const legend = fieldset.querySelector(":scope > legend");
    if (!legend) continue;
    const title = legend.textContent.trim();
    if (/^map preview$/i.test(title)) {
      fieldset.dataset.atlasSection = "preview";
      const background = frozenBackground(fieldset);
      if (background) fieldset.style.setProperty("--atlas-frozen-bg", background);
      continue;
    }
    if (fieldset.parentElement?.closest("fieldset")) continue;
    if (!fieldset.querySelector(APPEARANCE_CONTROLS)) continue;
    fieldset.dataset.atlasSection = "collapsible";
    const key = collapseStateKey(kind, title);
    const apply = value => {
      if (value) fieldset.dataset.atlasCollapsed = "true";
      else delete fieldset.dataset.atlasCollapsed;
      legend.setAttribute("aria-expanded", String(!value));
      arrow.textContent=value?"▸":"▾";
    };
    const arrow=document.createElement("span");
    arrow.className="atlas-settings-section-arrow";arrow.setAttribute("aria-hidden","true");
    legend.appendChild(arrow);
    legend.tabIndex = 0;
    legend.setAttribute("role", "button");
    if(!fieldset.id)fieldset.id="atlas-settings-section-"+(++nextSectionId);
    legend.setAttribute("aria-controls",fieldset.id);
    apply(initialCollapsed({ mode, remembered: typeof collapsed[key] === "boolean" ? collapsed[key] : undefined }));
    const toggle = () => {
      const next = fieldset.dataset.atlasCollapsed !== "true";
      apply(next);
      const map = readCollapsed();
      map[key] = next;
      writeCollapsed(map);
    };
    legend.addEventListener("click", toggle);
    legend.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(); }
    });
    count++;
  }
  return count;
}

/** Best effort until each window states its mode itself: the Map Marker editor
 * keeps the `createDraft` it was opened with. Windows that already carry
 * `data-atlas-mode` are left alone. */
function markMode(app, element) {
  if (!element?.dataset || element.dataset.atlasMode) return;
  if (windowKind(app?.id) === "map-marker" && app && "createDraft" in app)
    element.dataset.atlasMode = app.createDraft ? "create" : "edit";
}

const observed = new WeakSet();

/** Windows re-draw parts of themselves while you edit; enhance what they add. */
function keepEnhanced(element, kind) {
  if (!element || observed.has(element) || typeof MutationObserver === "undefined") return;
  observed.add(element);
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      enhanceMarkerTypeToggle(element);
      enhanceAppearanceSections(element, kind);
    });
  }).observe(element, { childList: true, subtree: true });
}

if (typeof Hooks !== "undefined") {
  Hooks.on("renderApplicationV2", (app, element, context, options) => {
    applyRecordWindowDefaults(app, options);
    enhanceMarkerTypeToggle(element);
    const kind = windowKind(app?.id);
    if (kind) {
      markMode(app, element);
      enhanceAppearanceSections(element, kind);
      keepEnhanced(element, kind);
    }
  });
}
