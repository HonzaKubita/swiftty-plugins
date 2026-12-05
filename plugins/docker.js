// Docker: completion and argument hints for docker and docker compose, and a pill in
// folders with a Compose file.

// The names a Compose file can have, in the order docker looks for them.
const composeFiles = ["compose.yaml", "compose.yml", "docker-compose.yaml", "docker-compose.yml"];

// Which Compose file the folder has. One look at the folder; docker itself is never asked.
async function look(tab) {
  const here = (await tab.list(".")).filter(entry => !entry.isFolder).map(entry => entry.name);
  const compose = composeFiles.find(name => here.includes(name));
  if (!compose) return tab.setPills([]);
  tab.setPills([{ id: "compose", symbol: "cube.box", text: "compose", tint: "blue", help: `This folder has ${compose}` }]);
}

swiftty.plugin({
  id: "docker",
  name: "Docker",
  summary: "Completions and argument hints for docker, and a pill in folders with a Compose file.",
  symbol: "cube.box",

  // Every time a tab waits for a command: the tab may be in another folder, and the
  // command may have made or removed a Compose file.
  activate() {
    swiftty.on("prompt", look);
  },

  commands: [
    { name: "docker", summary: "Containers",
      subcommands: [
        { name: "run", summary: "Start a new container",
          options: [
            { names: ["-it"], summary: "Interactive, with a terminal" },
            { names: ["-d", "--detach"], summary: "In the background" },
            { names: ["--rm"], summary: "Remove it when it exits" },
            { names: ["--name"], summary: "Name the container", hint: "name" },
            { names: ["-p", "--publish"], summary: "Publish a port", hint: "host:container" },
            { names: ["-v", "--volume"], summary: "Mount a folder", hint: "host:container" },
            { names: ["-e", "--env"], summary: "Set a variable", hint: "NAME=value" },
          ],
          arguments: [],
          hints: [
            { name: "image", summary: "The image to run, e.g. ubuntu:24.04" },
            { name: "command", summary: "What to run in it", optional: true, repeats: true },
          ] },
        { name: "ps", summary: "List containers",
          options: [{ names: ["-a", "--all"], summary: "Stopped ones too" }], arguments: [] },
        { name: "exec", summary: "Run a command in a running container",
          options: [{ names: ["-it"], summary: "Interactive, with a terminal" }], arguments: [],
          hints: [
            { name: "container", summary: "Its name or id" },
            { name: "command", summary: "What to run, e.g. sh", repeats: true },
          ] },
        { name: "logs", summary: "Show a container's output",
          options: [
            { names: ["-f", "--follow"], summary: "Keep following" },
            { names: ["--tail"], summary: "Only the last lines", hint: "lines" },
          ],
          arguments: [], hints: [{ name: "container", summary: "Its name or id" }] },
        { name: "stop", summary: "Stop containers",
          arguments: [], hints: [{ name: "container", summary: "Its name or id", repeats: true }] },
        { name: "start", summary: "Start stopped containers",
          arguments: [], hints: [{ name: "container", summary: "Its name or id", repeats: true }] },
        { name: "rm", summary: "Remove containers",
          options: [{ names: ["-f", "--force"], summary: "Even if running" }], arguments: [],
          hints: [{ name: "container", summary: "Its name or id", repeats: true }] },
        { name: "images", summary: "List images", arguments: [] },
        { name: "rmi", summary: "Remove images",
          arguments: [], hints: [{ name: "image", summary: "Its name or id", repeats: true }] },
        { name: "pull", summary: "Download an image",
          arguments: [], hints: [{ name: "image", summary: "e.g. postgres:17" }] },
        { name: "push", summary: "Upload an image",
          arguments: [], hints: [{ name: "image", summary: "e.g. me/app:1.0" }] },
        { name: "build", summary: "Build an image",
          options: [
            { names: ["-t", "--tag"], summary: "Name the image", hint: "name:tag" },
            { names: ["-f", "--file"], summary: "Which Dockerfile", argument: "files", hint: "dockerfile" },
          ],
          arguments: ["directories"],
          hints: [{ name: "folder", summary: "The folder to build from; . for this one" }] },
        { name: "compose", summary: "Run the services of a Compose file",
          subcommands: [
            { name: "up", summary: "Create and start the services",
              options: [
                { names: ["-d", "--detach"], summary: "In the background" },
                { names: ["--build"], summary: "Build images first" },
              ],
              arguments: [],
              hints: [{ name: "service", summary: "Leave out for all", optional: true, repeats: true }] },
            { name: "down", summary: "Stop and remove them",
              options: [{ names: ["-v", "--volumes"], summary: "Volumes too" }], arguments: [] },
            { name: "ps", summary: "List the services' containers", arguments: [] },
            { name: "logs", summary: "Show the services' output",
              options: [{ names: ["-f", "--follow"], summary: "Keep following" }], arguments: [],
              hints: [{ name: "service", summary: "Leave out for all", optional: true, repeats: true }] },
            { name: "build", summary: "Build the services' images",
              arguments: [],
              hints: [{ name: "service", summary: "Leave out for all", optional: true, repeats: true }] },
            { name: "exec", summary: "Run a command in a service",
              arguments: [],
              hints: [
                { name: "service", summary: "Which service" },
                { name: "command", summary: "What to run", repeats: true },
              ] },
            { name: "restart", summary: "Restart services",
              arguments: [],
              hints: [{ name: "service", summary: "Leave out for all", optional: true, repeats: true }] },
          ] },
        { name: "system", summary: "Manage Docker",
          subcommands: [
            { name: "prune", summary: "Remove what isn't used",
              options: [{ names: ["-a", "--all"], summary: "Unused images too" }], arguments: [] },
            { name: "df", summary: "Show disk use", arguments: [] },
          ] },
      ] },
  ],
});
