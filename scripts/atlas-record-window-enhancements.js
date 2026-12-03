/** Presentation-only helpers for Atlas record windows (Map Marker, Road, Territory).
 * They never read or write documents or settings. */
export const ATLAS_RECORD_WINDOW = { width: 630, height: 720 };
const RECORD_WINDOW_ID = /^fvtt-atlas-(?:road-settings|map-marker-settings|territory-settings)-/;
const TYPE_ORDER = [/dot/i, /font awesome/i, /foundry|custom|image/i];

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

/** First render only, so a window the GM resized is never reset. */
export function applyRecordWindowDefaults(app, options) {
  if (!options?.isFirstRender || !isRecordWindowId(app?.id)) return false;
  app.setPosition?.(recordWindowSize());
  return true;
}

/** Replace the three-choice Map Marker icon type drop-down with toggle buttons.
 * The native select stays in the form and receives change events, so the
 * editor's own handlers, drafts and Save are unchanged. The icon picker button
 * moves into the Marker row (picker | Size | Color | Border | Border color). */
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
  // The picker keeps its own visibility logic; only its position changes.
  const picker = root.querySelector(".atlas-checkpoint-icon-selector");
  const toolbar = root.querySelector(".atlas-marker-style-toolbar");
  if (picker && toolbar && !toolbar.contains(picker)) toolbar.prepend(picker);
  sync();
  return true;
}

if (typeof Hooks !== "undefined") {
  Hooks.on("renderApplicationV2", (app, element, context, options) => {
    applyRecordWindowDefaults(app, options);
    enhanceMarkerTypeToggle(element);
  });
}
