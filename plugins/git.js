// Git: a pill with the current branch, and completion for git's commands, branches and remotes.
// Swiftty puts this plugin into a new install's Plugins folder.

// What the plugin keeps on each tab (tab.git): the branch, or the commit when no branch is
// checked out, and every branch's full ref name (refs/heads/main, refs/remotes/origin/main).
// Null outside a repository.
async function look(tab) {
  let head = await tab.run("git", "symbolic-ref", "--quiet", "--short", "HEAD");
  let detached = false;
  if (!head.ok) {
    head = await tab.run("git", "rev-parse", "--short", "HEAD");
    if (!head.ok) return null;
    detached = true;
  }
  const listed = await tab.run("git", "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes");
  return { head: head.text, detached, refs: listed.lines.slice(0, 400) };
}

function pills(git) {
  if (!git || !git.head) return [];
  if (git.detached) {
    return [{ id: "head", symbol: "smallcircle.filled.circle", text: git.head, tint: "orange",
              help: `Detached HEAD at ${git.head}` }];
  }
  return [{ id: "head", symbol: "arrow.triangle.branch", text: git.head, help: `On branch ${git.head}` }];
}

const refs = tab => (tab.git && tab.git.refs) || [];
const localNames = state => refs(state).filter(r => r.startsWith("refs/heads/")).map(r => r.slice("refs/heads/".length));
// Remote branches as "origin/main".
const remoteBranchNames = state =>
  refs(state).filter(r => r.startsWith("refs/remotes/") && !r.endsWith("/HEAD")).map(r => r.slice("refs/remotes/".length));
const remoteNames = state =>
  [...new Set(refs(state).filter(r => r.startsWith("refs/remotes/")).map(r => r.slice("refs/remotes/".length).split("/")[0]))];

const b = { kind: "branch", values: ({ tab }) => [...localNames(tab), ...remoteBranchNames(tab)] };
const local = { kind: "branch", values: ({ tab }) => localNames(tab) };
const remotes = { symbol: "network", values: ({ tab }) => remoteNames(tab) };

const option = (names, summary, more = {}) => ({ names: names.split(" "), summary, ...more });

swiftty.plugin({
  id: "git",
  name: "Git",
  summary: "Shows the current branch and completes git commands, branches and remotes.",
  symbol: "arrow.triangle.branch",
  order: 10,

  // Every time a tab waits for a command: a command may have switched branches, and a
  // new folder may be another repository.
  activate() {
    swiftty.on("prompt", async tab => {
      tab.git = await look(tab);
      tab.setPills(pills(tab.git));
    });
  },

  commands: [{ name: "git", summary: "Version control",
    options: [option("-C", "Run as if started in this folder", { argument: "directories" }), option("--version")],
    subcommands: [
      { name: "add", summary: "Stage changes",
        options: [option("-A --all", "Stage everything"), option("-p --patch", "Choose hunks")],
        arguments: ["files"], hints: [{ name: "file", summary: "What to stage", repeats: true }] },
      { name: "bisect", summary: "Find the commit that broke something", subcommands: [
        { name: "start", arguments: [b] }, { name: "good", arguments: [b] }, { name: "bad", arguments: [b] },
        { name: "reset", arguments: [] }, { name: "skip", arguments: [] }, { name: "log", arguments: [] },
      ] },
      { name: "blame", summary: "Who changed each line", arguments: ["files"],
        hints: [{ name: "file", summary: "The file to annotate" }] },
      { name: "branch", summary: "List, create or delete branches",
        options: [
          option("-d --delete", "Delete a branch", { argument: local }),
          option("-D", "Delete a branch, even if unmerged", { argument: local }),
          option("-m --move", "Rename a branch", { argument: local }),
          option("-a --all", "List remote branches too"),
          option("-u --set-upstream-to", "Set the upstream", { argument: b, hint: "upstream" }),
        ],
        arguments: [b],
        hints: [{ name: "name", summary: "A new branch's name; leave out to list branches", optional: true },
                { name: "start", summary: "Where the new branch starts", optional: true }] },
      { name: "checkout", summary: "Switch branches or restore files",
        options: [option("-b", "Create and switch to a new branch", { hint: "new branch" }),
                  option("-B", "Create or reset a branch, then switch", { hint: "branch" })],
        arguments: [b, "files"],
        hints: [{ name: "branch or file", summary: "A branch to switch to, or files to restore", repeats: true }] },
      { name: "cherry-pick", summary: "Apply commits from elsewhere",
        options: [option("--continue"), option("--abort"), option("--skip")], arguments: [b] },
      { name: "clean", summary: "Remove untracked files",
        options: [option("-n --dry-run", "Only show what would go"), option("-f --force"), option("-d", "Folders too")],
        arguments: ["files"] },
      { name: "clone", summary: "Copy a repository", arguments: ["directories"],
        hints: [{ name: "url", summary: "Where the repository is" }, { name: "folder", summary: "Where to put it", optional: true }] },
      { name: "commit", summary: "Record changes",
        options: [option("-m --message", "Commit message", { hint: "message" }),
                  option("-a --all", "Stage tracked changes first"),
                  option("--amend", "Rewrite the last commit"), option("--no-edit", "Keep the message")],
        arguments: ["files"], hints: [{ name: "file", summary: "Commit only these files", optional: true, repeats: true }] },
      { name: "config", summary: "Read or set options",
        options: [option("--global"), option("--local"), option("--list")], arguments: [] },
      { name: "diff", summary: "Show changes",
        options: [option("--staged --cached", "What's staged"), option("--stat", "Summary only"),
                  option("--name-only", "File names only")],
        arguments: [b, "files"] },
      { name: "fetch", summary: "Download from a remote",
        options: [option("--all", "Every remote"), option("-p --prune", "Drop deleted branches")],
        arguments: [remotes], hints: [{ name: "remote", summary: "Which remote; leave out for the default", optional: true }] },
      { name: "grep", summary: "Search tracked files", arguments: ["files"] },
      { name: "init", summary: "Create a repository", arguments: ["directories"],
        hints: [{ name: "folder", summary: "Where; leave out for this folder", optional: true }] },
      { name: "log", summary: "Show history",
        options: [option("--oneline", "One line per commit"), option("--graph", "Draw the branches"),
                  option("--stat", "Changed files"), option("-p --patch", "With diffs"),
                  option("-n", "Limit the number of commits", { hint: "count" })],
        arguments: [b, "files"] },
      { name: "merge", summary: "Join branches",
        options: [option("--no-ff", "Always make a merge commit"), option("--squash"), option("--abort"), option("--continue")],
        arguments: [b], hints: [{ name: "branch", summary: "The branch to merge into this one" }] },
      { name: "mv", summary: "Move or rename a file", arguments: ["files"],
        hints: [{ name: "from", summary: "The file to move" }, { name: "to", summary: "Its new name or folder" }] },
      { name: "pull", summary: "Fetch and integrate",
        options: [option("--rebase", "Rebase instead of merging"), option("--ff-only")],
        arguments: [remotes, b],
        hints: [{ name: "remote", summary: "Where to pull from", optional: true },
                { name: "branch", summary: "Which branch", optional: true }] },
      { name: "push", summary: "Upload to a remote",
        options: [option("-u --set-upstream", "Track the remote branch"),
                  option("--force-with-lease", "Force, unless the remote moved"), option("-f --force"), option("--tags")],
        arguments: [remotes, local],
        hints: [{ name: "remote", summary: "Where to push", optional: true },
                { name: "branch", summary: "Which branch", optional: true }] },
      { name: "rebase", summary: "Replay commits on another base",
        options: [option("-i --interactive", "Edit the list of commits"), option("--continue"), option("--abort"),
                  option("--skip"), option("--onto", undefined, { argument: b, hint: "new base" })],
        arguments: [b], hints: [{ name: "base", summary: "The branch to replay this one on" }] },
      { name: "reflog", summary: "Where HEAD has been", arguments: [] },
      { name: "remote", summary: "Manage remotes", options: [option("-v --verbose", "Show URLs")], subcommands: [
        { name: "add", summary: "Add a remote", arguments: [],
          hints: [{ name: "name", summary: "What to call it, e.g. origin" }, { name: "url", summary: "Where it is" }] },
        { name: "remove", summary: "Remove a remote", aliases: ["rm"], arguments: [remotes] },
        { name: "rename", summary: "Rename a remote", arguments: [remotes],
          hints: [{ name: "remote", summary: "The remote to rename" }, { name: "new name", summary: "Its new name" }] },
        { name: "set-url", summary: "Change a remote's URL", arguments: [remotes],
          hints: [{ name: "remote", summary: "Which remote" }, { name: "url", summary: "Its new address" }] },
        { name: "show", summary: "Describe a remote", arguments: [remotes] },
      ] },
      { name: "reset", summary: "Move HEAD, unstage",
        options: [option("--hard", "Discard changes"), option("--soft", "Keep changes staged"),
                  option("--mixed", "Keep changes unstaged")],
        arguments: [b, "files"] },
      { name: "restore", summary: "Restore files",
        options: [option("--staged", "Unstage"), option("-s --source", "From this commit", { argument: b })],
        arguments: ["files"] },
      { name: "revert", summary: "Undo a commit with a new one", arguments: [b],
        hints: [{ name: "commit", summary: "The commit to undo" }] },
      { name: "rm", summary: "Remove files",
        options: [option("--cached", "Keep the file, stop tracking it"), option("-r")], arguments: ["files"] },
      { name: "show", summary: "Show a commit or file", arguments: [b, "files"] },
      { name: "stash", summary: "Shelve changes", options: [option("-u --include-untracked", "Untracked files too")],
        subcommands: [
          { name: "push", summary: "Shelve changes", arguments: ["files"] },
          { name: "pop", summary: "Restore and drop the newest", arguments: [] },
          { name: "apply", summary: "Restore, keep the stash", arguments: [] },
          { name: "list", summary: "List stashes", arguments: [] },
          { name: "drop", summary: "Delete a stash", arguments: [] },
          { name: "show", summary: "Show a stash", arguments: [] },
          { name: "clear", summary: "Delete every stash", arguments: [] },
        ] },
      { name: "status", summary: "Show the working tree", options: [option("-s --short")], arguments: ["files"] },
      { name: "switch", summary: "Switch branches",
        options: [option("-c --create", "Create and switch to a new branch", { hint: "new branch" }),
                  option("-d --detach", "Check out a commit")],
        arguments: [b], hints: [{ name: "branch", summary: "The branch to switch to" }] },
      { name: "tag", summary: "List or create tags", options: [option("-d --delete"), option("-a --annotate")], arguments: [] },
      { name: "worktree", summary: "Manage working trees", subcommands: [
        { name: "add", summary: "Check a branch out elsewhere", arguments: ["directories", b] },
        { name: "list", summary: "List working trees", arguments: [] },
        { name: "remove", summary: "Remove a working tree", arguments: ["directories"] },
        { name: "prune", summary: "Clean up stale entries", arguments: [] },
      ] },
    ] }],
});
