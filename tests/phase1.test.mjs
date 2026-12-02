import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readJson = async (path) =>
  JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));

test("module manifest declares a v14 system-agnostic module shell", async () => {
  const manifest = await readJson("../module.json");
  const packageInfo = await readJson("../package.json");

  assert.equal(manifest.id, "fvtt-atlas-navigation");
  assert.equal(manifest.type, "module");
  assert.equal(manifest.version, packageInfo.version);
  assert.equal(manifest.compatibility.minimum, "14");
  assert.equal(manifest.compatibility.verified, undefined);
  assert.deepEqual(manifest.esmodules, [
    "scripts/main.js", "scripts/atlas-announcement-settings.js"
  ], "the optional preview entry is independent of the main gameplay module");
  assert.equal("system" in manifest, false);
  assert.equal("relationships" in manifest, false);
  const manifestUrl = new URL(manifest.manifest);
  const downloadUrl = new URL(manifest.download);
  assert.equal(manifestUrl.hostname, "raw.githubusercontent.com");
  assert.equal(downloadUrl.hostname, "github.com");
  const manifestMatch = manifestUrl.pathname.match(
    /^\/i-am-rayo\/fvtt-atlas-navigation\/refs\/heads\/(.+)\/module\.json$/
  );
  const downloadMatch = downloadUrl.pathname.match(
    /^\/i-am-rayo\/fvtt-atlas-navigation\/archive\/refs\/heads\/(.+)\.zip$/
  );
  assert.ok(manifestMatch, "manifest must point to a repository branch");
  assert.ok(downloadMatch, "download must point to a repository branch");
  assert.equal(downloadMatch[1], manifestMatch[1],
    "manifest and download must reference the same branch");
  assert.ok(manifest.manifest.endsWith("/module.json"));
  assert.ok(manifest.download.endsWith(".zip"));

  for (const path of manifest.esmodules) {
    await readFile(new URL("../" + path, import.meta.url));
  }
  for (const language of manifest.languages) {
    await readJson("../" + language.path);
  }
});

test("module init registers World travel and appearance menus without an obsolete startup popup", async () => {
  const language = await readJson("../lang/en.json");
  const events = new Map();
  const registrations = [];
  const menus = [];
  const notices = [];
  const originalHooks = globalThis.Hooks;
  const originalGame = globalThis.game;
  const originalUi = globalThis.ui;
  const originalFoundry = globalThis.foundry;

  try {
    globalThis.foundry = { applications: { api: {
      DialogV2: class {}, ApplicationV2: class {}
    } } };
    globalThis.Hooks = {
      once(name, callback) {
        assert.equal(events.has(name), false);
        events.set(name, callback);
      },
      on(name, callback) {
        // Foundry Hooks.on supports multiple independent listeners for the
        // same canvas/document event (including the Atlas Layers observer).
        if (!events.has(name)) events.set(name, callback);
      }
    };

    globalThis.game = {
      user: { isGM: false },
      i18n: { localize: (key) => language[key] ?? key },
      settings: {
        register: (...args) => registrations.push(args),
        registerMenu: (...args) => menus.push(args),
        get: () => null
      }
    };
    globalThis.ui = {
      notifications: { info: (message) => notices.push(message) }
    };

    await import("../scripts/main.js");

    assert.equal(typeof events.get("init"), "function");
    assert.equal(typeof events.get("ready"), "function");
    events.get("init")();

    const worldKeys = ["guidedTransportationCatalog", "corridorTravelPresets", "checkpointPresets", "territoryAppearancePresets", "roadCurvature", "roadAppearanceDefaults"];
    for (const key of worldKeys) {
      const matches = registrations.filter(([, registered]) => registered === key);
      assert.equal(matches.length, 1, key + " is registered once");
      const [namespace, , options] = matches[0];
      assert.equal(namespace, "fvtt-atlas-navigation");
      assert.equal(options.scope, "world");
      assert.equal(options.config, key === "roadCurvature");
      assert.equal(options.type, key === "roadCurvature" ? String : Object);
    }
    assert.deepEqual(menus.map(([, key]) => key),
      ["atlasTransportationPresetsMenu", "atlasTravelPresetsMenu", "checkpointPresetMenu", "territoryPresetMenu", "atlasRoadAppearanceMenu"]);
    assert.ok(menus.every(([namespace, , options]) =>
      namespace === "fvtt-atlas-navigation" && options.restricted));
    // Atlas Workspace is the only Scene authoring entrypoint. Neither
    // native SceneConfig tab registration nor an in-sheet Atlas injection
    // should be installed, even for GMs.
    assert.equal(events.has("renderSceneConfig"),false);
    assert.equal(events.has("closeSceneConfig"),false);

    events.get("ready")();
    assert.equal(notices.length, 0);

    globalThis.game.user.isGM = true;
    events.get("ready")();
    assert.equal(events.has("renderSceneConfig"),false,
      "GM ready must not register a native Atlas Scene tab");
    assert.deepEqual(notices, [], "no GM startup confirmation is displayed");
  } finally {
    globalThis.Hooks = originalHooks;
    globalThis.game = originalGame;
    globalThis.ui = originalUi;
    globalThis.foundry = originalFoundry;
  }
});
