[![Datalayer](https://images.datalayer.io/legacy/datalayer-25.svg)](https://datalayer.ai)

[![Become a Sponsor](https://img.shields.io/static/v1?label=Become%20a%20Sponsor&message=%E2%9D%A4&logo=GitHub&style=flat&color=1ABC9C)](https://github.com/sponsors/datalayer)

# ☰ 🖥️ Datalayer Desktop

A desktop that supports chat sessions: the sessions you opened on Datalayer and on this machine in one list, each one opened, swapped to another agent, cloned, exported and imported; a new one started with an always-on agent of yours on Datalayer, or with a native agent (Claude Code, Codex) in a folder of yours, under the Shield's rules, its approvals answered in the app and said by your OS. Datalayer's three products are a click apart in the header, as on the web: **Agent Ready** measures how AI agents find, read and use a website, **Agent Studio** holds your agents (their spec, their chat and their deployments), and **Agent Server** holds what runs (your running agents and your sessions) and shows what reaches the agents you published and lets you decide what they may do. **Home** sums the three up. **Spaces** holds your documents, notebooks, decks, spreadsheets and boards: the ones in your cloud spaces on Datalayer and the ones that are files of this machine.

## ✨ What it does

### Finding your way

- **A product switch in the header**: *Home*, *Agent Ready*, *Agent Studio*, *Agent Server*, *Spaces*. Each product has its own sidebar with its sections; coming back to a product takes you to the section you left it on.
  - **Agent Ready**: *Audit*, *Past audits*.
  - **Agent Studio**: *Your agents*, *Environments*.
  - **Spaces**: *Cloud spaces*, *This machine*, and under *Open* the documents, notebooks, decks, spreadsheets and boards open in their editor, each closed from its row.
  - **Agent Server**: *Traffic*, *Running agents*, *Sessions*, *Websites*, *Actions*, *Permissions*, *Approvals*, with the number of calls waiting for you beside it.
  - Under a product's sections, *On datalayer.ai* lists what stays on the web for it (journeys, files, the playground…); each opens your browser.
- **The command palette**: press <kbd>⌘K</kbd> (<kbd>Ctrl</kbd>+<kbd>K</kbd> on Windows and Linux), or click *Search actions* in the header. Type a few letters of what you want: *Audit a website*, *Open approvals*, *Add a website*, *New agent*, *Work in a folder*, or any section by its name. The arrows move, Enter runs, Escape closes.
- **The avatar**, at the top right: your name, your handle and your email, then *Profile*, *Settings* and *Sign out*. It opens on hover, on a click, and from the keyboard (<kbd>Tab</kbd> to it, <kbd>Enter</kbd>, the arrows, <kbd>Esc</kbd>).
- **The menu bar**: *Agent Ready*, *Agent Studio*, *Agent Server* and *Spaces* each have their menu with the same actions. What acts on a session (*Open the last session*, *Export the session…*, *Show the session’s agent*) is in *Agent Server*; *Profile* and *Settings…* (<kbd>⌘,</kbd>) are in *View*. One shortcut a product: Home <kbd>⌘1</kbd>, Agent Ready <kbd>⌘2</kbd>, Agent Studio <kbd>⌘3</kbd>, Agent Server <kbd>⌘4</kbd>, Spaces <kbd>⌘5</kbd>.
- **The tray** (the menu bar's icon on macOS): the calls waiting for your approval, the last score of your website, and the switch for notifications. An entry opens the app on its section.

### Home

Home is where the app opens once you are signed in:

- **The ring**, first: Ready, Studio, Serve, and back, around your agent. Ready measures how ready you are for agents, Studio builds your own agent, Serve answers every agent behind the Shield, and what you serve is measured again. Each step opens its product, and each product keeps its step's colour across the app.
- **What waits for you**, when a call waits for your approval.
- **Your agents and sessions**: your agents on Datalayer — running, starting or pausing, paused — each always-on one marked, with its phase and how many sessions it holds; and your open and paused sessions, on Datalayer and on this machine, most recently active first. Past six sessions, the first three and the last three are shown, with *show all* between. Each row does what it offers now:
  - an agent: *New session* (the Sessions page's chat on that agent when it is one of your always-on agents, the ones the chat talks to; else its picker, saying so), *Pause* (every session on it is paused, its address kept), *Resume*, *Remove* (asked first: its sessions end, each conversation kept as ended history, and its runtime is deleted — a pause keeps it);
  - a session: *Open* (its chat on the Sessions page), *Pause* (its agent runs on with its other sessions), *Resume* (a session paused with its agent comes back by resuming the agent; one you paused on its own before stays paused then, and is resumed itself once its agent runs), *Remove* (asked first: it is deleted for good, with its conversation; not offered while its agent is paused or changing, its runtime answering only while it runs).
  A refusal is said as the service said it. While an agent is starting, pausing or resuming, the list is read again every five seconds.
- **Recent files**: the five files of this machine opened or saved last, each opened with a click, and *All files*, which leads to *Spaces → This machine*, where files are created, opened, renamed and moved to the trash. See *Spaces* below.
- **Decks**: *New deck* asks a title and opens the new deck; *Open decks* opens your decks. Both run [Datalayer Decks](https://github.com/datalayer/decks)' server in the last folder you worked in (or one you pick), on this machine only, and open it in its own window, where you write and edit decks with its agent and its tools. See *Decks* below.
- **Your website, for AI agents**: its score today beside the score it would have with Agent Server, from its newest audit; *Audit a website* when none is measured yet.
- **Get set up**: the steps to an agent in service — measure your website, publish an agent, connect your website — each marked done or to do, the next one with its button.
- **Traffic**: the requests that reached your published agents, day by day.
- **Your products**: Agent Ready, Agent Studio and Agent Server, each with one line of your own (your websites, your agents published, the week's requests).

### Sessions

*Sessions* is a section of **Agent Server** (*Agent Server → Sessions*), beside *Running agents*, the agents running now, each watched and terminated there.

- **One list, two places.** Your sessions on Datalayer (the ones Agent Studio's Activity lists) and the sessions on this machine, marked, grouped by place and agent, filtered by place, agent, state and title, fifty at a time (*Show more*). Each row says its state and turn, its agent, its turns, where it comes from (cloned, imported) and where it runs — *on this machine · <folder>*.
- **One chat.** A session of either place opens in the app's own chat, with the thread's `⋯` menu: *Resume*, *Switch agent…*, *Clone from here*, *Export*, *Import…*, and the app's own *Rename…*, *Archive*, *End*, *Reveal in Finder* and *Open in Agent Studio*. The same entries are on each row's `⋯` on the list, so a session is renamed, exported or cloned without opening it. A refusal of the runtime — a turn still running, an agent it lacks — is shown as the runtime said it.
- **Team mode or session mode.** A session is created in a mode and keeps it: **team mode**, separate agents that message each other, or **session mode**, one shared session. *Work in a folder…* and *New session on Datalayer…* ask it, team mode being picked unless you choose the other; a new session in session mode on Datalayer is opened at once, in that mode. Each row of a list (the Sessions page, Home, an agent's Activity) and a chat's title bar say a session's mode, and *Add an agent* says what the invited agent reads by it: the messages addressed to it in team mode, the whole session in session mode. A session whose place names no mode is not listed: its place says so.
- **A native agent in your folder.** *File → Work in a folder…* picks a folder, a native agent and the agent it works as; it runs in that folder, behind the Shield, with your folder's own `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` or `.goosehints` kept.
- **Your own agent in a session.** The *Share* of a session on Datalayer has **Add an agent** for whoever may share it: pick Claude Code, Codex, VS Code Copilot, OpenCode or Cursor, for you or somebody who writes in the session, and *Create the invite*. The setup to paste into that agent is shown with a copy button (a `claude mcp add` command, a block for `~/.codex/config.toml`, an entry for `.vscode/mcp.json`, for `opencode.json` or for Cursor's `mcp.json`); it holds the session's address and nothing secret, and no code is handed over. The agent runs on its person's machine, where `agent` is installed (`uv tool install agent-runtimes`, 1.14.32 or later), and joins with a key made on that machine: its person approves that machine once, signed in (`datalayer sign in`), with the command shown under the setup (`agent sessions setup <address> --client <client>`, which says what will read the session and asks). In VS Code with the Datalayer extension, **Datalayer: Attach Copilot to a Session** does both. What the agent reads is said above the form, by the session's mode: in team mode the messages addressed to it and its own, in session mode the whole session. It answers the mentions of it. Open invites are listed under the form, each with *Revoke*. Step by step, per agent: [Your Own Agents](https://datalayer.ai/docs/orchestration/team-sessions/your-agents).
- **Waiting for you.** When a rule says *ask me first*, the request appears whole in the chat — a write's diff, a command — and is approved or declined there. With another window in front, your OS shows a notification naming the agent and the action's class (never its arguments), the dock badge counts the sessions waiting, the tray lists them.
- **Nothing syncs silently.** A session moves between the places by *Export* (a `<uid>.session.jsonl` file where you choose) and *Import…* (the place asked each time).

### Decks

Datalayer Decks' server runs **in a folder**, as a process the app manages: one per folder, on a free port of `127.0.0.1` (never reachable from another machine), its output in the app's log, stopped when you close its window or quit the app. Its agent's Jupyter and its MCP server work on that folder's files; its page is opened from the server's own address in a window of its own, where a page gets the clipboard and no other permission (no camera, microphone or location), and any other address opens in your browser. The deck agent signs in to Datalayer inside that window the first time (its model is Datalayer's AI inference); the app never hands it your token.

It needs `decks` from `datalayer_decks` 1.0.53 or later, installed once: `uv tool install datalayer_decks` (`uv tool upgrade datalayer_decks` for an older one): the first that keeps a deck as `<name>.deck` and writes nothing else in a deck's folder. The app finds it on `PATH`, in `uv tool`'s and `pipx`'s bins, or where `decksPath` in the app's `settings.json` says; when it is missing or older, the app says so and names the line to run. Decks are kept in `~/.datalayer/decks` unless `DATALAYER_DECKS_DIR` says otherwise.

### Spaces

*Spaces* (<kbd>⌘5</kbd> / <kbd>Ctrl</kbd>+<kbd>5</kbd>) holds your documents, notebooks, decks, spreadsheets and boards, in two sections that list them the same way: *Cloud spaces*, the spaces of your account on Datalayer, and *This machine*, the files of this machine the app opened or saved. Both are grouped by kind, with a filter on one kind, and offer the same actions: *New*, *Open*, *Rename*, *Refresh*, and *Delete* (from a space) or *Move to the trash* (on this machine). Signed out, Spaces opens on *This machine*; *Cloud spaces* waits for the sign-in, greyed out in the menu.

The app edits four kinds of files on this machine, each in the editor of its package, with no account and no network needed:

| File | What it is | Editor |
| --- | --- | --- |
| `.deck` | a deck: its slides, theme and notes, as YAML | [Datalayer Decks](https://github.com/datalayer/decks)' deck editor |
| `.cells` | a spreadsheet: its sheets, cells, formulas and charts, as JSON | [Datalayer Cells](https://github.com/datalayer/cells)' spreadsheet editor |
| `.board` | a board: its columns and their cards, as YAML | [Datalayer Boards](https://github.com/datalayer/boards)' board editor |
| `.docs` | a document: rich text, as JSON | [Datalayer Docs](https://github.com/datalayer/docs)' document editor |
| `.ipynb` | a notebook: code cells and their outputs, Jupyter's nbformat 4 | [Jupyter UI](https://github.com/datalayer/jupyter-ui)'s notebook editor |

- **Open**: *Spaces → This machine*, Home's *Recent files*, *Spaces → Open a file…* (<kbd>⌘⇧O</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd>), *Spaces → Open recent*, the command palette, or the file itself: the installed app is registered for the three extensions, so a double-click in your file manager, a file dropped on the app's icon and a file's path given to the app on its command line open it in the window already running (the app runs once). Any other extension is refused with the reason; `.dlex` and `.lexical`, the former names of a document file, are not opened: rename the file to `.docs`.
- **New**: *New document…*, *New notebook…*, *New deck…*, *New spreadsheet…*, *New board…* (the *Spaces* menu, the palette, and *New* on *Spaces → This machine*) ask a title, then where to save. A deck's file is named from its title in lower case with dashes (`Q4 review` gives `q4-review.deck`), the name the decks server knows a deck by.
- **Save** (<kbd>⌘S</kbd> / <kbd>Ctrl</kbd>+<kbd>S</kbd>) writes the file where it is; **Save as…** (<kbd>⌘⇧S</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>) writes it elsewhere and goes on there, never over another file open in the app (close that one first, or pick another name). The keys save the file in front, and no other open file. A file is written beside itself and then put in place, so a save cut short leaves the file as it was. A file with changes not saved is marked *Not saved* on its page and with a dot in the sidebar.
- **Open files** are listed under *Open* in Spaces' sidebar, each closed there; *Back to This machine*, above a file's page, returns to the list and leaves the file open. Closing one with unsaved changes asks first: *Save and close*, *Close without saving*, or cancel. Closing the window or quitting with unsaved changes asks too: *Save*, *Don’t save*, *Cancel*; nothing closes when a save fails, or when a file was changed while it was being saved.
- **No account needed**: signed out, the *Spaces* menu stays usable: *Open Spaces* (<kbd>⌘5</kbd>) shows *This machine* in place of the sign-in page, and a file opened (a double-click, *Spaces → Open a file…*, *New deck…* and the others) is shown in its editor, under a bar of the open files with *Open a file…* and *Sign in*; *Cloud spaces* is greyed out until you sign in; the sign-in page says the files still open and leads back to them. Signing in or out keeps the open files and their unsaved changes.
- **Changed on disk** by another program: a file with nothing unsaved is read again at once, and its page says so; with unsaved changes the page asks, *Reload from disk* (yours are lost) or *Keep my changes* (your next save replaces what is on disk). A save never writes over a change it has not seen. A file moved or deleted is said so; *Save* writes it again where it was.
- **A deck with its agent**: *Open with the deck agent*, on a saved deck's page, runs the decks server in the file's folder and opens that deck in the decks window, where its agent and its MCP tools edit the same `.deck` file; the app's page reads the file again as the agent saves it. It needs a file named in lower-case letters, digits, dots and dashes. The server writes nothing else in that folder: its backups and the rooms of open decks are kept in the app's own data, and the folder's lock in `~/.datalayer/locks`.
- **Rename, delete**: *Rename…* and *Move to the trash*, on a file's page, on each file of *Spaces → This machine*, in *File* while a file is in front (*Rename the file…*, *Move the file to the trash*) and in the palette. A file is renamed in its folder and keeps its extension, never over another file of that name; an open file stays open under its new name, its unsaved changes kept. A deleted file goes to your computer's trash, where it can be put back; it is asked first, and an open one is closed.
- **Cloud spaces**: *Spaces → Cloud spaces* lists the documents, notebooks, decks, spreadsheets and boards of a space of your account, picked in the list of your spaces, with the same list and the same actions as *This machine*: *New* (document, notebook, deck, spreadsheet), *Open*, *Rename*, *Delete* (from the space, after a confirmation) and *Refresh*. These need you to be signed in.
- **Working together**: a document, a notebook, a deck or a spreadsheet of a space is edited with the others who have it open, in Desktop, on the web or in VS Code. What they type shows as they type it, and what you type reaches them the same way; nothing has to be saved for the others to see it. In a document their pictures are above the text, each ringed in their colour, and their carets and selections are drawn in the text; in a notebook their carets are in the cells; in a deck the people on it are in the editor's bar and on the slide they are on; in a spreadsheet they are at the end of the toolbar and their cells are outlined on the grid. Something shared with you to view only says *View only* and takes no typing. Something you may not open says why in its place. A deck or a spreadsheet opens in the same editor as a `.deck` or `.cells` file and still has *Save* (<kbd>⌘S</kbd> / <kbd>Ctrl</kbd>+<kbd>S</kbd>): every change is already shared and kept as you make it, and *Save* updates the copy that readers, the Library and agents see. *Not saved* marks changes that copy does not have yet, a save Datalayer refuses is said with its reason and keeps your changes, and *Back to Cloud spaces* asks first over unsaved changes. Datalayer keeps a deck's YAML without its comments.
- **Share**: every artifact of a space has a *Share* button at the end of its bar, and *Cloud spaces* has one beside the space picked, for the space itself. It opens the same panel as on the web: who has access and at what level, people added by name or handle (and teams and organizations for a space), somebody without an account invited by email, and a link that lets anyone view. Once the panel has read it, the button says how far the thing is shared: private, shared with a number of people, anyone with the link. If you can open something but not change who has access, the button reads *Shared* and the panel shows the list without letting you change it.
- **Copy between the two**: *Copy to this machine*, on an artifact of a space, writes it as a file of its kind where you choose and opens it. *Copy to a space…*, on a deck or a spreadsheet file while you are signed in, creates a copy of the file as it is saved in the space you pick; a notebook or a document file is not copied to a space.

**Where the code runs.** A notebook's cells and a document's code cells run where the list at the top right of the editor says, in three groups:

| Where | What runs the code | Needs |
| --- | --- | --- |
| *In the app (Pyodide)* | Python in the app's own window ([Pyodide](https://pyodide.org) 0.27.1 with IPython), shipped with the app: no server, no network | nothing |
| *This machine* | a Jupyter server the app starts with your Python, on this machine only, in the file's folder; stopped when the app quits | a Python with `jupyter_server` and `ipykernel`: `pip install jupyter_server ipykernel` |
| *Cloud runtimes* | a runtime of Datalayer | to be signed in, and a runtime running |

A `.ipynb` or `.docs` file opens with none picked: nothing is started, and *Run* asks you to pick. A notebook or a document of a space starts on the cloud runtime started last, and takes the two others when picked. Changing where the code runs keeps what you typed. For *This machine* the app uses the first Python that has both packages among: `"pythonPath"` of the app's `settings.json`, the Python beside `agent`, the active virtual or conda environment, `python3` and `python` on your `PATH`; with none it says so, with the line to run. The app's Pyodide holds Python's standard library and IPython; other packages (`numpy`, `pandas`…) are not shipped with it: use *This machine* or a cloud runtime for them.

### Agent Ready

**Agent Ready** measures a website's readiness for AI agents. On *Audit*, type its address and choose where the audit runs (*Agent Ready → Audit a website…* or the palette put the caret there):

- **Audit on Datalayer** (signed in) adds the website to yours and audits it there. The website is then listed on *Past audits* under *Your websites* with its newest score, with every audit of it; pick one to read it again.
- **Audit on this machine** runs the same engine here, with the `agent` command; nothing is saved on Datalayer. It is the way to measure a website before it is public, when only your machine reaches it (`http://localhost:3000`). The audit is listed on *Past audits* under *On this machine* until you close the app. It needs the engine beside `agent`, installed once in the same environment: `pip install datalayer-agent-ready`. When `agent` or the engine is missing, the app says so and names the line to run.

An audit shows the **score** and its grade, the score the website would have **with an Agent Server** when that raises it, the **four layers** (discovery, accessibility, usability, payments) each with its percentage, **what to fix first** (each fix with the points it adds, and whether an Agent Server closes it), and **what each check found**, failed checks first.

Journeys, evaluations, the drafted files, the comparison with other websites and the weekly monitoring are on datalayer.ai: they are listed in the sidebar under *On datalayer.ai*.

### Agent Studio

**Agent Studio** opens on *Your agents*, the app's own page, not a web page: your agents, newest first, each with what its deployments say. Pick one:

- **Build** shows its spec — its kind, model, skills, connections and rules, and the spec itself as YAML — read-only.
- **Try** opens its chat on the runtime of an always-on deployment (turn on *Always on* in its Ship tab), with its approvals answered in the chat; or says why it cannot be talked to here.
- **Activity** lists its sessions, on Datalayer and on this machine, with where each comes from (cloned, imported); a row opens the session on the Sessions page.
- **Deployments** lists each deployment's state, version and runtime, with *Pause* and *Resume* for the version it runs.

Editing an agent, Validate, Ship, the Preview of a draft and usage are on datalayer.ai: each section has *Open on datalayer.ai*, and *New agent on datalayer.ai* is above the list. *Open in Agent Studio* on a session opens its agent's Activity here.

*Environments* is the other section of Agent Studio. What runs is in Agent Server: *Running agents* and *Sessions*.

### Agent Server

**Agent Server** is what happens once an agent runs and is published. Seven sections:

- **Traffic** — the requests that reached your published agents over 30 days, day by day, with the last 7 days' requests, conversations and refusals, the figures by agent, and the latest conversations.
- **Running agents** — the agents running now: created, watched and terminated.
- **Sessions** — your sessions on Datalayer and on this machine, and their chat (see *Sessions* above).
- **Websites** — the websites an Agent Server serves for you. *Add* one by its `https` address: the app shows the DNS record to publish to prove the domain is yours, and *Check the domain* checks it now. A website says *Connected* once it is proven and its Agent Server reported in the last 7 days.
- **Actions** — every action an agent reaches, where it comes from, and what the Shield decides of it: it runs, a person says yes first, or it is refused, with the rule that decided. When your role lets you, *Allow*, *Ask* and *Deny* change it on the spot; the app says when every gateway decides with the change.
- **Permissions** — your own rules, read top to bottom: what is refused, what asks, what runs, then the rules for every action. *Clear* removes a rule you set on one action.
- **Approvals** — the calls that wait for you, each with the agent that asked and until when it waits. *Allow* lets it run when the agent asks again; *Deny* refuses it. A call settled elsewhere says so. The number of calls waiting is shown beside *Approvals* in the sidebar and in the tray.

**When a call comes to wait**, your OS shows a notification that names the agent and the action, never its arguments; clicking it opens *Approvals*. While the app is the frontmost window, the dock icon bounces or the taskbar flashes instead. Your system's own notification settings apply. To turn it off, use the switch *Notify me when a call waits for approval* at the top of *Approvals* or in the tray (it writes `{ "approvalNotifications": false }` in `settings.json`).

The pages agents read, the activity, the playground, the sources, the keys, the installation steps of a website and agent enrichment (your agent's tag added to the pages an Agent Server proxies) are on datalayer.ai: they are listed in the sidebar under *On datalayer.ai*.

### Profile and Settings

Click your avatar at the top right, then *Profile* or *Settings*. Both are also in the command palette, in *View* in the menu bar, and under *Your account* in Home's sidebar.

**Profile** says who is signed in: your picture, name, handle and email; how you sign in, since when you are a member, your account ID and your roles; your organizations and your teams. You can change your first and last name there (*Save*); the header shows the new name at once. Your email, your picture and your public profile are changed on datalayer.ai: *Open on the web* takes you there. Signing out empties the page.

**Settings** (<kbd>⌘,</kbd> / <kbd>Ctrl</kbd>+<kbd>,</kbd>) holds what the app keeps on this machine; every change is kept for the next launch:

- **Appearance** — the colour mode (*Light*, *Dark*, *System*) and the theme.
- **Notifications** — *Notify me when a call waits for approval* (on by default) and *Play a sound when a session needs me* (off by default).
- **Local runtime** — the path to `agent` (empty: the app finds it itself) with what the app finds there, the local runtimes running now, each with *Stop*, and the folders you worked in.
- **On this machine** — the app's folder (*Show in folder*) and its settings file.
- **Services** — the Datalayer services the app talks to. They are set when the app is started (the `DATALAYER_*_URL` variables), not here.
- **About** — the version, and *See the releases*: the app does not update itself.
- **Your account on the web** (signed in) — sign-in and security, API keys, secrets, organizations and teams, plan and billing: each opens its page on datalayer.ai.

### Notebooks, documents, runtimes

- 📓 **Jupyter Notebooks** - Full-featured notebook editing with live kernel execution.
- 📝 **Documents** - Rich text editor with embedded Jupyter cells for narrative documentation.
- 📚 **Spaces** - Browse and manage your documents, notebooks, decks, spreadsheets and boards, in your Datalayer spaces and on this machine.
- ⚙️ **Runtime Management** - Create, monitor, and terminate cloud computing runtimes.
- 🌍 **Environment Selection** - Choose from Python, R, Julia, and specialized ML environments.

## 📥 Installation

### Download the application

Download the latest version for your operating system from the [releases page](https://github.com/datalayer/desktop/releases/latest):

- **macOS**: `.dmg` (Universal - works on Intel & Apple Silicon)
- **Windows**: `.exe`
- **Linux**: `.AppImage`

**0.1.0 is a development build.** The installers are not signed: on macOS, right-click the app and choose *Open* the first time; on Windows, *More info → Run anyway*. The app does not update itself yet: download the next version from the releases page.

### A native agent on your machine

To work with a native agent in a folder of yours, the app needs `agent` — the Datalayer agent runtime — installed on your machine, with the Shield, at **1.13.82 or later** (the release whose `agent run local:` is a server on this machine):

```bash
uv tool install 'agent-runtimes[shield]'
```

(or `pipx install 'agent-runtimes[shield]'`). The app finds it on your `PATH`, in `uv tool`'s and `pipx`'s folders, or at the path you set in its settings; an older `agent`, or none, is refused in a sentence naming this line. Nothing is bundled: the same `agent` serves your terminal (`agent sessions list`) and the Datalayer extension for VS Code.

For the agent itself (Claude Code, Codex), the app checks what the agent needs — Node, the agent's adapter, its credential (`ANTHROPIC_API_KEY` for Claude Code, from your environment or typed once into the app's keychain, never shown or logged) — and offers to install the missing part, showing the command whole before it runs.

### System Requirements

- **Operating System**: macOS 10.12+, Windows 10+, or Linux
- **Memory**: 4GB RAM minimum (8GB recommended)
- **Storage**: 500MB available space
- **Internet**: Required for cloud features

## 🚀 Getting Started

1. **Download and Install** the application for your operating system.
2. **Launch** Datalayer Desktop.
3. **Sign in** - *Sign in with GitHub* or *Sign in with Google* opens Datalayer's sign-in in a small window of the app, closed once you are signed in. A token typed with its Run URL (*or with a token*, under the buttons) is the second way, for a self-hosted Datalayer or a machine without the browser flow. Your token is held by the app's main process only and kept in your OS keychain; no page of the app ever receives it.
4. **Home** - the app opens on Home: your agents and sessions, your website's score, the steps to get set up, your traffic. *Agent Server → Sessions* lists your sessions: the ones on Datalayer, and *No session on this machine yet — File → Work in a folder…* until you open a folder.
5. **Work in a folder** - *File → Work in a folder…*, pick a folder, Claude Code and the blank harness agent: the session's first line says your folder's instructions file is kept. Ask for an edit: the diff appears in the chat and the file changes in your folder. When a rule asks you first, decide in the chat.
6. **A session on Datalayer** - *File → New session on Datalayer…* lists your always-on agents (turn on *Always on* in the agent's Ship tab on datalayer.ai); pick one and talk to it in the same chat. A session listed *on Datalayer* opens on the always-on runtime of its agent; one whose agent is not always on says so.
7. **Come back** - quit and reopen: the local session is listed *paused* with its folder and resumes on it. `agent sessions list` in a terminal and VS Code's Sessions view show the same sessions; a session started in VS Code appears here as *open in VS Code or a terminal* until VS Code pauses it.

### Where things live

- **Sessions on this machine**: `~/.datalayer/sessions/<uid>/entries.jsonl`, one store for every local runtime on the machine (the app's, your terminal's, VS Code's).
- **The app's settings and keychain entries**: Desktop's user data folder — `~/.config/Datalayer Desktop` on Linux, `~/Library/Application Support/Datalayer Desktop` on macOS, `%APPDATA%\Datalayer Desktop` on Windows.
- **Your documents, notebooks, decks, spreadsheets and boards on this machine**: the `.docs`, `.ipynb`, `.deck` and `.cells` files where you saved them; the app keeps only the list of the twelve opened last, in `recent-files.json` of its user data folder: what *Spaces → This machine* lists.
- **Your documents, notebooks, decks, spreadsheets and boards on Datalayer**: in the spaces of your account, listed by *Spaces → Cloud spaces*.
- **An exported session**: the `<uid>.session.jsonl` file you chose; credentials never travel with it.

### The menu

*File*: Work in a folder…, New session on Datalayer…, Import a session…, Stop the local runtime; and Save, Save as…, Rename the file… and Move the file to the trash while a file is in front. *View*: Home, Profile, Settings…, the command palette, the developer tools. *Agent Ready*, *Agent Studio*, *Agent Server*: each product's sections and actions; *Agent Server* has Running agents, Sessions, Open the last session, Export the session… and Show the session’s agent. *Spaces*: Open Spaces, Cloud spaces, This machine, New document…, New notebook…, New deck…, New spreadsheet…, Open a file…, Open recent. *Help*: Datalayer docs, Report a problem. *Sign out* is in the app menu on macOS and under *File* elsewhere. The shortcuts are in the menu.

Signed out, the menu lists the same entries, and the ones that need your account are greyed out, their shortcuts with them. What stays usable needs no account: under *File*, Save, Save as…, Rename the file…, Move the file to the trash and Quit; *Edit*; under *View*, reload, zoom, full screen and the developer tools; under *Spaces*, everything but *Cloud spaces*; *Help*; and, on macOS, *Window* and the app menu's About, Services, Hide and Quit. *Agent Ready*, *Agent Studio* and *Agent Server* are greyed out whole.

## 🧑‍💻 Running from source

```bash
git clone https://github.com/datalayer/desktop.git
cd desktop
git checkout feat/agent-chat-apps   # until 0.1.0 is released
npm install
npm start                            # development mode, hot reload, DevTools
```

`DATALAYER_IAM_URL` points the app at another Datalayer; `DATALAYER_LANDING_URL` at another site for what the product tabs open on the web (the development server, `http://localhost:3063`, is used in development by default).

### Tests

```bash
npm run test:unit     # vitest: the main process's services, the pure modules, the renderer's pages
npm run build         # the app's bundle (not an installer)
npm run test:e2e      # Playwright: the app launched from its build with a stub `agent` and a stub sign-in
```

The e2e suite needs no Datalayer account, no Python and no model: `tests/mocks/agent` stands in for `agent`, `tests/mocks/iam.ts` for Datalayer's sign-in and Agent Studio's services. On a Linux box without a display: `xvfb-run -a npm run test:e2e`. Both suites run in CI on every push.

### The pass before 0.1.0

What is checked on a real machine, with Claude Code and a funded key, before the version is tagged:

1. `uv tool install 'agent-runtimes[shield]'` at 1.14.32 or later (the first whose sessions say their mode); an older `agent` is refused in a sentence.
2. `npm start` on the branch, or the development build from the GitHub pre-release.
3. *Sign in with GitHub* inside the app; the app lands on **Home**; *Agent Server → Sessions* shows the sessions Datalayer's Activity lists, and *No session on this machine yet*.
4. *File → Work in a folder…* on a folder **with** its own `CLAUDE.md`, Claude Code, the blank harness agent: the session's first line says the file is kept.
5. A turn edits a file: the diff row in the chat, the file changed in the folder.
6. A `git push` asked: with another window in front, the OS notification names the class and not the arguments, the badge says 1, the chat shows the request whole; *Decline* from the chat, the agent told.
7. *Switch agent…* to Codex, the sentence shown and the agent told; *Clone from here* at turn 1 gives a *paused* row; *Export* to a file; *Import…* of that file with *on Datalayer* picked gives a new *paused* row on Datalayer, resumed in the same chat.
8. A session on Datalayer from the web's Activity opened from the list and resumed.
9. The app quit and reopened: the local session listed *paused* with its folder, resumed on the folder's runtime; `agent sessions list` and VS Code's Sessions view show the same local sessions; a session started in VS Code appears as *open in VS Code or a terminal* until VS Code pauses it.
10. Then the tag `v0.1.0`.

### A native agent in your folder

Datalayer Desktop runs a native agent (Claude Code, Codex) in a folder of yours, under the Shield's rules, as a **session** on this machine. It needs `agent` from Agent Runtimes on your machine, at 1.13.82 or later, installed once:

```bash
uv tool install 'agent-runtimes[shield]'
```

Desktop looks for `agent` on your `PATH`, then under `uv tool`'s and `pipx`'s folders; to point it elsewhere, put `{ "agentPath": "/path/to/agent" }` in `settings.json` in Desktop's user data folder (`~/.config/Datalayer Desktop` on Linux, `~/Library/Application Support/Datalayer Desktop` on macOS, `%APPDATA%\Datalayer Desktop` on Windows). When `agent` is missing or too old, Desktop says so and names the install line; nothing is bundled.

- **One runtime per folder.** For each folder you work in, Desktop starts its own `agent run local:` on a port of this machine and stops it when you quit or choose **File → Stop the local runtime**. At launch it starts the runtime of the last folder you worked in, so your sessions on this machine are listed right away; the last ten folders are remembered.
- **Where sessions live.** On this machine, in `~/.datalayer/sessions` — the same store `agent sessions …` in a terminal and the Datalayer VS Code extension use, so a session started there is listed here too (one that is still open elsewhere says so, and is resumed here once it is paused). On Datalayer, in your account; the list shows both places.
- **What the agent gets.** A trimmed environment (your `PATH`, home and locale, never your whole shell), the folder as its workspace, and only the credential its harness declares — `ANTHROPIC_API_KEY` for Claude Code — taken from your environment first, else from the key you give Desktop once, kept encrypted in the OS keychain (never in settings, never shown, never logged). Desktop says which it used. A machine without an OS keychain keeps nothing: set the key in your environment instead. Signed in, the agent also gets your Datalayer token and IAM address so the Shield can read your organization's policy.
- **Before the agent starts**, Desktop checks what the harness needs — Node and its version, git, the pinned adapter, the credential — and offers `agent-shield setup --harness <id>` for what is missing, the command shown whole before it runs.
- **Approvals.** When a rule says _ask me first_, the request appears whole in the chat, and you approve or decline it there — on this machine over the runtime's own channel, on Datalayer through Tool Approvals; one answered elsewhere says so.
- **Desktop tells you.** When a session not in front asks for a decision, asks you a question, finishes a turn or loses its runtime, the OS shows a notification that names the agent, the action and its class (`execute`, `write`, …) and never the arguments; clicking it opens that session. While Desktop is the frontmost window the dock icon bounces or the taskbar flashes instead. The dock badge and the tray count the sessions waiting for you. A sound is off unless you put `{ "attentionSound": true }` in `settings.json`.

## 📚 Documentation

- **User Guide**: [datalayer.ai/docs](https://datalayer.ai/docs)
- **API Documentation**: [datalayer-desktop.netlify.app](https://datalayer-desktop.netlify.app)

## 🤝 Community & Support

- **Issues**: [GitHub Issues](https://github.com/datalayer/desktop/issues)
- **Discussions**: [GitHub Discussions](https://github.com/datalayer/desktop/discussions)
- **Discord**: [Join our Discord](https://discord.gg/datalayer)

## 🔧 For Developers

If you want to contribute or build from source, please see:

- [DEVELOPMENT.md](DEVELOPMENT.md) - Development setup and architecture
- [CONTRIBUTING.md](CONTRIBUTING.md) - Contribution guidelines
- [RELEASE.md](RELEASE.md) - Release and packaging instructions
- [AGENTS.md](AGENTS.md) - Agent instructions and troubleshooting guide

## 📄 License

This project is licensed under the BSD-3-Clause License - see the [LICENSE](LICENSE.txt) file for details.

## ☰ About Datalayer

[Datalayer](https://datalayer.io) is an AI platform for data analysis, making advanced data science accessible to everyone.

---

<p align="center">
  <strong>Ready to accelerate your data science?</strong><br>
  <a href="https://datalayer.app/">Get started with Datalayer today!</a>
</p>
