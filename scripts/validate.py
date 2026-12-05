#!/usr/bin/env python3
"""Check every plugin in plugins/ the way Swiftty's loader would, and keep index.json in step.

    scripts/validate.py            check the plugins and that index.json matches them
    scripts/validate.py --write    also rewrite index.json from the plugins

Needs Python 3. With Node.js on the PATH each plugin is also loaded, its commands, options,
sources and hints are checked, and its handlers are run once in a tab where nothing is going on;
without it only the file's text is checked, and a note says so.
Exits 1 and prints every problem when something is wrong.
"""
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
NAME = re.compile(r"^[a-z0-9_-]+$")
META = ("id", "name", "summary", "symbol")
CALL = re.compile(r"\bswiftty\s*\.\s*plugin\s*\(")
# `  name: "Homebrew",` on a line of its own, as the index needs it.
META_LINE = re.compile(r"""^[ \t]*(id|name|summary|symbol)[ \t]*:[ \t]*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')[ \t]*,?[ \t]*$""", re.M)
# `  async state(tab) {` or `  pills: function…` at the plugin's own level (two spaces in).
OLD = re.compile(r"^ {2}(?:async[ \t]+)?(state|pills)[ \t]*(?:\(|:)", re.M)
problems = []


def problem(where, what):
    problems.append(f"{where}: {what}")


def without_comments(source):
    """The source with // and /* */ comments blanked out, strings left alone."""
    pattern = re.compile(r"""("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|//[^\n]*|/\*.*?\*/""", re.S)
    return pattern.sub(lambda m: m.group(1) or re.sub(r"[^\n]", " ", m.group(0)), source)


def literal(text):
    """The value of a JavaScript string literal with no escapes JSON doesn't have."""
    if text[0] == "'":
        text = '"' + text[1:-1].replace("\\'", "'").replace('"', '\\"') + '"'
    return json.loads(text)


def check_text(path):
    """What can be told from the file's text: one swiftty.plugin call and the index's fields."""
    where = path.name
    try:
        source = without_comments(path.read_text(encoding="utf-8"))
    except UnicodeDecodeError:
        problem(where, "not UTF-8 text")
        return None
    calls = list(CALL.finditer(source))
    if len(calls) != 1:
        problem(where, "the file never calls swiftty.plugin({ … })" if not calls
                else f"swiftty.plugin is called {len(calls)} times; a file is one plugin")
        return None
    for old in OLD.finditer(source, calls[0].end()):
        problem(where, f'"{old.group(1)}" is how plugins worked before events: subscribe in activate() and call tab.setPills() instead')
    meta = {}
    for found in META_LINE.finditer(source, calls[0].end()):
        try:
            meta.setdefault(found.group(1), literal(found.group(2)))
        except json.JSONDecodeError:
            problem(where, f'"{found.group(1)}" must be a plain string')
    for key in META:
        if not meta.get(key):
            problem(where, f'"{key}" is needed, as a plain string on a line of its own (  {key}: "…",), so the plugin can be listed')
    plugin_id = meta.get("id")
    if not plugin_id:
        return None
    if not NAME.match(plugin_id):
        problem(where, '"id" must be lowercase letters, digits, - or _')
    if path.stem != plugin_id:
        problem(where, f"the file must be called {plugin_id}.js, after its id")
    meta["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    return meta if all(meta.get(key) for key in META) else None


# Loads each plugin as Swiftty does (a context with nothing in it but `swiftty` and `console`)
# and checks what it defines. Prints {"file": {"problems": […], "meta": {…}}}.
LOADER = r"""
const fs = require("fs"), path = require("path"), vm = require("vm");
const TINTS = ["accent", "red", "orange", "yellow", "green", "blue", "purple"];
const KINDS = ["command", "subcommand", "option", "file", "folder", "branch", "environment", "value"];
const EVENTS = ["tabOpened", "tabClosed", "prompt", "directoryChanged", "environmentChanged", "commandStarted", "commandFinished"];
const DETAILS = { directoryChanged: { from: "/" }, commandStarted: { command: "true" },
                  commandFinished: { command: "true", exitCode: 0, seconds: 0 } };
const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
const isText = v => typeof v === "string" && v !== "";

async function check(file) {
  const problems = [], problem = (where, what) => { problems.push(where ? `${where}: ${what}` : what); };
  const known = (object, allowed, where) => {
    for (const key of Object.keys(object)) {
      if (!allowed.includes(key)) problem(where, `unknown key "${key}" (allowed: ${allowed.join(", ")})`);
    }
  };
  const definitions = [], handlers = [];
  let activating = false, timers = 0;
  const swiftty = {
    plugin: definition => { definitions.push(definition); },
    on: (event, handler) => {
      if (!activating) problem("", "swiftty.on is called before activate(): subscribe in activate()");
      if (!EVENTS.includes(event)) problem("", `unknown event "${event}" (one of ${EVENTS.join(", ")})`);
      else if (typeof handler !== "function") problem("", `the handler for "${event}" must be a function`);
      else handlers.push([event, handler]);
      return () => {};
    },
    tabs: [],
    fetch: async () => ({ ok: false, status: 0, text: "", error: "not while validating", json: () => null }),
    storage: { get: (key, fallback) => (fallback === undefined ? null : fallback), set() {} },
    lines: text => String(text == null ? "" : text).split("\n").map(line => line.trim()).filter(Boolean),
  };
  const quiet = () => {};
  const globals = { swiftty, console: { log: quiet, info: quiet, warn: quiet, error: quiet, debug: quiet },
                    setTimeout: () => ++timers, setInterval: () => ++timers, clearTimeout: quiet, clearInterval: quiet };
  try {
    vm.runInNewContext(fs.readFileSync(file, "utf8"), globals, { filename: path.basename(file), timeout: 2000 });
  } catch (error) {
    const at = new RegExp(path.basename(file).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ":(\\d+)").exec(String(error.stack || ""));
    return { problems: [`doesn't load: ${error.message}${at ? ` (line ${at[1]})` : ""}`] };
  }
  if (definitions.length !== 1) {
    return { problems: [definitions.length ? "swiftty.plugin is called more than once; a file is one plugin" : "the file never calls swiftty.plugin({ … })"] };
  }
  const plugin = definitions[0];
  if (!isObject(plugin)) return { problems: ["swiftty.plugin takes an object"] };
  for (const old of ["state", "pills"]) {
    if (old in plugin) problem("", `"${old}" is how plugins worked before events: subscribe in activate() and call tab.setPills() instead`);
  }
  known(plugin, ["id", "name", "summary", "symbol", "order", "commands", "activate", "deactivate", "state", "pills"], "");
  for (const key of ["id", "name", "summary", "symbol"]) if (!isText(plugin[key])) problem("", `"${key}" is needed, as a string`);
  for (const key of ["activate", "deactivate"]) {
    if (key in plugin && typeof plugin[key] !== "function") problem("", `"${key}" must be a function`);
  }
  if ("order" in plugin && !(typeof plugin.order === "number" && isFinite(plugin.order))) problem("", '"order" is a number');

  function source(value, where) {
    if (typeof value === "string") {
      if (!["files", "directories", "folders"].includes(value)) {
        problem(where, `unknown source "${value}" (use "files", "directories", a list of words or a function)`);
      }
    } else if (Array.isArray(value)) {
      for (const row of value) {
        if (typeof row === "string") continue;
        if (!isObject(row) || !isText(row.text)) problem(where, "a row is a word or { text, detail, kind, symbol }");
        else known(row, ["text", "detail", "kind", "symbol"], where);
      }
    } else if (typeof value === "function") {
      // Its values are only known in a tab.
    } else if (isObject(value)) {
      known(value, ["values", "kind", "symbol"], where);
      if (Array.isArray(value.values)) source(value.values, where);
      else if (typeof value.values !== "function") problem(where, 'a source needs "values" (a list or a function)');
      if ("kind" in value && !KINDS.includes(value.kind)) problem(where, `unknown kind "${value.kind}" (one of ${KINDS.join(", ")})`);
    } else {
      problem(where, 'a source is "files", "directories", a list, a function or { values, kind, symbol }');
    }
  }

  function summary(object, where) {
    if (object.summary === undefined) return;
    if (typeof object.summary !== "string") problem(where, '"summary" is a string');
    else if (/[^.]\.$/.test(object.summary)) problem(where, "a summary has no full stop at the end");
  }

  function command(spec, where) {
    if (!isObject(spec) || !isText(spec.name)) { problem(where, 'a command needs a "name"'); return; }
    where = `${where} "${spec.name}"`;
    known(spec, ["name", "summary", "aliases", "subcommands", "options", "arguments", "hints"], where);
    summary(spec, where);
    if ("aliases" in spec && !(Array.isArray(spec.aliases) && spec.aliases.every(isText))) problem(where, '"aliases" is a list of strings');
    for (const key of ["subcommands", "options", "arguments", "hints"]) {
      if (key in spec && !Array.isArray(spec[key])) problem(where, `"${key}" must be a list`);
    }
    const list = key => (Array.isArray(spec[key]) ? spec[key] : []);
    list("options").forEach((option, i) => {
      const here = `${where} option ${i + 1}`;
      if (typeof option === "string") {
        if (!option.startsWith("-")) problem(here, 'an option starts with "-"');
        return;
      }
      if (!isObject(option) || !Array.isArray(option.names) || !option.names.length ||
          !option.names.every(name => typeof name === "string" && name.startsWith("-"))) {
        problem(here, '"names" is a list of spellings that start with "-"');
        return;
      }
      known(option, ["names", "summary", "argument", "hint"], here);
      summary(option, here);
      if ("argument" in option) source(option.argument, here);
      if ("hint" in option && !isText(option.hint)) problem(here, '"hint" is a string');
    });
    list("arguments").forEach((value, i) => source(value, `${where} argument ${i + 1}`));
    const hints = list("hints");
    hints.forEach((hint, i) => {
      const here = `${where} hint ${i + 1}`;
      if (isText(hint)) return;
      if (!isObject(hint) || !isText(hint.name)) { problem(here, 'a hint is "name" or { name, summary, optional, repeats, symbol }'); return; }
      known(hint, ["name", "summary", "optional", "repeats", "symbol"], here);
      summary(hint, here);
      for (const flag of ["optional", "repeats"]) {
        if (flag in hint && typeof hint[flag] !== "boolean") problem(here, `"${flag}" is true or false`);
      }
      if (hint.repeats && i !== hints.length - 1) problem(here, "only the last hint can repeat");
    });
    list("subcommands").forEach(sub => command(sub, where));
  }

  if ("commands" in plugin && !Array.isArray(plugin.commands)) problem("", '"commands" must be a list');
  else (plugin.commands || []).forEach(spec => command(spec, "command"));

  // Switch it on and let every handler run once in a tab where nothing is going on: an empty
  // folder, no variables, no programs. None may fail, and what they show must be pills.
  if (typeof plugin.activate === "function") {
    try {
      activating = true;
      plugin.activate();
    } catch (error) {
      problem("activate", `fails: ${error.message}`);
    }
    const tab = {
      id: "validate", cwd: "/nowhere", home: "/nowhere", env: {}, lastExit: null, isLocal: true, host: "This Mac",
      run: async () => ({ ok: false, code: 127, out: "", text: "", lines: [] }),
      read: async () => null, write: async () => false, list: async () => [],
      resolve: p => p, abbreviate: p => p, insert() {}, submit: () => false,
      setPills(pills) {
        if (!Array.isArray(pills)) { problem("setPills", "takes a list of pills ([] for none)"); return; }
        pills.forEach((pill, i) => {
          const here = `pill ${i + 1}`;
          if (!isObject(pill)) { problem(here, "a pill is { text, symbol, tint, help, id, shrinks }"); return; }
          known(pill, ["text", "symbol", "tint", "help", "id", "shrinks", "run"], here);
          if ("text" in pill && typeof pill.text !== "string") problem(here, '"text" is a string');
          if ("tint" in pill && !TINTS.includes(pill.tint)) problem(here, `unknown tint "${pill.tint}"`);
        });
      },
    };
    swiftty.tabs.push(tab);
    for (const [event, handler] of handlers) {
      try {
        await Promise.race([handler(tab, DETAILS[event] || {}),
                            new Promise((_, no) => { const t = setTimeout(() => no(new Error("still running after 2 seconds")), 2000); t.unref(); })]);
      } catch (error) {
        problem(`"${event}" handler`, `fails in a tab where nothing is going on: ${error && error.message}`);
      }
    }
    if (typeof plugin.deactivate === "function") {
      try { plugin.deactivate(); } catch (error) { problem("deactivate", `fails: ${error.message}`); }
    }
  }
  return { problems, meta: { id: plugin.id, name: plugin.name, summary: plugin.summary, symbol: plugin.symbol } };
}

(async () => {
  const results = {};
  for (const file of process.argv.slice(1)) results[path.basename(file)] = await check(file);
  process.stdout.write(JSON.stringify(results));
  process.exit(0);
})();
"""


def check_loaded(paths, metas):
    """Load the plugins in Node.js, when there is one, and check what they define."""
    node = shutil.which("node")
    if not node:
        return False
    run = subprocess.run([node, "-e", LOADER, "--", *map(str, paths)], capture_output=True, text=True)
    if run.returncode != 0:
        problem("validate.py", f"the check in Node.js failed: {run.stderr.strip()}")
        return True
    for name, result in json.loads(run.stdout).items():
        for what in result["problems"]:
            problem(name, what)
        loaded, read = result.get("meta"), metas.get(name)
        if loaded and read:
            for key in META:
                if loaded.get(key) != read[key]:
                    problem(name, f'"{key}" must be a plain string on a line of its own: the index would say '
                                  f'{json.dumps(read[key])}, the plugin says {json.dumps(loaded.get(key))}')
    return True


def main():
    folder = ROOT / "plugins"
    paths = sorted(folder.glob("*.js"))
    for stray in sorted(p for p in folder.iterdir() if p.suffix != ".js" and not p.name.startswith(".")):
        problem(stray.name, "plugins/ holds only <id>.js files")
    metas = {path.name: check_text(path) for path in paths}
    loaded = check_loaded(paths, metas)
    plugins = [meta for meta in metas.values() if meta]
    index = {"version": 1, "plugins": [
        {"id": p["id"], "name": p["name"], "summary": p["summary"], "symbol": p["symbol"], "file": f'plugins/{p["id"]}.js',
         "sha256": p["sha256"]}
        for p in plugins]}
    text = json.dumps(index, indent=2, ensure_ascii=False) + "\n"
    target = ROOT / "index.json"
    if "--write" in sys.argv and not problems:
        target.write_text(text, encoding="utf-8")
    elif not target.exists() or target.read_text(encoding="utf-8") != text:
        problem("index.json", "out of date: run scripts/validate.py --write")
    if problems:
        print("\n".join(dict.fromkeys(problems)))
        sys.exit(1)
    if not loaded:
        print("Node.js isn't installed: the plugins were not loaded, only their text was checked.")
    print(f"{len(plugins)} plugins are fine.")


if __name__ == "__main__":
    main()
