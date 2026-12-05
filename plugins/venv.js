// Python venv: a pill with the active virtual environment.

swiftty.plugin({
  id: "venv",
  name: "Python venv",
  summary: "Shows the active Python virtual environment.",
  symbol: "leaf",

  // The active environment is a variable of the tab; the pill shows its folder's name.
  pills(tab) {
    const path = tab.env.VIRTUAL_ENV;
    if (!path) return [];
    const name = path.replace(/\/+$/, "").split("/").pop();
    if (!name) return [];
    return [{ id: "env", symbol: "leaf", text: name, tint: "green", help: `Python virtual environment ${name}` }];
  },
});
