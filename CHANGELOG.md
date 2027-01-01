# Changelog

## 0.1.29

- **An agent's Plays are its Audits** on Home, as on datalayer.ai.

## 0.1.28

- **Agent Studio lists your own agents only.** *Your agents* also listed the agents shared with you and the public demos Datalayer maintains (Shopper Demo, Disaster Assessor and the others). They are on datalayer.ai.
- **A board's card is dropped anywhere on a column**: on its name, on *Add a card*, below it, or between two columns, where the nearest one takes it. Only the cards' own area took it, a narrow strip in an empty column, and the card went back anywhere else. `@datalayer/boards` 1.0.7.

## 0.1.27

- **A deck opened with its agent leaves its folder as it was**: the decks server keeps its backups and the rooms of open decks in the app's own data, and the folder's lock in `~/.datalayer/locks`, where a `decks` command run in a terminal on the same folder meets it. `.decks.lock`, `.backups` and `.rooms` are no longer written beside your `.deck` files; those an earlier version left can be deleted. Needs `datalayer_decks` 1.0.53 or later: an older one is refused with the line that updates it.
- **One order for what New creates**: Document, Notebook, Spreadsheet, Deck, Board, as the Spaces sidebar of the web application lists them. Home's *New* button, the File menu, the command palette and the filters of the manager follow it.
- `@datalayer/decks` 1.0.53, `@datalayer/docs` 1.0.20, `@datalayer/cells` 1.0.22, `@datalayer/boards` 1.0.6.

## 0.1.26

- **Boards**: a board is columns of cards, drawn by Datalayer Boards. Spaces lists the boards of a cloud space beside its documents, notebooks, decks and spreadsheets: *New board* makes one with three columns, and it opens in the board editor, in its room, with the people who have it open; a card moved is seen by everybody at once, *Save* updates the copy readers see, and Share works as for a deck. On this machine a board is a `.board` file (the YAML of its columns and cards): *New board…* in the File menu, the command palette and Home's *New* button, opened from the file manager, renamed, moved to the trash, copied to a space and back.
- **Sign in**: the form has the focus in *Handle*, ready to type, each time it comes in front (at launch, and after a sign-out).
- **A session with no name is called *Unnamed session*** everywhere: Home, an agent's Activity, the chat's title, a row's menu and the Share dialog. It was shown by its uid or as *A conversation*. `@datalayer/agent-runtimes` 1.14.39.
- **People in a header**: in a spreadsheet and a board of a space, the people who have it open are at the end of the editor's first row, as in a deck.
- `@datalayer/boards` 1.0.4, `@datalayer/cells` 1.0.21, `@datalayer/core` 1.3.11, `@datalayer/loro-sync` 2.5.0.

## 0.1.25

- **A session has a mode: team mode or session mode.** Team mode is separate agents that message each other; session mode is one shared session. The mode is chosen when a session is created and kept for its life: *Work in a folder…* and *New session on Datalayer…* ask it (team mode unless you pick the other), and a new session in session mode on Datalayer is opened at once, in that mode. Every list says each session's mode (the Sessions page, Home, an agent's Activity), a chat's title bar says it after the session's name, and *Add an agent* says what the invited agent reads by it: the messages addressed to it in team mode, the whole session in session mode. A session whose place names no mode is not listed as one or the other: its place says so in a sentence.
- **`agent` 1.14.32 or later on this machine**: the first whose sessions say their mode. An older one is refused when the app finds it, with the line that updates it (`uv tool install 'agent-runtimes[shield]'`).
- **Local sessions can be talked to in the installed app.** The installed app admitted only the local runtimes running when its window loaded (its Content Security Policy), so a session in a folder opened after that could be listed and never answered. A runtime started later is now reached like the others.
- **Windows: a stopped runtime stops, and the app quits.** A local runtime stopped from the app kept running on Windows, and kept the app from quitting.
- **Much smaller installers**: an installer ships only what the app's main process loads; the rest is already in the app's bundle.
- `@datalayer/agent-runtimes` 1.14.32.

## 0.1.24

- **Sessions: an agent of your own joins with its machine's key, and no code**: *Add an agent* in a session's Share makes the invite and shows the setup to paste, which holds the session's address and nothing secret, with the command its person runs once on the agent's machine, signed in, to approve that machine (`agent sessions setup <address> --client <client>`). The one-time code is gone. An invite listed says so while it waits for its machine's approval. It takes `agent` (agent-runtimes) 1.14.29 or later on the agent's machine.
- `@datalayer/agent-runtimes` 1.14.29.

## 0.1.23

- **Team Sessions**, as on the web, in the chat's title bar of a session on Datalayer: its **collaborators** (its person, whoever it is shared with, the agents taking part, a native agent that is away said *Away*), each drawn as on the rest of Datalayer — picture, name, and the details of a person, a team or an organization on a click; the **(i)** button, which opens the session's information in an overlay; and the session's **name**, edited in place.
- `@datalayer/agent-runtimes` 1.14.26.
- **Open the last session** is the name of the command and menu entry that was *Resume the last session*: it opens the last session that is not ended, and only a paused one is resumed.
- **Sessions: add an agent of your own from Share**, as on the web: the Share of a session on Datalayer lets whoever may share it invite Claude Code, Codex or VS Code Copilot (theirs, or that of somebody who writes in the session), shows the setup to paste with a copy button, and lists the open invites with Revoke. The invites are read in one request when Share opens, through the main process, which holds the token.
- **A session has a name, not a title**: its chat's title bar, Home, Activity and the Sessions page say its name; the Sessions page filters by Name; renaming sends `{name}` to the runtime and to ai-agents.
- **Sessions: the name and the (i) of a session**, in its chat's title bar on Datalayer, as on the web: its person renames it in place (Enter saves, Esc cancels; an ended one at ai-agents, a live one on its runtime), and the (i) opens its information in one read (agent and whom it runs as, timing, turns, tokens, credits, runtime, people).
- **Native agent, where coding agent was said**: Claude Code, Codex and VS Code Copilot are native agents. *Work in a folder…*, the Sessions page, the pickers, an approval's words (*The native agent in <folder>*), the command palette and the README say so.

## 0.1.22

- **Agent Studio's mark is the filled sparkle**, as on the web.
- **Home: the New button** (Document, Notebook, Spreadsheet, Deck) stands in the page header beside refresh, out of the sessions card.
- **Sessions: who is in a session, and its Share**, in the chat's title bar of a session on Datalayer, as on the web: the collaborators stack (its person and whoever it is shared with, bright when present) and Share, which opens who it is shared with among the agent's collaborators (read only for somebody it is shared with). Read once when the session is shown, by the main process.

## 0.1.21

- **Home: a New button** in the Sessions row creates a document, a notebook, a spreadsheet or a deck on this machine; a pick in its menu creates one at once, the current kind included.
- **Agent Studio's mark is one star**, as on the web.
- `@datalayer/primer-addons` 1.0.69, `@datalayer/docs` 1.0.17 (report evidence blocks), `@datalayer/loro-sync` 2.3.0.

## 0.1.20

- **Insert works for every block in a document**: Excalidraw drawings, spreadsheets, decks, videos, columns and the other blocks Insert and `/` offer now land in the document. The editor is the same as on the web.
- **A chat takes the whole view** on Sessions, and follows the theme you chose for the app.
- **Help → Developer Tools** (Ctrl+Shift+I).
- **A calmer About box**, in light or dark.
- **Home**: no New deck nor Open decks in the Sessions row.

## 0.1.19

- **Icons as on the web**: History for sessions, Agent for running agents, Rows for notebooks, Alert for approvals.
- **An agent with no session keeps its row and its actions** on Home, where it used to disappear.
- **Starting, pausing and resuming show their phase**, no longer _Running_.
- **A local session is shown running only when a runtime holds it.**

## 0.1.18

- **Home shows your agents by name, with their sessions under them.** The Sessions block reads like the web's signed-in Home: "N agents on · N sessions open", a By agent / Separate toggle, and See all sessions. Agents carry the name you gave them, no longer their runtime's technical name. Each session row has the same actions as on the web: Chat opens it, Plays opens the agent's activity, Pause and Resume, and Remove.

## 0.1.17

0.1.16 was not released: its release stopped on a missing changelog section. 0.1.17 carries its changes.

- **JupyterLab 4.7**: the app builds on JupyterLab 4.7 (`@jupyterlab/services` 7.7); 4.6 is no longer supported.
- `@datalayer/loro-sync` 2.2.2, on `loro-crdt` 1.21.3: importing many updates into a shared document no longer slows down as the document grows.

## 0.1.15

- **Share opens for the person signed in.** The Share panel said "Sign in to Datalayer to share" to everybody, signed in or not: it now opens on who has access, as on the web.
- **An expired sign-in is cleared at launch**, instead of being kept and tried again: the app opens signed out and asks to sign in once.
- **Your avatar**: the one you chose (an icon such as the space invader, or an emoji) is drawn on the Profile page, the header and its menu, before your picture or your initial.
- **Focus rings only after a key**: a menu opened by hovering, or a sidebar entry clicked, no longer wears a thick border; Tab and the arrows still show where you are.
- **Six theme swatches a line** in the appearance menu.
- **Download names without spaces**: `Datalayer-Desktop-0.1.15.AppImage`, `Datalayer-Desktop-0.1.15-universal.dmg` and `.zip`, `Datalayer-Desktop-Setup-0.1.15.exe`.
- `@datalayer/cells` 1.0.15, `@datalayer/loro-sync` 2.2.1.

## 0.1.14

- **Decks, spreadsheets and notebooks of a space are edited together**, as documents already were: everybody with one open, in Desktop, on the web or in VS Code, edits the same deck, workbook or notebook, and sees the others' changes as they are made and where they are. Something shared with you to view only says *View only*; something you may not open says why. A deck or a spreadsheet keeps *Save*, which now updates the copy readers see; the changes themselves are shared and kept as you make them.
- **Share**: a *Share* button on every artifact of a space and on the space picked in *Cloud spaces* opens the same panel as on the web: who has access and at what level, an invitation by email for somebody without an account, a view-only link.
- A notebook of a space no longer uses the earlier collaboration: while somebody still has it open with it elsewhere, the notebook says so and opens by itself once it is closed there.
- `@datalayer/core` 1.3.9, `@datalayer/docs` 1.0.13, `@datalayer/decks` 1.0.46, `@datalayer/loro-sync` 2.2.0, `@datalayer/jupyter-react` 2.0.33, `@datalayer/agent-runtimes` 1.14.16, `@datalayer/primer-addons` 1.0.68.

## 0.1.13

- **Home**: your agents, sessions and recent files come first; the ring of the three products sits below them, as on the web's home.
- `@datalayer/decks` 1.0.45.

## 0.1.12

- **Spaces is a product**: the fifth one in the header's switch, after Agent Server, with its own menu and <kbd>⌘5</kbd> / <kbd>Ctrl</kbd>+<kbd>5</kbd>. It holds your documents, notebooks, decks and spreadsheets in two sections: *Cloud spaces*, the spaces of your account, and *This machine*, the files of this machine. *Spaces* is no longer a section of Agent Studio.
- **One list for both**: the two sections list their artifacts the same way, grouped by kind (*Documents*, *Notebooks*, *Decks*, *Spreadsheets*) with a filter on one kind, each with its name, where it is and when it last changed when that is known. The actions have the same words on both sides: *New* (one of the four kinds), *Open*, *Rename*, *Refresh*, and *Delete* from a space (after a confirmation) or *Move to the trash* on this machine. *Cloud spaces* also picks the space; *This machine* also has *Open a file…*, *Show in folder* and *Remove from the list*.
- **A click anywhere on a row opens it**: each artifact is a row with its kind's mark, its name, where it is and when it changed; the row lights up under the pointer and its other actions (rename, copy, delete) sit on its right. A kind with nothing yet offers to create one.
- **Copy between the two**: *Copy to this machine* writes an artifact of a space as a file of its kind, where you choose; *Copy to a space…* copies a deck or a spreadsheet file to a space of your account. A notebook or a document file is not copied to a space.
- **What you open is a place of Spaces**: a notebook, a document, a deck or a spreadsheet of a space and a file of this machine are listed under *Open* in Spaces' sidebar, each with *Back* to the section it belongs to.
- **A deck follows the app's theme**: a deck with *Follow the host* is drawn in the theme and colour mode the app wears (it was drawn in the decks' default theme); a deck that says a theme and a colour mode of its own is shown in them.
- **A deck opens with the slide taking the width**: the thumbnails start closed (the *Thumbnails* button opens them) and the deck's buttons show their icon alone, each keeping its name as its tooltip.
- **The appearance menu** shows at most five theme swatches on a line.
- **Signed out**: *Open Spaces* shows *This machine*, which needs no account; *Cloud spaces* asks you to sign in.
- **The menu**: *New document…*, *New notebook…*, *New deck…*, *New spreadsheet…*, *Open a file…* and *Open recent* moved from *File* to *Spaces*. *File* keeps *Save*, *Save as…*, *Rename the file…* and *Move the file to the trash* while a file is in front. *New deck file…* is *New deck…*.
- **Home**: *Your files* is *Recent files*, the five files opened or saved last, each opened with a click, and *All files*, which leads to *Spaces → This machine*.
- **A document of a space opens in the editor that runs its code cells**, with the list of where the code runs; an artifact deleted from its space closes its editor.
- A space's description is not edited in the app any more: an artifact is renamed, its description left as it is. An artifact of a kind the app does not edit is not listed.
- **A recent file that cannot be looked at** (its folder closed to your account) no longer empties Home's *Recent files* and *This machine*: it stays in the list, without when it changed.
- **Closing a deck or a spreadsheet of a space from the sidebar** while another page is in front no longer leaves the main area blank: *Cloud spaces* comes forward.
- **An artifact renamed in its space** takes its new name in the sidebar and in its open editor, which keeps what it holds.
- ***Copy to a space…*** reads the file and nothing else: a file open in the app is still told of a change on disk, and the recent files keep their order.
- ***Refresh* on *Cloud spaces*** reads your spaces again when none is picked: after a read that failed, or once your account has its first space.
- **A space picked while something was created, renamed or deleted in another** keeps its own artifacts in the list.
- **The menu, signed out**: every menu and entry is listed, and the ones that need your account are greyed out instead of hidden (*New session on Datalayer…*, *Sign out*, *Show the session’s agent*) or left usable (*Spaces → Cloud spaces*). *Edit*, and *View*'s reload, zoom and full screen, are usable signed out on every OS.

## 0.1.11

- **A save made while a file is renamed or moved to the trash is not lost**: saves, renames and the trash take their turn per file, so a rename never deletes a version saved meanwhile.
- **This machine finds Python on Windows**: Python is asked for Jupyter without a shell, so the question arrives whole and a Python in a folder with a space is found.
- **Switching where the code runs back and forth waits for the new connection**: a place left is never handed back as ready.
- **A rename keeps a change made on disk**: a file another program changed before it was renamed still says so, and Save does not overwrite it.
- **A deck or a spreadsheet of a space with unsaved changes is asked about when the window closes**, like a file of this machine.
- **A Jupyter server that stalls while starting fails at its minute**, and is stopped.
- **Cloud runtimes leave the list at sign-out**: a document or a notebook that was using one says so and asks where the code runs again; they come back at sign-in.
- **A notebook at the root of a drive (`C:\analysis.ipynb`) runs on this machine.**
- **Two notebooks on kernels of this machine or the cloud keep their connections** when one of them closes.

## 0.1.10

- **Decks and spreadsheets of a space**: *Agent Studio → Spaces* lists the decks and the spreadsheets of a space in their own sections, beside its notebooks and documents, with *New deck* and *New spreadsheet*. Each opens in the editor of a `.deck` or `.cells` file and is saved to Datalayer with *Save* (<kbd>⌘S</kbd> / <kbd>Ctrl</kbd>+<kbd>S</kbd>); changes not saved are marked, a save Datalayer refuses is said with its reason, and leaving over unsaved changes asks first. They are renamed, downloaded and deleted from their row, as a notebook or a document is.
- **Rename a file, move it to the trash**: *Rename…* and *Move to the trash* on a file's page and on each file of Home's *Your files*; *Rename the file…* and *Move the file to the trash* in *File* and in the command palette. A file is renamed in its folder, never over another one, and stays open with its unsaved changes; a deleted file goes to your computer's trash after a confirmation.
- **Notebooks as files**: the app opens, creates and saves `.ipynb` files of this machine (Jupyter's nbformat 4), with no account needed: *New notebook…* and *Open a file…* on Home, in *File* and in the command palette, the recent files, *Save* and *Save as…*, and a double-click on a `.ipynb` file when the app is its program. A notebook just opened is not *Not saved*: what the editor writes by opening it (the kernel's name, each cell marked editable) is not an edit. A save lays the file out as Jupyter does, so only what you changed differs.
- **Where the code runs**: a notebook and a document's code cells run in one of three places, picked in the same list: *In the app (Pyodide)*, Python in the app's own window, with no server and no account; *This machine*, your own Python; *Cloud runtimes*, a runtime of Datalayer, when signed in. A file of this machine opens with none, starts nothing, and *Run* asks you to pick; a notebook or a document of a space still starts on the cloud runtime started last. Changing where the code runs keeps what you typed.
- **Pyodide works offline**: Pyodide 0.27.1, IPython and the kernel's packages ship with the app (about 26 MB), so Python in the app starts with no network and the app loads nothing from a CDN. Other packages (`numpy`, `pandas`…) are not shipped: `%pip install` and their import do not work in the app's Pyodide yet; use *This machine* or a cloud runtime for them.
- **Kernels of this machine**: *This machine* starts a Jupyter server with your Python, on this machine only, in the file's folder, and stops it when the app quits. The app looks for a Python with `jupyter_server` and `ipykernel`: `"pythonPath"` of the app's `settings.json` first, then the Python beside `agent`, the active virtual or conda environment, then `python3` and `python` on your `PATH`. With none, it says so with the line to run: `pip install jupyter_server ipykernel`.
- **Code cells in a `.docs` file run**: once a place is picked in the bar above the document. Until then nothing is started and nothing is called, as before.
- For those who build the app: `npm run build` first runs `npm run pyodide:fetch`, which downloads Pyodide and the kernel's wheels into `resources/pyodide`, each file checked against its SHA-256; a second run downloads nothing.

## 0.1.9

- **A document just opened is not unsaved**: a `.docs` file read *Not saved* as soon as it opened, before any edit, when the editor writes more than the file holds (a document written by hand or by another tool). A document is unsaved from its first edit, and saved again when an undo brings it back.
- **A document of this machine stays on this machine**: opening a `.docs` file no longer asks Datalayer's Jupyter server for kernels and sessions, signed in or not. Its code cells do not run in the app.
- **The deck editor fits the window**: its toolbar wraps onto a second line in a narrow window, with no sideways scroll to reach *Add slide* and *Edit slide*.
- Needs `@datalayer/decks` 1.0.42, `@datalayer/agent-runtimes` 1.14.0, `@datalayer/jupyter-react` 2.0.30 and `@datalayer/core` 1.3.7.

## 0.1.8

- **Decks, spreadsheets and documents as files**: the app opens, creates and saves `.deck`, `.cells` and `.docs` files of this machine, each in the editor of its package ([Datalayer Decks](https://github.com/datalayer/decks), [Datalayer Cells](https://github.com/datalayer/cells), [Datalayer Docs](https://github.com/datalayer/docs)), with no account needed.
- **Your files**, on Home: *New deck file…*, *New spreadsheet…*, *New document…*, *Open a file…* and the twelve files opened last. The same in *File* in the menu bar (with *Open recent*, *Save* <kbd>⌘S</kbd> and *Save as…* <kbd>⌘⇧S</kbd>), in the command palette, and <kbd>⌘⇧O</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> opens a file. Open files are listed under *Open* in Agent Studio's sidebar.
- **The three extensions are the app's**: a double-click on a `.deck`, `.cells` or `.docs` file opens it in the app, in the window already running. The app now runs once: a second launch hands its files to the first and quits.
- **Nothing lost unasked**: closing a file, closing the window or quitting with unsaved changes asks first. A file changed on disk by another program is read again when nothing is unsaved, and asked about otherwise; a save never writes over a change it has not seen, *Save as…* never over another open file, and the window does not close over a change made while a file was being saved.
- **Signed out too**: a file opened without an account is shown in its editor in place of the sign-in page, and *File*'s entries for the files stay usable; signing in or out keeps the open files.
- **A document file is `.docs`**: `.dlex` and `.lexical` are not opened, and the app says to rename the file.
- **A `.deck` file with the deck agent**: *Open with the deck agent* runs the decks server in the file's folder and opens that deck in the decks window. It needs `decks` 1.0.40 or later; the app says so, with the line to run, when it is older.
- Needs `@datalayer/decks` 1.0.40, `@datalayer/cells` 1.0.13 and `@datalayer/docs` 1.0.8.

## 0.1.7

- **The avatar's menu**: the avatar at the top right opens a menu with your name, your handle and your email, then *Profile*, *Settings* and *Sign out*. It opens on hover and on a click, and from the keyboard.
- **Profile**, a page of the app: who is signed in (picture, name, handle, email), how you sign in, since when, your account ID, your roles, your organizations and your teams. Your first and last name are changed there; the rest is a click away with *Open on the web*. Signing out empties it, and a profile that answers late is never shown to the next person.
- **Settings**, a page of the app (<kbd>⌘,</kbd> / <kbd>Ctrl</kbd>+<kbd>,</kbd>): the colour mode and the theme; the notification of a call that waits for approval and the sound of a session that needs you; the path to `agent`, the local runtimes running (each stopped there) and the folders worked in; the app's folder and its settings file; the services the app talks to; the version with a link to the releases; and the account's pages on datalayer.ai (sign-in and security, API keys, secrets, organizations, plan and billing). Every change is kept for the next launch.
- *Profile* and *Settings* are also in the command palette, in *View* in the menu bar, and under *Your account* in Home's sidebar.
- **Sessions and the running agents are in Agent Server**, no longer in Agent Studio: *Agent Server → Sessions* and *Agent Server → Running agents* (it was *Active agents*), beside Traffic, Websites, Actions, Permissions and Approvals. Agent Studio keeps what builds: *Your agents*, *Spaces*, *Environments*. *Resume the last session*, *Export the session…* and *Show the session’s agent* are in the *Agent Server* menu, and the palette lists *Work in a folder…*, *New session on Datalayer…*, *Import a session…* and *Resume the last session* under Agent Server; every shortcut is the one it was. A session's notification or tray entry opens *Agent Server → Sessions*.
- The release guide matches the release workflow: a release carries the macOS disk image and zip, the Windows installer and the Linux AppImage.

## 0.1.6

- **The same navigation as the web**: a product switch in the header (*Home*, *Agent Ready*, *Agent Studio*, *Agent Server*) and a sidebar for each product. Sessions, your agents, the active agents, Spaces and Environments are sections of Agent Studio; the flat tabs are gone. Coming back to a product takes you to the section you left it on. What a product keeps on the web is listed under its sections.
- **Home**: your website's score today beside the score with Agent Server, the steps to get set up with the next one's button, the traffic of your published agents, what waits for your approval, and the three products. The app opens on Home after sign-in.
- **The ring on Home**: Ready, Studio, Serve, and back, around your agent, at the top of Home. Each step opens its product; beside it, one line a step. Each product keeps its step’s colour on its Home card, in the header’s switch and on its sidebar’s title.
- **Agent Ready**: a website audited on Datalayer (saved with its past audits) or on this machine with `agent ready audit` (nothing saved on Datalayer); its score, the score with an Agent Server, the four layers, what to fix first and what each check found. Two sections: *Audit* and *Past audits*.
- **Agent Server**: the traffic of your published agents, your websites with the record that proves each domain, the actions and what the Shield decides of each (changed here when your role allows), your permissions, and the calls that wait for you, allowed or denied here.
- **Command palette**: <kbd>⌘K</kbd> / <kbd>Ctrl</kbd>+<kbd>K</kbd>, or *Search actions* in the header: every action by name (*Audit a website*, *Open approvals*, *Add a website*, *New agent*…) and every section.
- **Approvals outside the window**: the tray lists the calls waiting and your website's last score; a call that comes to wait is notified by your OS (the agent and the action, never the arguments), and a click opens *Approvals*. *Notify me when a call waits for approval*, on Approvals and in the tray, turns it off (`"approvalNotifications": false` in `settings.json`).
- **Menu bar**: *Agent Ready*, *Agent Studio* and *Agent Server* menus with their actions, replacing the flat *View* list and the *Sessions* menu (its entries are in *Agent Studio*). Shortcuts: Home ⌘1, Agent Ready ⌘2, Agent Studio ⌘3, Agent Server ⌘4, command palette ⌘K.
- Wording: an agent is called an agent everywhere (the Sessions filter, *Work in a folder…*, the pickers), and always-on is said as such.
- Agent Ready and Agent Server are read through their own clients, `@datalayer/agent-ready` and `@datalayer/agent-server`, the ones the web uses.
- The sessions list keeps what just changed (a session imported, say) when an earlier read of Datalayer answers late: only the last read is drawn.
- Signing out takes the account's data with it for good: a read of Home, Agent Ready or Agent Server still under way when you sign out is dropped when it answers, so nothing of the account before is shown at the next sign-in; the tray and the notifications drop such a late answer too, and never show or announce the approvals or the score of the account that signed out.
- A session's notification or tray entry clicked from Home or another product brings Sessions forward with that conversation, not only the window.
- *Work in a folder…*, *New session on Datalayer…*, *Import a session…* and *Resume the last session* from the menu bar show Sessions first, as they do from the command palette.
- The command palette keeps the keyboard: <kbd>Tab</kbd> stays in its field, what is behind it cannot be focused or clicked while it is open, and <kbd>Esc</kbd> always closes it.
- Agent Ready: picking the website already picked keeps its report and its past audits; an audit that failed says why under the website's name, also when the website has no earlier audit.

## 0.1.5

- No green or grey frame on the segmented controls (Sessions' *All · Datalayer · Local*, Apps' sections): the selected segment is the white knob alone, and a click leaves no ring.
- A focused text field, text area or select shows one focus ring, not a second green outline inside it.
- `make dev` (and `make start`) runs the app in development.

## 0.1.4

- The tab is **Apps** (it was Studio): *View → Apps*, *Open in Apps* in the Sessions menu and a session's menu.
- An unreachable sign-in service at launch no longer signs you out: only a refused token (expired, 401, 403) is cleared, otherwise it is kept and checked again when the window asks.
- No green outline on a selected control: the segmented control's entry had a border after a click.
- The kernel indicator's details open below and to the right, not cut by the sidebar's edge.
- The chat's session menu has *Rules for this session…*.

## 0.1.3

- The profile menu opens on hover, as the appearance menu does; leaving it closes it.

## 0.1.2

- The appearance menu's overlay is no longer clipped by the header.
- 0.1.1's build failed on the place filter's labels; they are plain text again.

## 0.1.1 (not released: its build failed)

- The appearance menu opens above the page (it opened beneath it).
- The Sessions page's place filter reads *All · Datalayer · Local*, each on one line.
- Sign in with a handle and password by default; the Run URL and an API token under *More options*.
- The menu is disabled until you sign in (except Help); Sessions comes first.
- The avatar falls back to your initial when its picture does not load; the appearance menu replaces the header's swatches.

## 0.1.0

A desktop that supports chat sessions.

- **Sessions**: your sessions on Datalayer and on this machine in one list; one chat for both places with *Resume*, *Switch agent…*, *Clone from here*, *Export*, *Import…*, *Reveal in Finder* and *Open in Apps*.
- **A coding agent in your folder**: *File → Work in a folder…* starts Claude Code or Codex in a folder of yours on a local runtime (`loop`, installed on your machine at 1.5.70 or later: `uv tool install 'agent-runtimes[shield]'`), behind the Shield, with your folder's instructions file kept.
- **Waiting for you**: approvals answered in the chat; the OS notification, the dock badge and the tray for the sessions that are not in front.
- **Sign in** with GitHub or Google in a small sign-in window of the app; the typed token stays as the second way. No page of the app receives the token any more (the credentials bridge of 0.0.x is gone).
- **The Apps tab**: the app's own page — your applications, each with its Appspec (Build), its chat (Try), its sessions with their lineage (Activity) and its deployments paused and resumed (Deployments); the rest opens on datalayer.ai.
- **The menu**: File, Sessions, View and Help say what the app can do, with shortcuts.
- **The suite**: vitest 3.2; a Playwright e2e suite under `tests/e2e/` launched from the build with a stub `loop` and a stub sign-in, run in CI on Linux.
- `@datalayer/agent-runtimes` 1.5.73 (its `lib/` loads under Node, its files install whole on macOS and Windows) and the matching Datalayer packages.

0.1.0 is a development build: unsigned installers, no auto-update.

## 0.0.5

- *Your applications*: talk to a deployed application's agent, behind the `agentChatEnabled` setting, off by default.
- Datalayer packages from npm; React 19; CI without the core fork.
