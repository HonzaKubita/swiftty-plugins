// Python venv: a pill with the active virtual environment.

// The active environment is a variable of the tab, so there is nothing to ask the machine;
// the pill shows its folder's name.
function show(tab) {
  const path = tab.env.VIRTUAL_ENV;
  const name = path ? path.replace(/\/+$/, "").split("/").pop() : "";
  if (!name) return tab.setPills([]);
  tab.setPills([{ id: "env", symbol: "leaf", text: name, tint: "green", help: `Python virtual environment ${name}` }]);
}

swiftty.plugin({
  id: "venv",
  name: "Python venv",
  summary: "Shows the active Python virtual environment.",
  symbol: "leaf",

  activate() {
    swiftty.on("prompt", show);
    swiftty.on("environmentChanged", show);
  },
});
