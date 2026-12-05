# Writing a Swiftty plugin: instructions for agents

You are adding or changing a plugin for [Swiftty](https://github.com/HonzaKubita/Swiftty), a macOS terminal.
This file is everything you need; you do not need Swiftty's source.

## What to produce

- One file: `plugins/<id>.js`. Nothing else, except `index.json`, which a script writes for you, and a row
  in `README.md`.
- `<id>` is lowercase letters, digits, `-` or `_`, and is usually the tool's command name (`docker`, `npm`).
  `core`, `git` and `conda` are taken: Swiftty has them built in.
- One plugin per tool. Do not put two unrelated tools in one file.

When you are done, run:

```bash
scripts/validate.py --write
```

It must print `N plugins are fine.` If it prints problems, fix them and run it again. Do not edit
`index.json` by hand. The script needs Python 3; with Node.js installed it also loads every plugin and
checks its commands, which you want.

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

const targets = { symbol: "hammer", values: ({ state }) => (state && state.targets) || [] };

swiftty.plugin({
  id: "make",
  name: "make",
  summary: "Completes the targets of the Makefile in the folder.",
  symbol: "hammer",

  async state(tab) {
    const makefile = await tab.read("Makefile");
    return makefile ? { targets: targetsIn(makefile) } : null;
  },

  pills(tab, state) {
    return state ? [{ id: "make", symbol: "hammer", text: "make" }] : [];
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
| `state` | no | `async state(tab)`: gathers what the plugin wants to know about a tab. |
| `pills` | no | `pills(tab, state)`: the status pills to show for the tab. |
| `commands` | no | List of command specs: completions and hints. |

Write `id`, `name`, `summary` and `symbol` as plain string literals, each on a line of its own
(`  name: "Homebrew",`), as in the example. The index is made by reading those four lines from the file's
text, so no template strings, concatenation or constants there.

### Where a plugin runs

Each plugin runs inside the app, in a JavaScript context (JavaScriptCore) of its own. It has the JavaScript
language and nothing else: no `require` or `import`, no file system, no network (`fetch`), no timers
(`setTimeout`), no access to other plugins or to the app. What it can do, it does through the `tab` it is
handed. `console.log` exists and writes to the app's error output.

Everything asked of a `tab` goes to the machine the tab is on. So the same plugin works for a tab on the
Mac and for a tab on a Linux server, where nothing is installed for it. Do not assume macOS paths or tools.

Plugin code runs on the app's main thread: keep it short, and do the waiting with `await`.

### `state(tab)`

Called after every command, and when the tab's folder or variables change. Return whatever you want to keep:
an object, a string, or `null` for "nothing here". The value is handed to `pills` and to the functions that
list argument values. It may be `async`.

Rules:

- **Fast.** The pills are stale until it finishes. Read a file, list a folder, or run one quick program.
  Never run something that starts slowly or talks to a daemon or the network (`docker ps`, `kubectl`,
  `npm ls`, `brew list` are all too slow to run after every command).
- **Stop early, return `null`,** when the tab isn't somewhere the tool matters (no `package.json`, not in
  a repository). Most folders are not your project.
- **Change nothing.** It runs after every command, unasked. No `git fetch`, nothing that writes files.
- **Expect anything.** A file may be half written or not what you expect: wrap `JSON.parse` in `try`,
  check types before using them. A plugin that throws shows an error under its name in Settings.
- Leave `state` out when the plugin needs nothing but the tab's variables: its pills are then worked out
  at once, with no waiting (see `plugins/venv.js`).

### The `tab`

| | |
| --- | --- |
| `tab.cwd` | The tab's folder (an absolute path on its machine) |
| `tab.home` | The home folder there, or `null` |
| `tab.env` | The tab's variables, as an object (`tab.env.VIRTUAL_ENV`) |
| `tab.lastExit` | The exit code of the last command, or `null` |
| `tab.isLocal` | `false` when the tab is on another machine |
| `tab.host` | The machine's name as the app shows it |
| `tab.resolve(path)` | A path made absolute against the tab's folder, with `~` as home |
| `tab.abbreviate(path)` | A path with the home folder shortened to `~` |
| `await tab.run(program, ...arguments)` | Runs a program there, without a terminal, in the tab's folder and with its variables. Resolves to `{ ok, code, out, text, lines }`: `ok` is true when it exited with 0, `out` is what it printed, `text` the same trimmed, `lines` its non-empty lines, trimmed. What it prints as errors is dropped. A program that isn't there gives `ok: false`, never an exception. A last argument of `{ dir: "sub" }` runs it in another folder. |
| `await tab.read(path)` | A text file's contents (up to a megabyte), or `null` when it can't be read |
| `await tab.list(folder)` | What a folder holds: `[{ name, isFolder, isProgram }]`, empty when it can't be read. `tab.list(".")` is the tab's folder. |

Paths given to `read` and `list` may be relative to the tab's folder or start with `~`.

**There is no shell.** `tab.run("git", "status", "--short")` starts `git` with those two arguments. There
are no pipes, redirections, globs or `&&` to write; do that work in JavaScript:

| Instead of | Write |
| --- | --- |
| `[ -f package.json ] && …` | `const text = await tab.read("package.json"); if (!text) return null;` |
| `sed`, `grep`, `awk`, `head` | `text.split("\n")`, `line.match(/…/)`, `.filter`, `.slice(0, n)` |
| `jq` | `JSON.parse(text)` |
| `ls *.yml`, `for f in a b; do [ -f "$f" ] …` | `(await tab.list(".")).filter(entry => entry.name.endsWith(".yml"))` |
| `sort -u` | `[...new Set(names)].sort()` |
| `basename "$VIRTUAL_ENV"` | `tab.env.VIRTUAL_ENV.split("/").pop()` |

`swiftty.lines(text)` splits a text into its non-empty, trimmed lines, and takes `null` (so it can be given
what `tab.read` returned).

Prefer `tab.read` and `tab.list` to `tab.run`: they cost less, and they work the same on every machine.

### `pills(tab, state)`

Returns the list of pills to show for the tab, in order. It is **not** `async`: everything it needs comes
from `tab` and `state`. Return `[]` when there is nothing to show, and handle `state` being `null`.

```js
pills(tab, state) {
  if (!state) return [];
  return [{ id: "crate", symbol: "shippingbox.fill", text: state.crate, tint: "orange", help: `Rust crate ${state.crate}` }];
}
```

| Key | Meaning |
| --- | --- |
| `text` | What the pill says. A pill without text isn't shown. Keep it short: a name or a version, not a sentence. |
| `symbol` | SF Symbol; the plugin's own when left out. |
| `tint` | `accent`, `red`, `orange`, `yellow`, `green`, `blue` or `purple`; grey when left out. |
| `help` | The tooltip. |
| `id` | Unique within the plugin (it becomes `<plugin id>.<id>`). Give one to every pill, so a pill that comes and goes animates as itself. |
| `shrinks` | `true` for a pill that should give way first when space runs out (a long path). |

A pill that is always there is noise. Every pill must depend on the state or on a variable of the tab, and
the validator rejects a plugin that shows a pill when there is no state and no variables are set.

**Prefer a variable to `state`** when a variable already holds what you want to show (`tab.env.AWS_PROFILE`,
`tab.env.VIRTUAL_ENV`): it costs nothing, while `state` runs after every command.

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

### Sources: where argument values come from

| Source | Completes |
| --- | --- |
| `"files"` | Files and folders on the tab's machine |
| `"directories"` | Folders only |
| `["dev", "prod"]` | A fixed list of words |
| `({ words, current, tab, state }) => […]` | What the function returns. `words` is the command and the words after it, `current` the partial word at the caret, `state` what your `state()` last returned for this tab (maybe `null`). It may be `async` and may ask the `tab` things. Return everything; Swiftty filters by what is typed. |
| `{ values: …, kind: "branch" }` or `{ values: …, symbol: "hammer" }` | A list or function as above, with an icon for its rows. Kinds: `command`, `subcommand`, `option`, `file`, `folder`, `branch`, `environment`, `value`. `symbol` is any SF Symbol. |

A source returns words, or rows with more to say: `{ text, detail, kind, symbol }`. `detail` is the dimmed
text on the right of the row.

**Read from `state` in a source** rather than asking the tab: `state` is already there when the list opens,
so the list is instant. Gather the values in `state()` and return them from the source, as `targets` does in
the example. Ask the tab from a source only for something too slow or too rare to gather after every command.
A source must cope with `state` being `null`: `(state && state.targets) || []`.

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

## Testing what you wrote

`scripts/validate.py` checks the shape of the plugin, not what `state` finds. Run `state` and `pills`
yourself with a stand-in tab, once where the tool is in play and once where it is not. With Node.js:

```bash
node -e '
const fs = require("fs"), vm = require("vm");
let plugin;
vm.runInNewContext(fs.readFileSync("plugins/make.js", "utf8"), { swiftty: { plugin: p => { plugin = p; }, lines: t => (t || "").split("\n").map(l => l.trim()).filter(Boolean) } });
const files = { Makefile: "all: build\n\ttrue\nclean:\n\ttrue\n" };   // then try {} too
const tab = { cwd: "/tmp/x", home: "/tmp", env: {}, lastExit: null, isLocal: true, host: "This Mac",
  resolve: p => p, abbreviate: p => p,
  read: async p => files[p] ?? null,
  list: async () => Object.keys(files).map(name => ({ name, isFolder: false, isProgram: false })),
  run: async () => ({ ok: false, code: -1, out: "", text: "", lines: [] }) };
(async () => { const state = plugin.state ? await plugin.state(tab) : null; console.log(state, plugin.pills ? plugin.pills(tab, state) : []); })();
'
```

With an empty `files` it must print `null` (or an empty state) and no pills.

To try it in the app: copy the file into `~/Library/Application Support/Swiftty/Plugins` and click
**Reload** in Settings › Plugins. A mistake in the file is shown there with its line.

## Writing style

Summaries and hints are read by people at a glance.

- Say what the thing does in plain words: "Remove containers", not "Container removal utility".
- Start with a capital, no full stop, under about eight words.
- Do not repeat the command's name in its summary.
- Start the file with a comment line saying what the plugin adds, and put a comment above `state` when
  what it gathers isn't obvious.

## What not to do

- Do not invent subcommands or options. Take them from the tool's own `--help` or its documentation, and
  include the ones people use daily rather than all of them.
- Do not add a command that Swiftty already has built in (`git`, `conda`, `mamba`, `micromamba`, `cd`,
  `mkdir`, `rmdir`, `pushd`, `export`, `unset`, `alias`, `unalias`): built-in names win and yours is ignored.
- Do not add keys that are not in this file. `scripts/validate.py` rejects unknown keys.
- Do not use anything but the language and the `tab`: no `require`, `import`, `fetch`, `setTimeout`,
  `process` or `window`. They do not exist where the plugin runs.
- Do not run a shell (`tab.run("sh", "-c", …)`) to get pipes back. Parse in JavaScript.

## Checklist before you finish

1. `scripts/validate.py --write` prints `N plugins are fine.`, with Node.js installed so the plugin was loaded.
2. `state` and `pills` were run once where they should find something and once where they should find nothing.
3. Every option that takes a value has a `hint`.
4. The plugin's row was added to the table in `README.md`.
5. Only `plugins/<id>.js`, `index.json` and `README.md` changed.
