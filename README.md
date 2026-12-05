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
| [Homebrew](plugins/brew.js) | Completions and argument hints for `brew`. |
| [Cargo](plugins/cargo.js) | A pill with the Rust crate in the folder; completions and hints for `cargo`. |
| [Docker](plugins/docker.js) | Completions and hints for `docker` and `docker compose`; a pill in folders with a Compose file. |
| [make](plugins/make.js) | Completes the targets of the folder's Makefile. |
| [npm](plugins/npm.js) | A pill with the package in the folder; completes its scripts for `npm run`. |
| [Python venv](plugins/venv.js) | A pill with the active virtual environment. |

## What a plugin can do

A plugin is one JavaScript file that calls `swiftty.plugin({ … })`. It has three parts, all optional:

- **Commands:** subcommands, options, where argument values come from, and **hints** that say what each argument is.
- **State:** a `state(tab)` function Swiftty calls after every command. It can read files, list folders and
  run programs on the tab's machine, and what it returns feeds the other two.
- **Pills:** a `pills(tab, state)` function that returns the small labels above the prompt.

A plugin runs inside Swiftty in a JavaScript context of its own, with the language and nothing else: no
file system, no network, no access to the window, the terminal or other plugins. What it does, it does
through the tab it is handed, so it works the same for a tab on your Mac and a tab on a server.

Through the tab a plugin can read files and run programs on your machine (and on servers you connect to),
so read a plugin before installing it from anywhere else. Everything in this repository is reviewed before
it is merged.

## Adding one

1. Copy a file in [`plugins/`](plugins) that is close to what you want, and name it `<id>.js`.
2. Follow [AGENTS.md](AGENTS.md): it is the full description of the format, written so that a coding
   agent (or a person) can write a plugin from it without reading Swiftty's source.
3. Run `scripts/validate.py --write`, which checks every plugin and updates `index.json`. It needs
   Python 3, and loads the plugins too when Node.js is installed.
4. Try it: copy the file into `~/Library/Application Support/Swiftty/Plugins` and click **Reload** in Settings › Plugins.
5. Open a pull request.

## License

[MIT](LICENSE).
