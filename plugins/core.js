// The basics: the folder and exit-status pills, and completion for Swiftty's own commands.
// Swiftty puts this plugin into a new install's Plugins folder.

// Nothing to ask the machine: the pills come straight from what the tab knows.
function show(tab) {
  const pills = [];
  if (tab.cwd) {
    // The folder gives way first when space runs out. A click on it opens the file browser.
    pills.push({ id: "cwd", symbol: "folder", text: tab.abbreviate(tab.cwd), help: `${tab.cwd} — click to browse`,
                 shrinks: true, run: "browse" });
  }
  if (tab.lastExit) {
    pills.push({ id: "exit", symbol: "xmark.circle", text: `exit ${tab.lastExit}`, tint: "red",
                 help: `The last command failed with exit code ${tab.lastExit}` });
  }
  tab.setPills(pills);
}

swiftty.plugin({
  id: "core",
  name: "Shell",
  summary: "Folder and exit status pills, completion for cd and other built-ins.",
  symbol: "terminal",
  order: 0, // its pills come first

  activate() {
    swiftty.on("prompt", show);
    swiftty.on("directoryChanged", show);
  },

  commands: [
    { name: "cd", summary: "Change folder", arguments: ["directories"],
      hints: [{ name: "folder", summary: "Where to go; - goes back, nothing goes home", optional: true }] },
    { name: "export", summary: "Set variables for this tab", arguments: [],
      hints: [{ name: "NAME=value", summary: "A variable to set; nothing lists them all", optional: true, repeats: true }] },
    { name: "unset", summary: "Remove variables from this tab",
      arguments: [{ kind: "environment", values: ({ tab }) => Object.keys(tab.env).sort() }],
      hints: [{ name: "NAME", summary: "A variable to remove", repeats: true }] },
    { name: "alias", summary: "Give a command a short name", arguments: [],
      hints: [{ name: "name='command'", summary: "The short name and what it stands for", repeats: true }] },
    { name: "unalias", summary: "Remove a short name", arguments: [],
      hints: [{ name: "name", summary: "The alias to remove", repeats: true }] },
    { name: "exit", summary: "Close the tab", arguments: [],
      options: [{ names: ["--remove-backend"], summary: "On another machine: remove Swiftty's backend from it too" }] },
    { name: "edit", summary: "Open a file in Swiftty's editor", arguments: ["files"],
      hints: [{ name: "file", summary: "The file to edit; one that isn't there yet is made when you save" }] },
    { name: "browse", summary: "Browse a folder's files", arguments: ["directories"],
      hints: [{ name: "folder", summary: "The folder to browse; leave out for this one", optional: true }] },
    { name: "view", summary: "Show a file in Swiftty's viewer", arguments: ["files"],
      hints: [{ name: "file", summary: "An image, a film, a PDF, a Markdown file: what Quick Look can show" }] },
    { name: "pushd", summary: "Change folder, remembering this one", arguments: ["directories"] },
    { name: "rmdir", summary: "Remove empty folders", arguments: ["directories"] },
    { name: "mkdir", summary: "Make folders", options: [{ names: ["-p"], summary: "Make parent folders too" }],
      arguments: ["directories"], hints: [{ name: "folder", summary: "The folder to make", repeats: true }] },
  ],
});
