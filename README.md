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
| [Homebrew](plugins/brew.json) | Completions and argument hints for `brew`. |
| [Cargo](plugins/cargo.json) | A pill with the Rust crate in the folder; completions and hints for `cargo`. |
| [Docker](plugins/docker.json) | Completions and hints for `docker` and `docker compose`; a pill in folders with a Compose file. |
| [make](plugins/make.json) | Completes the targets of the folder's Makefile. |
| [npm](plugins/npm.json) | A pill with the package in the folder; completes its scripts for `npm run`. |
| [Python venv](plugins/venv.json) | A pill with the active virtual environment. |

## What a plugin can do

A plugin is one JSON file. It can't run code in Swiftty and has no access to the window or the terminal. It has three parts, all optional:

- **Commands:** subcommands, options, where argument values come from, and **hints** that say what each argument is.
- **Probes:** short `sh` snippets Swiftty runs after every command, in the tab's folder. Their output feeds the other two.
- **Pills:** small labels above the prompt, built from what the probes printed.

Probes are shell code that runs on your machine (and on servers where Swiftty's backend runs), so read a
plugin before installing it from anywhere else. Everything in this repository is reviewed before it is merged.

## Adding one

1. Copy a file in [`plugins/`](plugins) that is close to what you want, and name it `<id>.json`.
2. Follow [AGENTS.md](AGENTS.md): it is the full description of the format, written so that a coding
   agent (or a person) can write a plugin from it without reading Swiftty's source.
3. Run `scripts/validate.py --write`, which checks every plugin and updates `index.json`.
4. Try it: copy the file into `~/Library/Application Support/Swiftty/Plugins` and click **Reload** in Settings › Plugins.
5. Open a pull request.

## License

[MIT](LICENSE).
