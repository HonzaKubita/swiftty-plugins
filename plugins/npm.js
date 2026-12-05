// npm: a pill with the package in the folder, and completion for npm with the package's
// scripts.

// What the plugin keeps on each tab (tab.scripts): the scripts in the folder's package.json.
const scripts = { symbol: "play", values: ({ tab }) => Object.keys(tab.scripts || {}) };

// The name and scripts in package.json. Null where there is none, or it can't be read.
async function project(tab) {
  const text = await tab.read("package.json");
  if (!text) return null;
  try {
    const found = JSON.parse(text);
    const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
    if (!isObject(found)) return null;
    return { name: typeof found.name === "string" ? found.name : "",
             scripts: isObject(found.scripts) ? found.scripts : {} };
  } catch (error) {
    return null;
  }
}

swiftty.plugin({
  id: "npm",
  name: "npm",
  summary: "Shows the package a folder holds and completes its scripts.",
  symbol: "shippingbox",

  // Every time a tab waits for a command: the tab may be in another folder, and the
  // command may have made or changed package.json.
  activate() {
    swiftty.on("prompt", async tab => {
      const found = await project(tab);
      tab.scripts = found ? found.scripts : {};
      if (!found || !found.name) return tab.setPills([]);
      tab.setPills([{ id: "package", symbol: "shippingbox", text: found.name, tint: "red", help: `npm package ${found.name}` }]);
    });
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
