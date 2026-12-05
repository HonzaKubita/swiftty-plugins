// Cargo: a pill with the Rust crate in the folder, and completion for cargo.

// The name in Cargo.toml's [package] section. A workspace's Cargo.toml has none.
function crateName(toml) {
  let inPackage = false;
  for (const line of toml.split("\n")) {
    if (line.startsWith("[")) {
      if (inPackage) break;
      inPackage = line.startsWith("[package]");
    } else if (inPackage) {
      const found = line.match(/^name *= *"([^"]*)"/);
      if (found) return found[1];
    }
  }
  return null;
}

async function look(tab) {
  const toml = await tab.read("Cargo.toml");
  const crate = toml && crateName(toml);
  if (!crate) return tab.setPills([]);
  tab.setPills([{ id: "crate", symbol: "shippingbox.fill", text: crate, tint: "orange", help: `Rust crate ${crate}` }]);
}

swiftty.plugin({
  id: "cargo",
  name: "Cargo",
  summary: "Shows the Rust crate a folder holds, with completions for cargo.",
  symbol: "shippingbox.fill",

  // Every time a tab waits for a command: the tab may be in another folder, and the
  // command may have made or changed Cargo.toml.
  activate() {
    swiftty.on("prompt", look);
  },

  commands: [
    { name: "cargo", summary: "Rust's build tool and package manager",
      subcommands: [
        { name: "build", summary: "Compile the crate", aliases: ["b"],
          options: [
            { names: ["-r", "--release"], summary: "With optimizations" },
            { names: ["-p", "--package"], summary: "Only this package", hint: "package" },
          ],
          arguments: [] },
        { name: "run", summary: "Build and run", aliases: ["r"],
          options: [
            { names: ["-r", "--release"], summary: "With optimizations" },
            { names: ["--bin"], summary: "Which binary", hint: "name" },
            { names: ["--example"], summary: "Which example", hint: "name" },
          ],
          arguments: [],
          hints: [
            { name: "argument", summary: "Passed to the program, after --", optional: true, repeats: true },
          ] },
        { name: "test", summary: "Run the tests", aliases: ["t"],
          options: [
            { names: ["-p", "--package"], summary: "Only this package", hint: "package" },
            { names: ["--release"], summary: "With optimizations" },
          ],
          arguments: [], hints: [{ name: "filter", summary: "Only tests whose name contains this", optional: true }] },
        { name: "check", summary: "Check for errors without building", aliases: ["c"], arguments: [] },
        { name: "clippy", summary: "Lint the code", arguments: [] },
        { name: "fmt", summary: "Format the code",
          options: [{ names: ["--check"], summary: "Only report what would change" }], arguments: [] },
        { name: "add", summary: "Add a dependency",
          options: [
            { names: ["-F", "--features"], summary: "Turn features on", hint: "features" },
            { names: ["--dev"], summary: "As a dev dependency" },
          ],
          arguments: [],
          hints: [{ name: "crate", summary: "The crate to add, e.g. serde or serde@1", repeats: true }] },
        { name: "remove", summary: "Remove a dependency", aliases: ["rm"],
          arguments: [], hints: [{ name: "crate", summary: "The crate to remove", repeats: true }] },
        { name: "update", summary: "Update dependencies in the lock file",
          arguments: [],
          hints: [{ name: "crate", summary: "Leave out to update all", optional: true, repeats: true }] },
        { name: "new", summary: "Create a new crate",
          options: [{ names: ["--lib"], summary: "A library" }, { names: ["--bin"], summary: "A program" }],
          arguments: ["directories"], hints: [{ name: "path", summary: "Where to create it" }] },
        { name: "init", summary: "Make this folder a crate",
          options: [{ names: ["--lib"], summary: "A library" }, { names: ["--bin"], summary: "A program" }],
          arguments: [] },
        { name: "install", summary: "Install a program",
          options: [{ names: ["--path"], summary: "From a folder", argument: "directories", hint: "folder" }],
          arguments: [], hints: [{ name: "crate", summary: "The crate to install", optional: true, repeats: true }] },
        { name: "doc", summary: "Build the documentation",
          options: [{ names: ["--open"], summary: "Open it in the browser" }], arguments: [] },
        { name: "clean", summary: "Remove build output", arguments: [] },
        { name: "publish", summary: "Upload the crate to crates.io",
          options: [{ names: ["--dry-run"], summary: "Check without uploading" }], arguments: [] },
      ] },
  ],
});
