# Swiftty plugins

Plugins for [Swiftty](https://github.com/HonzaKubita/Swiftty), the native Mac terminal that is its own shell.
A plugin teaches Swiftty about one tool: what its command line completes to, what each argument is, and
what to show in the status pills above the prompt.

## Installing one

In Swiftty, open **Settings › Plugins**. The plugins in this repository are listed under
**From the Plugin Repository**; click **Install** next to one. It works at once, in every tab.

To remove it, click **Remove** in the same list.

## What is here

| Plugin | What it adds |
| --- | --- |
| [Shell](plugins/core.js) | The folder and exit status pills; completions for `cd` and Swiftty's other built-in commands. |
| [Git](plugins/git.js) | A pill with the current branch; completes `git` commands, branches and remotes. |
| [Conda](plugins/conda.js) | A pill with the active environment; completes `conda`, `mamba` and `micromamba` and environment names. |
| [Homebrew](plugins/brew.js) | Completions and argument hints for `brew`. |
| [Cargo](plugins/cargo.js) | A pill with the Rust crate in the folder; completions and hints for `cargo`. |
| [Docker](plugins/docker.js) | Completions and hints for `docker` and `docker compose`; a pill in folders with a Compose file. |
| [make](plugins/make.js) | Completes the targets of the folder's Makefile. |
| [npm](plugins/npm.js) | A pill with the package in the folder; completes its scripts for `npm run`. |
| [Python venv](plugins/venv.js) | A pill with the active virtual environment. |

Swiftty has no plugins built in. Shell, Git and Conda live here like the others; Swiftty puts those
three into a new install's Plugins folder, so they are there from the first launch.

## What a plugin can do

A plugin is one JavaScript file that calls `swiftty.plugin({ … })`. It can do two things, both optional:

- **Commands:** subcommands, options, where argument values come from, and **hints** that say what each argument is.
- **Events:** in `activate()` it subscribes with `swiftty.on(event, handler)` to what happens in tabs: a tab
  opened, it waits for a command, its folder or variables changed, a command started or finished. A handler
  gets the tab. It can read and write files, list folders and run programs on the tab's machine, keep what
  it learned on the tab, and show **pills** (the small labels above the prompt) with `tab.setPills([…])`.

A plugin runs inside Swiftty in a JavaScript context of its own. It has no access to the window, the
terminal's contents or other plugins; what it does, it does through the tabs it is handed and the `swiftty`
object, so it works the same for a tab on your Mac and a tab on a server.

That is still a lot: a plugin can read and write files and run programs on your machine (and on servers you
connect to), type into a tab's command line, and make network requests. Read a plugin before installing it
from anywhere else. Everything in this repository is reviewed before it is merged.

## Adding one

1. Copy a file in [`plugins/`](plugins) that is close to what you want, and name it `<id>.js`.
2. Follow [AGENTS.md](AGENTS.md): it is the full description of the format, written so that a coding
   agent (or a person) can write a plugin from it without reading Swiftty's source.
   [`swiftty.d.ts`](swiftty.d.ts) is the same API as TypeScript types.
3. Run `scripts/validate.py --write`, which checks every plugin and updates `index.json`. It needs
   Python 3, and loads the plugins too when Node.js is installed.
4. Try it: copy the file into `~/Library/Application Support/Swiftty/Plugins` and click **Reload** in Settings › Plugins.
5. Open a pull request.

### Editor help and TypeScript

For completion and type checking in a plain JavaScript plugin, start the file with:

```js
// @ts-check
/// <reference path="../swiftty.d.ts" />
```

To write a plugin in TypeScript, compile it to a single `.js` file with no modules
(`tsc --target es2022 --module none`) and send that file: Swiftty loads plain JavaScript only.

## Updates

`index.json` lists every plugin with the SHA-256 of its file. Swiftty compares it with the file you
have installed and offers **Update** in Settings › Plugins when they differ.

## License

[MIT](LICENSE).
