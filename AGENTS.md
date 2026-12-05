# Writing a Swiftty plugin: instructions for agents

You are adding or changing a plugin for [Swiftty](https://github.com/HonzaKubita/Swiftty), a macOS terminal.
This file is everything you need; you do not need Swiftty's source.

## What to produce

- One file: `plugins/<id>.json`. Nothing else, except `index.json`, which a script writes for you.
- `<id>` is lowercase letters, digits, `-` or `_`, and is usually the tool's command name (`docker`, `npm`).
  `core`, `git` and `conda` are taken: Swiftty has them built in.
- One plugin per tool. Do not put two unrelated tools in one file.

When you are done, run:

```bash
scripts/validate.py --write
```

It must print `N plugins are fine.` If it prints problems, fix them and run it again. Do not edit `index.json` by hand.

## The file

```json
{
  "id": "make",
  "name": "make",
  "summary": "Completes the targets of the Makefile in the folder.",
  "symbol": "hammer",

  "probes": {
    "targets": "[ -f Makefile ] && sed -n 's/^\\([A-Za-z0-9_][A-Za-z0-9_.-]*\\):.*/\\1/p' Makefile | sort -u"
  },

  "pills": [
    { "symbol": "hammer", "text": "make", "when": "targets" }
  ],

  "commands": [
    {
      "name": "make",
      "summary": "Build from a Makefile",
      "options": [
        { "names": ["-j", "--jobs"], "summary": "Run this many jobs at once", "hint": "jobs" },
        { "names": ["-C", "--directory"], "summary": "Run in another folder", "argument": "directories", "hint": "folder" }
      ],
      "arguments": [ { "probe": "targets", "symbol": "hammer" } ],
      "hints": [ { "name": "target", "summary": "What to build; leave out for the first target", "optional": true, "repeats": true } ]
    }
  ]
}
```

### Top level

| Key | Required | Meaning |
| --- | --- | --- |
| `id` | yes | See above. Also the file's name. |
| `name` | yes | How people know the tool: `Homebrew`, `npm`. |
| `summary` | yes | One sentence saying what the plugin adds. Shown in Settings. |
| `symbol` | yes | An [SF Symbol](https://developer.apple.com/sf-symbols/) name. Use one you are sure exists (`shippingbox`, `hammer`, `cube.box`, `leaf`, `mug`, `terminal`, `gearshape`, `doc`, `folder`, `network`, `play`). |
| `probes` | no | Name → `sh` snippet. |
| `pills` | no | List of pills. |
| `commands` | no | List of commands. |

### Commands

A command describes one program's command line. Subcommands nest to any depth.

| Key | Meaning |
| --- | --- |
| `name` | The command or subcommand, as typed. |
| `summary` | A few words, shown next to it in the completion list. No full stop. |
| `aliases` | Other spellings (`"i"` for `install`). |
| `subcommands` | Commands, each with the same keys. |
| `options` | See below. |
| `arguments` | Where the values of its positional arguments come from. See "Sources". **Leave the key out** to complete files (the default). Use `[]` when the arguments are not files and you have nothing to offer, so that no misleading file list appears. |
| `hints` | What each positional argument is. See "Hints". |

An option:

| Key | Meaning |
| --- | --- |
| `names` | Every spelling: `["-n", "--name"]`. Each starts with `-`. |
| `summary` | What it does, in a few words. |
| `argument` | A source, when the option takes a value you can complete. |
| `hint` | What the option's value is (`"name"`, `"host:container"`), when it takes one. Give `hint` for every option that takes a value, even without `argument`: it is how Swiftty knows the next word belongs to the option. |

### Sources: where argument values come from

| Source | Completes |
| --- | --- |
| `"files"` | Files and folders |
| `"directories"` | Folders only |
| `{ "values": ["dev", "prod"] }` | A fixed list |
| `{ "probe": "targets" }` | The lines a probe printed |

`values` and `probe` take an optional `"symbol"` for the icon in the list. Several sources in `arguments` are merged into one list.

### Hints: what each argument is

Hints do not change what completes. Swiftty shows the command under the prompt as a row of chips, one per
hint: arguments already typed show their value, the one being typed is highlighted with its `summary` beside
the row, and the ones to come are outlined (dashed when `optional`). So the `name` is a chip's label and
must be short, and the `summary` is read at a glance.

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

### Probes

A probe is a line or two of `sh` whose standard output Swiftty reads after every command, in the tab's
folder and with the tab's variables. It is the only way a plugin learns anything.

Rules:

- **POSIX `sh` only.** It runs in `/bin/sh` on Macs and on Linux servers. No bash or zsh syntax, no `[[ ]]`, no arrays.
- **Fast: a few milliseconds.** Read a file or a variable. Never call a program that starts slowly or talks
  to a daemon or the network (`docker ps`, `kubectl`, `npm ls`, `brew list` are all too slow).
- **Print nothing when the tool is not in play.** Start with a test like `[ -f package.json ] &&`. A probe that
  always prints something makes its pill always show.
- **One value per line** when it feeds completions.
- **Change nothing.** No writing files, no network.
- Only exported variables are visible (`$VIRTUAL_ENV`, `$PWD`, `$HOME`). There are no aliases or shell functions.
- stderr is discarded, but keep probes quiet anyway.
- Use tools that are on every system: `sed`, `grep`, `awk`, `head`, `sort`, `basename`, `cat`, `printf`. Not `jq`, not `python`.
- In JSON, a backslash in the script is written `\\` and a double quote `\"`.

Test each probe before you finish. Make a temporary folder with the files it looks for and run it:

```bash
cd "$(mktemp -d)" && printf 'all:\n\ttrue\nclean:\n\ttrue\n' > Makefile
sh -c "$(python3 -c 'import json;print(json.load(open("'"$OLDPWD"'/plugins/make.json"))["probes"]["targets"])')"
```

Then run it in a folder without those files and check it prints nothing.

### Pills

| Key | Meaning |
| --- | --- |
| `text` | What the pill says. `{name}` is replaced by the first line the probe `name` printed, and `{$NAME}` by the tab's variable `NAME`. If one of them is empty, the pill is not shown. |
| `symbol` | SF Symbol; the plugin's own when left out. |
| `tint` | `secondary` (default), `accent`, `red`, `orange`, `yellow`, `green`, `blue` or `purple`. |
| `help` | Tooltip. May use `{probe}` and `{$NAME}` too. |
| `when` | A probe name, or `$NAME`: show the pill only when that probe printed something, or that variable is set. Needed when `text` has no `{…}` in it. |
| `id` | Only needed to keep a pill's identity stable when you reorder pills. |

A pill that is always there is noise. Every pill must depend on a probe or a variable, through `{…}` or `when`.

**Prefer a variable to a probe** when the variable already holds what you want to show: `{$AWS_PROFILE}`,
`{$KUBECONFIG}`. It costs nothing, while a probe runs after every command. Use a probe when the value has to be
worked out (read from a file, shortened with `basename`, listed for completion).
Keep the text short: a name or a version, not a sentence.

## Writing style

Summaries and hints are read by people at a glance.

- Say what the thing does in plain words: "Remove containers", not "Container removal utility".
- Start with a capital, no full stop, under about eight words.
- Do not repeat the command's name in its summary.

## What not to do

- Do not invent subcommands or options. Take them from the tool's own `--help` or its documentation, and
  include the ones people use daily rather than all of them.
- Do not add a command that Swiftty already has built in (`git`, `conda`, `mamba`, `micromamba`, `cd`,
  `mkdir`, `rmdir`, `export`, `unset`): built-in names win and yours is ignored.
- Do not add keys that are not in this file. `scripts/validate.py` rejects unknown keys.

## Checklist before you finish

1. `scripts/validate.py --write` prints `N plugins are fine.`
2. Every probe was run once where it should print something and once where it should print nothing.
3. Every option that takes a value has a `hint`.
4. The plugin's row was added to the table in `README.md`.
5. Only `plugins/<id>.json`, `index.json` and `README.md` changed.
