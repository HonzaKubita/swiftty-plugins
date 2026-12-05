// Conda (and mamba / micromamba): a pill with the active environment, and completion for
// commands and environment names.
// Swiftty puts this plugin into a new install's Plugins folder.

// Environment names from the folders conda knows. A folder outside an "envs" directory is
// a conda installation itself: its "base" environment.
function environments({ tab }) {
  const names = ["base"];
  for (const path of tab.condaFolders || []) {
    const parts = path.replace(/\/+$/, "").split("/");
    const name = parts.pop();
    if (parts.pop() === "envs" && !names.includes(name)) names.push(name);
  }
  return names;
}

// The active environment is a variable of the tab: nothing to ask the machine.
function show(tab) {
  const env = tab.env.CONDA_DEFAULT_ENV;
  if (!env) return tab.setPills([]);
  // An environment activated by path reports the whole path.
  const name = env.includes("/") ? env.replace(/\/+$/, "").split("/").pop() : env;
  tab.setPills([{ id: "env", symbol: "shippingbox", text: name, tint: "green", help: `Conda environment ${env}` }]);
}

// Where the environments are (tab.condaFolders), for completing their names. Conda keeps
// a list of every environment's folder in a file; reading it is instant (`conda env list`
// takes a second). Then the folders micromamba uses. Environments come and go rarely:
// looking again after a conda command, and otherwise once a minute, is enough.
async function learn(tab, { command } = {}) {
  const ranConda = /^\s*(conda|mamba|micromamba)\b/.test(command || "");
  if (tab.condaFolders && !ranConda && Date.now() - tab.condaLearned < 60000) return;
  tab.condaLearned = Date.now();
  const listed = swiftty.lines(await tab.read("~/.conda/environments.txt"));
  const root = (tab.env.MAMBA_ROOT_PREFIX || "~/micromamba") + "/envs";
  const micromamba = (await tab.list(root)).filter(e => e.isFolder).map(e => tab.resolve(root) + "/" + e.name);
  tab.condaFolders = [...listed, ...micromamba];
}

const envs = { kind: "environment", values: environments };
const named = [
  { names: ["-n", "--name"], summary: "Environment name", argument: envs, hint: "environment" },
  { names: ["-p", "--prefix"], summary: "Environment folder", argument: "directories", hint: "folder" },
];
const yes = { names: ["-y", "--yes"], summary: "Don't ask" };
const channel = { names: ["-c", "--channel"], summary: "Extra channel",
                  argument: ["conda-forge", "defaults", "bioconda", "pytorch", "nvidia"] };
const fromFile = { names: ["-f", "--file"], summary: "Read packages from a file", argument: "files", hint: "file" };
const environmentFile = { names: ["-f", "--file"], summary: "Environment file", argument: "files" };

const subcommands = [
  { name: "activate", summary: "Activate an environment", arguments: [envs],
    hints: [{ name: "environment", summary: "The environment to activate; leave out for base", optional: true }] },
  { name: "deactivate", summary: "Leave the active environment", arguments: [] },
  { name: "create", summary: "Create an environment",
    options: [...named, yes, channel, { names: ["--clone"], summary: "Copy an environment", argument: envs }, fromFile],
    arguments: [],
    hints: [{ name: "package", summary: "Packages to put in it, e.g. python=3.12", optional: true, repeats: true }] },
  { name: "install", summary: "Install packages", options: [...named, yes, channel, fromFile], arguments: [],
    hints: [{ name: "package", summary: "What to install, e.g. numpy or numpy=2.1", repeats: true }] },
  { name: "remove", summary: "Remove packages", aliases: ["uninstall"],
    options: [...named, yes, { names: ["--all"], summary: "Remove the whole environment" }], arguments: [] },
  { name: "update", summary: "Update packages", aliases: ["upgrade"],
    options: [...named, yes, channel, { names: ["--all"], summary: "Update everything" }], arguments: [] },
  { name: "list", summary: "List installed packages", options: named, arguments: [] },
  { name: "search", summary: "Search for packages", options: [channel], arguments: [],
    hints: [{ name: "package", summary: "A package name, or part of one" }] },
  { name: "run", summary: "Run a command in an environment", options: named },
  { name: "env", summary: "Manage environments", subcommands: [
    { name: "list", summary: "List environments", arguments: [] },
    { name: "create", summary: "Create from an environment file", options: [...named, environmentFile], arguments: [] },
    { name: "update", summary: "Update from an environment file",
      options: [...named, environmentFile, { names: ["--prune"], summary: "Remove packages no longer listed" }], arguments: [] },
    { name: "remove", summary: "Delete an environment", options: [...named, yes], arguments: [] },
    { name: "export", summary: "Write an environment file", options: [...named,
      { names: ["--from-history"], summary: "Only what you asked for" },
      { names: ["--no-builds"], summary: "Leave out build strings" }], arguments: [] },
  ] },
  { name: "info", summary: "About this conda", options: [{ names: ["-e", "--envs"], summary: "List environments" }], arguments: [] },
  { name: "config", summary: "Change conda's settings", options: ["--show", "--set", "--add", "--remove"], arguments: [] },
  { name: "clean", summary: "Remove caches", options: [{ names: ["-a", "--all"] }, yes], arguments: [] },
  { name: "init", summary: "Set up your shell for conda", arguments: [["zsh", "bash", "fish"]] },
];

swiftty.plugin({
  id: "conda",
  name: "Conda",
  summary: "Shows the active conda environment and completes conda and mamba commands and environment names.",
  symbol: "shippingbox",
  order: 20,

  activate() {
    swiftty.on("prompt", tab => { show(tab); return learn(tab); });
    swiftty.on("environmentChanged", show);
    swiftty.on("commandFinished", learn);
  },

  commands: [
    { name: "conda", summary: "Package and environment manager", subcommands },
    { name: "mamba", summary: "Fast conda", subcommands },
    { name: "micromamba", summary: "Tiny conda", subcommands },
  ],
});
