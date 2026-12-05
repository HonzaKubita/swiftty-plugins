# Writing a Swiftty plugin: instructions for agents

You are adding or changing a plugin for [Swiftty](https://github.com/HonzaKubita/Swiftty), a macOS terminal.
This file and [`swiftty.d.ts`](swiftty.d.ts) (the same API as TypeScript types, and the exact reference)
are everything you need; you do not need Swiftty's source.

## What to produce

- One file: `plugins/<id>.js`. Nothing else, except `index.json`, which a script writes for you, and a row
  in `README.md`.
- `<id>` is lowercase letters, digits, `-` or `_`, and is usually the tool's command name (`docker`, `npm`).
- One plugin per tool. Do not put two unrelated tools in one file.
- Swiftty has no plugins built in. `core` (the folder and exit pills, `cd` and the other built-in commands),
  `git` and `conda` are plugins in this repository like any other, and Swiftty puts those three into a new
  install's Plugins folder. Change them with the same care as any plugin; do not make another plugin for
  their commands.

When you are done, run:

```bash
scripts/validate.py --write
```

It must print `N plugins are fine.` If it prints problems, fix them and run it again. Do not edit
`index.json` by hand: besides the plugin's name it holds the SHA-256 of the file, which Swiftty uses to
offer an update, so run the script again after every change to a plugin. The script needs Python 3; with
Node.js installed it also loads every plugin, checks its commands and runs its handlers once, which you want.

## The file

A plugin is a JavaScript file that calls `swiftty.plugin({ … })` exactly once. Everything else in the file
is ordinary JavaScript: helper functions, constants, option lists shared between subcommands.

```js
// make: completes the targets of the Makefile in the folder.

function targetsIn(makefile) {
  const names = new Set();
  for (const line of makefile.split("\n")) {
    const found = line.match(/^([A-Za-z0-9_][A-Za-z0-9_.-]*):(?!=)/);
    if (found) names.add(found[1]);
  }
  return [...names].sort();
}

// What the plugin keeps on each tab (tab.targets): the targets of the folder's Makefile.
const targets = { symbol: "hammer", values: ({ tab }) => tab.targets || [] };

swiftty.plugin({
  id: "make",
  name: "make",
  summary: "Completes the targets of the Makefile in the folder.",
  symbol: "hammer",

  activate() {
    swiftty.on("prompt", async tab => {
      const makefile = await tab.read("Makefile");
      tab.targets = makefile ? targetsIn(makefile) : [];
      tab.setPills(makefile ? [{ id: "make", symbol: "hammer", text: "make" }] : []);
    });
  },

  commands: [
    { name: "make", summary: "Build from a Makefile",
      options: [
        { names: ["-j", "--jobs"], summary: "Run this many jobs at once", hint: "jobs" },
        { names: ["-C", "--directory"], summary: "Run in another folder", argument: "directories", hint: "folder" },
      ],
      arguments: [targets],
      hints: [{ name: "target", summary: "What to build; leave out for the first target", optional: true, repeats: true }] },
  ],
});
```

### Top level

| Key | Required | Meaning |
| --- | --- | --- |
| `id` | yes | See above. Also the file's name, and the prefix of its pills' ids. |
| `name` | yes | How people know the tool: `Homebrew`, `npm`. |
| `summary` | yes | One sentence saying what the plugin adds. Shown in Settings. |
| `symbol` | yes | An [SF Symbol](https://developer.apple.com/sf-symbols/) name. Use one you are sure exists (`shippingbox`, `hammer`, `cube.box`, `leaf`, `mug`, `terminal`, `gearshape`, `doc`, `folder`, `network`, `play`). |
| `order` | no | A number: where the plugin's pills stand among all plugins', lower first. 100 when left out, which is right for almost every plugin (`core` is 0, `git` 10, `conda` 20). |
| `commands` | no | List of command specs: completions and hints. |
| `activate` | no | `activate()`: called once when the plugin is switched on. Subscribe to events here. |
| `deactivate` | no | `deactivate()`: called when it is switched off or reloaded. Subscriptions and timers go by themselves, so most plugins need none. |

Write `id`, `name`, `summary` and `symbol` as plain string literals, each on a line of its own
(`  name: "Homebrew",`), as in the example. The index is made by reading those four lines from the file's
text, so no template strings, concatenation or constants there.

**`state(tab)` and `pills(tab, state)` no longer exist.** They are how plugins worked before events;
Swiftty refuses a file that defines either, and so does the validator. Subscribe in `activate()` and call
`tab.setPills()` instead.

A plugin with only static completions (see `plugins/brew.js`) needs no `activate` at all, and costs nothing
while the person works.

### Where a plugin runs

Each plugin runs inside the app, in a JavaScript context (JavaScriptCore) of its own. It has the JavaScript
language and what this file lists: the `swiftty` object, the tabs, timers and `console`. There is no
`require` or `import`, no DOM, no `process`, no global `fetch` (use `swiftty.fetch`), and no access to
other plugins or to the app's windows.

Everything asked of a `tab` goes to the machine the tab is on. So the same plugin works for a tab on the
Mac and for a tab on a Linux server, where nothing is installed for it. Do not assume macOS paths or tools.

Plugin code runs on the app's main thread: keep it short, and do the waiting with `await`.

### Events

`swiftty.on(event, handler)` subscribes, from `activate()` on, and returns a function that unsubscribes.
A handler gets `(tab, details)` and may be `async`.

| Event | When | Details |
| --- | --- | --- |
| `tabOpened` | A tab is there: it opened, or the plugin was just switched on | |
| `tabClosed` | The tab is gone | |
| `prompt` | The tab waits for a command: it just opened, or a command ended | |
| `directoryChanged` | The tab's folder changed | `{ from }` |
| `environmentChanged` | A variable of the tab was set or removed | |
| `commandStarted` | A program started | `{ command }` |
| `commandFinished` | It ended | `{ command, exitCode, seconds }` |

**`prompt` is the one most plugins want:** "something may have changed, look again". It comes after every
command, including a `cd` (the tab already has its new folder by then), and once for every open tab when
the plugin is switched on. Subscribe to the finer events to do less:

- A pill that only depends on a variable needs `prompt` and `environmentChanged`, and asks the machine
  nothing (`plugins/venv.js`).
- Something that only changes when one tool runs can look again in `commandFinished` when `command` starts
  with that tool, and otherwise remember (`plugins/conda.js` looks for environments after a `conda`
  command, and otherwise at most once a minute).

How handlers run:

- **Nothing runs for a plugin that didn't subscribe.**
- **Nobody waits for you.** Each plugin's pills change when that plugin says so; a slow plugin delays only
  its own pills. They are stale until you call `setPills`, so be quick anyway.
- **Events don't pile up.** While a tab's handlers for an event still run, the same event in that tab
  doesn't start them again: they run once more when done, for the latest state.

Rules for a handler:

- **Fast.** Read a file, list a folder, or run one quick program. Never run something that starts slowly or
  talks to a daemon or the network after every command (`docker ps`, `kubectl`, `npm ls`, `brew list`).
- **Stop early** when the tab isn't somewhere the tool matters (no `package.json`, not in a repository):
  clear your pills with `tab.setPills([])` and return. Most folders are not your project.
- **Change nothing unasked.** A `prompt` handler runs after every command. No `git fetch`, no writing
  files, no typing into the tab. `tab.write`, `tab.insert`, `tab.submit` and `swiftty.fetch` are for things
  the person would expect of your plugin.
- **Expect anything.** A file may be half written or not what you expect: wrap `JSON.parse` in `try`,
  check types before using them. A handler that throws shows an error under the plugin's name in Settings.
  The validator runs every handler once in a tab with an empty folder, no variables and no programs; none
  may fail there.

### The `tab`

An open tab is **the same JavaScript object every time** your plugin sees it. Keep what you learned on it
as properties of your own (`tab.targets = …`, `tab.git = …`); completion sources read them back. Another
plugin sees its own object for the same tab, so names can't clash.

| | |
| --- | --- |
| `tab.id` | A string that names the tab |
| `tab.cwd` | The tab's folder (an absolute path on its machine) |
| `tab.home` | The home folder there, or `null` |
| `tab.env` | The tab's variables, as an object (`tab.env.VIRTUAL_ENV`) |
| `tab.lastExit` | The exit code of the last command, or `null` |
| `tab.isLocal` | `false` when the tab is on another machine |
| `tab.host` | The machine's name as the app shows it |
| `tab.resolve(path)` | A path made absolute against the tab's folder, with `~` as home |
| `tab.abbreviate(path)` | A path with the home folder shortened to `~` |
| `await tab.run(program, ...arguments)` | Runs a program there, without a terminal and without a shell, in the tab's folder and with its variables. Resolves to `{ ok, code, out, text, lines }`: `ok` is true when it exited with 0, `out` is what it printed, `text` the same trimmed, `lines` its non-empty lines, trimmed. What it prints as errors is dropped. Never throws: a program that isn't there gives `ok: false` and code 127. A last argument of `{ dir: "sub" }` runs it in another folder, `{ limit: bytes }` keeps less output. |
| `await tab.read(path)` | A text file's contents (up to a megabyte), or `null` when it can't be read |
| `await tab.write(path, text)` | Writes a text file (its folders are made). `true` when it was written. |
| `await tab.list(folder)` | What a folder holds: `[{ name, isFolder, isProgram }]`, empty when it can't be read. `tab.list(".")` is the tab's folder. |
| `tab.setPills([…])` | What this plugin shows above the tab's prompt, replacing what it showed before. `[]` clears them. |
| `tab.insert(text)` | Puts text into the tab's command line |
| `tab.submit(line)` | Runs a line as if it was typed. `false` when the tab is busy. |

Paths given to `read`, `write` and `list` may be relative to the tab's folder or start with `~`.

**There is no shell.** `tab.run("git", "status", "--short")` starts `git` with those two arguments. There
are no pipes, redirections, globs or `&&` to write; do that work in JavaScript:

| Instead of | Write |
| --- | --- |
| `[ -f package.json ] && …` | `const text = await tab.read("package.json"); if (!text) return tab.setPills([]);` |
| `sed`, `grep`, `awk`, `head` | `text.split("\n")`, `line.match(/…/)`, `.filter`, `.slice(0, n)` |
| `jq` | `JSON.parse(text)` |
| `ls *.yml`, `for f in a b; do [ -f "$f" ] …` | `(await tab.list(".")).filter(entry => entry.name.endsWith(".yml"))` |
| `sort -u` | `[...new Set(names)].sort()` |
| `basename "$VIRTUAL_ENV"` | `tab.env.VIRTUAL_ENV.split("/").pop()` |

Prefer `tab.read` and `tab.list` to `tab.run`: they cost less, and they work the same on every machine.

### Pills

`tab.setPills(pills)` takes the whole list of pills your plugin shows for that tab, in order. Call it every
time you looked, also with `[]`: a pill stays until you replace it.

```js
tab.setPills([{ id: "crate", symbol: "shippingbox.fill", text: crate, tint: "orange", help: `Rust crate ${crate}` }]);
```

| Key | Meaning |
| --- | --- |
| `text` | What the pill says. A pill without text isn't shown. Keep it short: a name or a version, not a sentence. |
| `symbol` | SF Symbol; the plugin's own when left out. |
| `tint` | `accent`, `red`, `orange`, `yellow`, `green`, `blue` or `purple`; grey when left out. |
| `help` | The tooltip. |
| `id` | Unique within the plugin (it becomes `<plugin id>.<id>`). Give one to every pill, so a pill that comes and goes animates as itself. |
| `shrinks` | `true` for a pill that should give way first when space runs out (a long path). |

A pill that is always there is noise. Show one only when your tool is in play in that tab.

**Prefer a variable to asking the machine** when a variable already holds what you want to show
(`tab.env.AWS_PROFILE`, `tab.env.VIRTUAL_ENV`): it costs nothing.

### The rest of `swiftty`

| | |
| --- | --- |
| `swiftty.tabs` | Every open tab (for a timer that updates them all) |
| `await swiftty.fetch(url, { method, headers, body })` | An http(s) request made by the app. Resolves to `{ ok, status, text, headers, json() }`; never throws (`status` 0 and `error` when there was no answer). |
| `swiftty.storage.get(key, fallback)`, `.set(key, value)` | Small values kept between launches, per plugin (anything JSON can hold) |
| `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval` | As in a browser. They stop when the plugin is switched off. |
| `swiftty.lines(text)` | A text's non-empty, trimmed lines. Takes `null`, so it can be given what `tab.read` returned. |
| `console.log(...)` | Writes to the app's error output |

Most plugins need none of these. A plugin in this repository that uses the network must say in its
`summary` what it contacts, and must never send anything about the tab (paths, variables, commands) there.

### Commands

A command spec describes one program's command line. Subcommands nest to any depth.

| Key | Meaning |
| --- | --- |
| `name` | The command or subcommand, as typed. |
| `summary` | A few words, shown next to it in the completion list. No full stop. |
| `aliases` | Other spellings (`["i"]` for `install`). |
| `subcommands` | Specs, each with the same keys. |
| `options` | See below. |
| `arguments` | Where the values of its positional arguments come from: a list of sources (see "Sources"), merged into one list. **Leave the key out** to complete files (the default). Use `[]` when the arguments are not files and you have nothing to offer, so that no misleading file list appears. |
| `hints` | What each positional argument is. See "Hints". |

An option:

| Key | Meaning |
| --- | --- |
| `names` | Every spelling: `["-n", "--name"]`. Each starts with `-`. |
| `summary` | What it does, in a few words. |
| `argument` | A source, when the option takes a value you can complete. |
| `hint` | What the option's value is (`"name"`, `"host:container"`), when it takes one. Give `hint` for every option that takes a value, even without `argument`: it is how Swiftty knows the next word belongs to the option. |

An option can also be just a string (`"--verbose"`): its only spelling, with no summary.

Options or subcommands that several commands share belong in a constant, used in each
(`const release = { names: ["-r", "--release"], summary: "With optimizations" };`).

When two installed plugins complete the same command, the one that sorts first (`order`, then name) wins.
Do not add a command another plugin here already has.

### Sources: where argument values come from

| Source | Completes |
| --- | --- |
| `"files"` | Files and folders on the tab's machine |
| `"directories"` | Folders only |
| `["dev", "prod"]` | A fixed list of words |
| `({ words, current, tab }) => […]` | What the function returns. `words` is the command and the words after it, `current` the partial word at the caret, `tab` the tab (the same object your handlers got). It may be `async` and may ask the `tab` things. Return everything; Swiftty filters by what is typed. |
| `{ values: …, kind: "branch" }` or `{ values: …, symbol: "hammer" }` | A list or function as above, with an icon for its rows. Kinds: `command`, `subcommand`, `option`, `file`, `folder`, `branch`, `environment`, `value`. `symbol` is any SF Symbol. |

A source returns words, or rows with more to say: `{ text, detail, kind, symbol }`. `detail` is the dimmed
text on the right of the row.

**Read what you stored on the tab** in a source rather than asking the machine: it is already there when
the list opens, so the list is instant. Gather the values in a `prompt` handler, keep them on the tab and
return them from the source, as `targets` does in the example. Ask the tab from a source only for something
too slow or too rare to gather after every command. A source must cope with nothing stored yet:
`tab.targets || []`.

### Hints: what each argument is

Hints do not change what completes. Swiftty shows the command above the command line as a row of chips, one
per hint: arguments already typed show their value, the one being typed is highlighted with its `summary`
beside the row, and the ones to come are outlined (dashed when `optional`). So the `name` is a chip's label
and must be short, and the `summary` is read at a glance.

`hints` is a list in the order the arguments are typed. Each is:

| Key | Meaning |
| --- | --- |
| `name` | A word or two, lowercase: `"branch"`, `"image"`, `"host:container"`. It is shown inside ‹ ›, so do not add brackets yourself. |
| `summary` | One short phrase about what goes there, with a useful example or the default if there is one: `"The image to run, e.g. ubuntu:24.04"`. No full stop at the end. |
| `optional` | `true` when the argument can be left out. Say in the summary what happens then. |
| `repeats` | `true` when it takes any number of values. Only the last hint can repeat. |
| `symbol` | Optional SF Symbol for the chip's icon. Usually leave it out: Swiftty picks a fitting one for names containing `url`, `folder`, `path`, `file`, `branch`, `commit`, `remote`, `host`, `message`, `environment`, `package`, `image`, `container`, `service`, `command`, `target`, `count`, `port`, `name` or `tag`. Prefer one of those words in `name` over setting a symbol. |

A hint can also be just a string, which is its name.

Write hints for every subcommand whose arguments are not obvious files. A subcommand with no arguments needs none.

## Editor help and TypeScript

For completion and type checking in a plain JavaScript plugin, start the file with:

```js
// @ts-check
/// <reference path="../swiftty.d.ts" />
```

A plugin can be written in TypeScript, but Swiftty loads plain JavaScript only, and this repository holds
only the `.js`: compile to a single file with no modules (`tsc --target es2022 --module none`) and commit
the result as `plugins/<id>.js`, readable and with its comments.

## Testing what you wrote

`scripts/validate.py` checks the shape of the plugin and that its handlers survive an empty tab, not what
they find. Run them yourself with a stand-in tab, once where the tool is in play and once where it is not.
With Node.js:

```bash
node -e '
const fs = require("fs"), vm = require("vm");
let plugin; const handlers = [];
const swiftty = { plugin: p => { plugin = p; }, on: (event, handler) => { handlers.push([event, handler]); },
  lines: t => (t || "").split("\n").map(l => l.trim()).filter(Boolean) };
vm.runInNewContext(fs.readFileSync("plugins/make.js", "utf8"), { swiftty, console });
const files = { Makefile: "all: build\n\ttrue\nclean:\n\ttrue\n" };   // then try {} too
const tab = { id: "1", cwd: "/tmp/x", home: "/tmp", env: {}, lastExit: null, isLocal: true, host: "This Mac",
  resolve: p => p, abbreviate: p => p,
  read: async p => files[p] ?? null, write: async () => false,
  list: async () => Object.keys(files).map(name => ({ name, isFolder: false, isProgram: false })),
  run: async () => ({ ok: false, code: 127, out: "", text: "", lines: [] }),
  setPills: pills => console.log("pills:", pills) };
(async () => {
  if (plugin.activate) plugin.activate();
  for (const [event, handler] of handlers) if (event === "prompt") await handler(tab, {});
  const { setPills, ...kept } = tab;
  console.log("kept on the tab:", Object.fromEntries(Object.entries(kept).filter(([, v]) => typeof v !== "function")));
})();
'
```

With an empty `files` it must show no pills and keep nothing that completes.

To try it in the app: copy the file into `~/Library/Application Support/Swiftty/Plugins` and click
**Reload** in Settings › Plugins. A mistake in the file is shown there with its line.

## Writing style

Summaries and hints are read by people at a glance.

- Say what the thing does in plain words: "Remove containers", not "Container removal utility".
- Start with a capital, no full stop, under about eight words.
- Do not repeat the command's name in its summary.
- Start the file with a comment line saying what the plugin adds, and put a comment above `activate` or a
  handler saying why it listens to that event.

## What not to do

- Do not invent subcommands or options. Take them from the tool's own `--help` or its documentation, and
  include the ones people use daily rather than all of them.
- Do not define `state` or `pills` on the plugin: that API is gone.
- Do not add keys that are not in this file. `scripts/validate.py` rejects unknown keys.
- Do not use anything but the language, the `tab` and what "The rest of `swiftty`" lists: no `require`,
  `import`, global `fetch`, `process` or `window`. They do not exist where the plugin runs.
- Do not run a shell (`tab.run("sh", "-c", …)`) to get pipes back. Parse in JavaScript.
- Do not poll with `setInterval` for what an event tells you.

## Checklist before you finish

1. `scripts/validate.py --write` prints `N plugins are fine.`, with Node.js installed so the plugin was loaded.
2. The handlers were run once where they should find something and once where they should find nothing.
3. Every option that takes a value has a `hint`.
4. The plugin's row was added to the table in `README.md`.
5. Only `plugins/<id>.js`, `index.json` and `README.md` changed.
