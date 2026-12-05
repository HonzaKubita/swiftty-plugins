#!/usr/bin/env python3
"""Check every plugin in plugins/ the way Swiftty's loader would, and keep index.json in step.

    scripts/validate.py            check the plugins and that index.json matches them
    scripts/validate.py --write    also rewrite index.json from the plugins

Needs only Python 3 and /bin/sh. Exits 1 and prints every problem when something is wrong.
"""
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
NAME = re.compile(r"^[a-z0-9_-]+$")
BUILT_IN = {"core", "git", "conda"}
TINTS = {"secondary", "accent", "red", "orange", "yellow", "green", "blue", "purple"}
problems = []


def problem(where, what):
    problems.append(f"{where}: {what}")


def known(obj, allowed, where):
    for key in obj:
        if key not in allowed:
            problem(where, f'unknown key "{key}" (allowed: {", ".join(sorted(allowed))})')


def probe_key(name, plugin):
    """A probe named in the file, or "other.probe" for another plugin's."""
    return name if "." in name else f'{plugin["id"]}.{name}'


def check_source(source, plugin, where):
    if isinstance(source, str):
        if source not in ("files", "directories", "folders"):
            problem(where, f'unknown source "{source}" (use "files", "directories", {{"values": […]}} or {{"probe": "name"}})')
        return
    if not isinstance(source, dict):
        problem(where, "a source is a string or an object")
        return
    known(source, {"values", "probe", "symbol"}, where)
    if "values" in source:
        if not isinstance(source["values"], list) or not all(isinstance(v, str) for v in source["values"]):
            problem(where, '"values" is a list of strings')
    elif "probe" in source:
        name = source["probe"]
        if "." not in name and name not in plugin.get("probes", {}):
            problem(where, f'no probe called "{name}" in this plugin')
    else:
        problem(where, 'a source needs "values" or "probe"')


def check_hint(hint, where):
    if isinstance(hint, str):
        return
    if not isinstance(hint, dict) or not isinstance(hint.get("name"), str) or not hint["name"]:
        problem(where, 'a hint is "name" or { "name": …, "summary": …, "optional": …, "repeats": …, "symbol": … }')
        return
    known(hint, {"name", "summary", "optional", "repeats", "symbol"}, where)
    for flag in ("optional", "repeats"):
        if flag in hint and not isinstance(hint[flag], bool):
            problem(where, f'"{flag}" is true or false')
    if hint.get("summary", "x").endswith("."):
        problem(where, "a hint's summary has no full stop at the end")


def check_command(command, plugin, where):
    if not isinstance(command, dict) or not isinstance(command.get("name"), str) or not command["name"]:
        problem(where, 'a command needs a "name"')
        return
    where = f'{where} "{command["name"]}"'
    known(command, {"name", "summary", "aliases", "subcommands", "options", "arguments", "hints"}, where)
    for i, option in enumerate(command.get("options", [])):
        here = f"{where} option {i + 1}"
        names = option.get("names") if isinstance(option, dict) else None
        if not isinstance(names, list) or not names or not all(isinstance(n, str) and n.startswith("-") for n in names):
            problem(here, '"names" is a list of spellings that start with "-"')
            continue
        known(option, {"names", "summary", "argument", "hint"}, here)
        if "argument" in option:
            check_source(option["argument"], plugin, here)
    for i, source in enumerate(command.get("arguments") or []):
        check_source(source, plugin, f"{where} argument {i + 1}")
    hints = command.get("hints", [])
    for i, hint in enumerate(hints):
        check_hint(hint, f"{where} hint {i + 1}")
        if isinstance(hint, dict) and hint.get("repeats") and i != len(hints) - 1:
            problem(f"{where} hint {i + 1}", "only the last hint can repeat")
    for sub in command.get("subcommands", []):
        check_command(sub, plugin, where)


def check_plugin(path):
    where = path.name
    try:
        plugin = json.loads(path.read_text())
    except json.JSONDecodeError as error:
        problem(where, f"not valid JSON: {error}")
        return None
    if not isinstance(plugin, dict) or not isinstance(plugin.get("id"), str):
        problem(where, 'missing "id"')
        return None
    known(plugin, {"id", "name", "summary", "symbol", "probes", "pills", "commands"}, where)
    if not NAME.match(plugin["id"]):
        problem(where, '"id" must be lowercase letters, digits, - or _')
    if plugin["id"] in BUILT_IN:
        problem(where, f'"{plugin["id"]}" is the id of a plugin built into Swiftty')
    if path.stem != plugin["id"]:
        problem(where, f'the file must be called {plugin["id"]}.json, after its id')
    for key in ("name", "summary", "symbol"):
        if not isinstance(plugin.get(key), str) or not plugin[key]:
            problem(where, f'"{key}" is needed here, so the plugin can be listed')
    for name, script in plugin.get("probes", {}).items():
        if not NAME.match(name):
            problem(where, f'probe name "{name}" must be lowercase letters, digits, - or _')
        check = subprocess.run(["/bin/sh", "-n", "-c", script], capture_output=True, text=True)
        if check.returncode != 0:
            problem(where, f'probe "{name}" is not valid sh: {check.stderr.strip()}')
    for i, pill in enumerate(plugin.get("pills", [])):
        here = f"{where} pill {i + 1}"
        if not isinstance(pill, dict) or not isinstance(pill.get("text"), str):
            problem(here, 'a pill needs "text"')
            continue
        known(pill, {"id", "symbol", "text", "tint", "help", "when"}, here)
        if "tint" in pill and pill["tint"] not in TINTS:
            problem(here, f'unknown tint "{pill["tint"]}"')
        used = re.findall(r"\{([^}]*)\}", pill["text"] + pill.get("help", "")) + ([pill["when"]] if "when" in pill else [])
        if not used:
            problem(here, 'a pill must depend on something: use {probe} or {$VARIABLE} in "text", or add "when"')
        for name in used:
            if name.startswith("$"):
                if not re.match(r"^\$[A-Za-z_][A-Za-z0-9_]*$", name):
                    problem(here, f'"{name}" is not a variable name')
            elif "." not in name and name not in plugin.get("probes", {}):
                problem(here, f'no probe called "{name}" in this plugin')
    for command in plugin.get("commands", []):
        check_command(command, plugin, f"{where} command")
    return plugin


def main():
    plugins = [p for p in (check_plugin(path) for path in sorted((ROOT / "plugins").glob("*.json"))) if p]
    index = {"version": 1, "plugins": [
        {"id": p["id"], "name": p.get("name", p["id"]), "summary": p.get("summary", ""),
         "symbol": p.get("symbol", "puzzlepiece.extension"), "file": f'plugins/{p["id"]}.json'}
        for p in plugins]}
    text = json.dumps(index, indent=2, ensure_ascii=False) + "\n"
    target = ROOT / "index.json"
    if "--write" in sys.argv and not problems:
        target.write_text(text)
    elif not target.exists() or target.read_text() != text:
        problem("index.json", "out of date: run scripts/validate.py --write")
    if problems:
        print("\n".join(problems))
        sys.exit(1)
    print(f"{len(plugins)} plugins are fine.")


if __name__ == "__main__":
    main()
