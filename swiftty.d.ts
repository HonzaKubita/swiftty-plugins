// Type definitions for Swiftty plugins.
//
// Swiftty loads plain JavaScript files. To write a plugin in TypeScript, compile it to one
// .js file (no modules: `tsc --target es2022 --module none`) and put this file next to
// your source, or reference it:
//
//     /// <reference path="./swiftty.d.ts" />
//
// For editor help in a plain JavaScript plugin, the same line plus `// @ts-check` at the
// top of the file is enough.

declare namespace Swiftty {
  /** What a plugin tells Swiftty about itself, once, with `swiftty.plugin`. */
  interface Plugin {
    /** Lowercase letters, digits, `-` or `_`. The file is named `<id>.js`; pill ids start with it. */
    id: string;
    /** Shown in Settings › Plugins. */
    name?: string;
    summary?: string;
    /** An SF Symbol name, shown in Settings and as the default for the plugin's pills. */
    symbol?: string;
    /** Where the plugin's pills stand among all plugins': lower comes first. 100 when left out. */
    order?: number;
    /** The commands the plugin completes and gives hints for. */
    commands?: Command[];
    /** Called once when the plugin is switched on. Subscribe to events here. */
    activate?(): void;
    /** Called when the plugin is switched off or reloaded. Subscriptions and timers go by themselves. */
    deactivate?(): void;
  }

  // ---- Events ----

  interface Events {
    /** A tab is there: it opened, or the plugin was just switched on. */
    tabOpened: {};
    tabClosed: {};
    /** The tab waits for a command: it just opened, or a command ended. */
    prompt: {};
    directoryChanged: { /** The folder it was in. */ from: string };
    environmentChanged: {};
    commandStarted: { command: string };
    commandFinished: { command: string; exitCode: number; seconds: number };
  }

  /**
   * A handler may be async. While a tab's handlers for an event still run, the same event
   * in that tab doesn't start them again: they run once more when done, for the latest one.
   */
  type Handler<E extends keyof Events> = (tab: Tab, details: Events[E]) => void | Promise<void>;

  // ---- The tab ----

  interface RunResult {
    /** True when the program exited with 0. */
    ok: boolean;
    /** The exit code; 127 when there is no such program, -1 when it couldn't be run. */
    code: number;
    /** What it printed (its error output is dropped). */
    out: string;
    /** `out`, trimmed. */
    text: string;
    /** `out` as trimmed, non-empty lines. */
    lines: string[];
  }

  interface RunOptions {
    /** Run in this folder instead of the tab's (relative to the tab's folder, `~` is home). */
    dir?: string;
    /** Keep at most this many bytes of output (a megabyte when left out). */
    limit?: number;
  }

  interface Entry {
    name: string;
    isFolder: boolean;
    isProgram: boolean;
  }

  interface Pill {
    /** What the pill says. A pill without text isn't shown. */
    text: string;
    /** An SF Symbol; the plugin's own when left out. */
    symbol?: string;
    tint?: "accent" | "red" | "orange" | "yellow" | "green" | "blue" | "purple";
    /** The tooltip. */
    help?: string;
    /** Unique within the plugin; give one to a pill that comes and goes. */
    id?: string;
    /** True for a pill that should give way first when space runs out. */
    shrinks?: boolean;
    /**
     * A command line a click on the pill runs in its tab, as if it was typed (without
     * touching what is in the command line). `"browse"` opens the file browser.
     */
    run?: string;
  }

  /**
   * A tab. An open tab is the same object every time a plugin sees it, so a plugin can
   * keep what it learned about the tab as properties of its own on it (`tab.git = …`).
   * Everything asked of a tab goes to the machine the tab is on: this Mac or a server.
   */
  interface Tab {
    readonly id: string;
    /** The tab's folder: an absolute path on its machine. */
    readonly cwd: string;
    readonly home: string | null;
    /** The tab's variables. */
    readonly env: Record<string, string>;
    /** The exit code of the last command. */
    readonly lastExit: number | null;
    /** False when the tab is on another machine. */
    readonly isLocal: boolean;
    /** The machine's name as the app shows it. */
    readonly host: string;

    /**
     * Run a program on the tab's machine, without a terminal and without a shell, in the
     * tab's folder and with its variables. Never throws: look at `ok`.
     * A last argument of `{ dir }` runs it in another folder.
     */
    run(program: string, ...args: (string | number | string[] | RunOptions)[]): Promise<RunResult>;
    /** A text file's contents (up to a megabyte); null when it can't be read. */
    read(path: string): Promise<string | null>;
    /** Write a text file (its folders are made). True when it was written. */
    write(path: string, text: string): Promise<boolean>;
    /** What a folder holds; empty when it can't be read. */
    list(folder?: string): Promise<Entry[]>;
    /** A path made absolute against the tab's folder, with `~` as home. */
    resolve(path: string): string;
    /** A path with the home folder shortened to `~`. */
    abbreviate(path: string): string;

    /** What this plugin shows above the tab's prompt, replacing what it showed before. */
    setPills(pills: Pill[]): void;
    /** Put text into the tab's command line. */
    insert(text: string): void;
    /** Run a line as if it was typed. False when the tab is busy. */
    submit(line: string): boolean;

    /** A plugin's own properties. */
    [key: string]: any;
  }

  // ---- Commands ----

  interface Command {
    name: string;
    summary?: string;
    aliases?: string[];
    subcommands?: Command[];
    /** A plain string is an option with just a name. */
    options?: (Option | string)[];
    /**
     * Where the positional arguments' values come from, merged. Left out: files, like a
     * shell's default. `[]`: nothing completes.
     */
    arguments?: Source[];
    /** What each positional argument is, in order. */
    hints?: (Hint | string)[];
  }

  interface Option {
    /** Every spelling: `["-n", "--name"]`. */
    names: string[];
    summary?: string;
    /** Set when the option takes a value, to complete it. */
    argument?: Source;
    /** What the option's value is; an option with a hint takes a value. */
    hint?: string;
  }

  interface Hint {
    name: string;
    summary?: string;
    optional?: boolean;
    repeats?: boolean;
    /** An SF Symbol for the argument's chip. */
    symbol?: string;
  }

  type Kind = "command" | "subcommand" | "option" | "file" | "folder" | "branch" | "environment" | "value";

  interface Row {
    text: string;
    /** Dimmed text on the right. */
    detail?: string;
    kind?: Kind;
    symbol?: string;
  }

  interface Request {
    /** The command and the words after it, up to the one being completed. */
    words: string[];
    /** The partial word at the caret. Results are filtered by it for you. */
    current: string;
    tab: Tab;
  }

  type Values = (string | Row)[] | ((request: Request) => (string | Row)[] | Promise<(string | Row)[]>);

  type Source =
    | "files"
    | "directories"
    | Values
    | { values: Values; kind?: Kind; symbol?: string };

  // ---- The network and storage ----

  interface FetchOptions {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }

  interface Response {
    /** True for a 2xx status. */
    ok: boolean;
    /** 0 when the request didn't get an answer (see `error`). */
    status: number;
    text: string;
    /** Header names in lowercase. */
    headers?: Record<string, string>;
    error?: string;
    json(): any;
  }

  interface API {
    /** Describe the plugin. Call it exactly once per file. */
    plugin(plugin: Plugin): void;
    /** Subscribe to something that happens in tabs, from `activate()` on. Returns a function that unsubscribes. */
    on<E extends keyof Events>(event: E, handler: Handler<E>): () => void;
    /** Every open tab. */
    readonly tabs: Tab[];
    /** An http(s) request made by the app. Never throws: look at `ok`. */
    fetch(url: string, options?: FetchOptions): Promise<Response>;
    /** Small values the plugin keeps between launches (anything JSON can hold). */
    storage: {
      get<T = any>(key: string, fallback?: T): T;
      set(key: string, value: any): void;
    };
    /** A text's lines, trimmed, without the empty ones. Takes null. */
    lines(text: string | null | undefined): string[];
  }
}

declare const swiftty: Swiftty.API;

declare function setTimeout(handler: (...args: any[]) => void, ms?: number, ...args: any[]): number;
declare function setInterval(handler: (...args: any[]) => void, ms?: number, ...args: any[]): number;
declare function clearTimeout(id: number): void;
declare function clearInterval(id: number): void;
declare const console: {
  log(...parts: any[]): void;
  info(...parts: any[]): void;
  warn(...parts: any[]): void;
  error(...parts: any[]): void;
  debug(...parts: any[]): void;
};
