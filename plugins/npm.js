// npm: a pill with the package in the folder, and completion for npm with the package's
// scripts.

const scripts = { symbol: "play", values: ({ state }) => Object.keys((state && state.scripts) || {}) };

swiftty.plugin({
  id: "npm",
  name: "npm",
  summary: "Shows the package a folder holds and completes its scripts.",
  symbol: "shippingbox",

  // The name and scripts in package.json. Nothing where there is none, or it can't be read.
  async state(tab) {
    const text = await tab.read("package.json");
    if (!text) return null;
    try {
      const project = JSON.parse(text);
      const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
      if (!isObject(project)) return null;
      return { name: typeof project.name === "string" ? project.name : "",
               scripts: isObject(project.scripts) ? project.scripts : {} };
    } catch (error) {
      return null;
    }
  },

  pills(tab, state) {
    if (!state || !state.name) return [];
    return [{ id: "package", symbol: "shippingbox", text: state.name, tint: "red", help: `npm package ${state.name}` }];
  },

  commands: [
    { name: "npm", summary: "Node package manager",
      subcommands: [
        { name: "run", summary: "Run a script", aliases: ["run-script"],
          arguments: [scripts], hints: [{ name: "script", summary: "A script from package.json" }] },
        { name: "install", summary: "Install dependencies", aliases: ["i", "add"],
          options: [
            { names: ["-D", "--save-dev"], summary: "As a dev dependency" },
            { names: ["-g", "--global"], summary: "For every project" },
          ],
          arguments: [],
          hints: [
            { name: "package", summary: "Leave out to install what package.json lists", optional: true, repeats: true },
          ] },
        { name: "uninstall", summary: "Remove a dependency", aliases: ["remove", "rm"],
          arguments: [], hints: [{ name: "package", summary: "The package to remove", repeats: true }] },
        { name: "test", summary: "Run the tests", aliases: ["t"], arguments: [] },
        { name: "start", summary: "Run the start script", arguments: [] },
        { name: "init", summary: "Create package.json",
          options: [{ names: ["-y", "--yes"], summary: "Accept the defaults" }], arguments: [] },
        { name: "update", summary: "Update dependencies", aliases: ["up"],
          arguments: [],
          hints: [{ name: "package", summary: "Leave out to update everything", optional: true, repeats: true }] },
        { name: "outdated", summary: "List dependencies with newer versions", arguments: [] },
        { name: "publish", summary: "Publish the package",
          options: [
            { names: ["--tag"], summary: "Publish under a tag", hint: "tag" },
            { names: ["--dry-run"], summary: "Show what would be published" },
          ],
          arguments: [] },
        { name: "ci", summary: "Clean install from the lock file", arguments: [] },
      ] },
    { name: "npx", summary: "Run a package's command",
      hints: [
        { name: "command", summary: "The package or command to run" },
        { name: "argument", summary: "Passed on to it", optional: true, repeats: true },
      ] },
  ],
});
