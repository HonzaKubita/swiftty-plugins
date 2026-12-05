// make: completes the targets of the Makefile in the folder.

// The targets a Makefile defines: the names its rules start with, without the variables
// set with := and the special targets that start with a dot.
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

  commands: [
    { name: "make", summary: "Build from a Makefile",
      options: [
        { names: ["-j", "--jobs"], summary: "Run this many jobs at once", hint: "jobs" },
        { names: ["-C", "--directory"], summary: "Run in another folder", argument: "directories", hint: "folder" },
        { names: ["-f", "--file"], summary: "Use this file as the Makefile", argument: "files", hint: "makefile" },
        { names: ["-n", "--dry-run"], summary: "Print the commands without running them" },
        { names: ["-B", "--always-make"], summary: "Rebuild everything" },
        { names: ["-k", "--keep-going"], summary: "Carry on after an error" },
      ],
      arguments: [targets],
      hints: [
        { name: "target", summary: "What to build; leave out for the first target", optional: true, repeats: true },
      ] },
  ],
});
