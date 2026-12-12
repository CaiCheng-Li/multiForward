# MultiForward

[![Check](https://github.com/CaiCheng-Li/multiForward/actions/workflows/check.yml/badge.svg)](https://github.com/CaiCheng-Li/multiForward/actions/workflows/check.yml)

Discord only forwards one message at a time. MultiForward is a [Vencord](https://github.com/Vendicated/Vencord) plugin that lets you pick up to 25 and forward them together.

<img src="images/selecting.png" width="750" alt="Four messages ticked in a chat, with a bar at the bottom that says &quot;4 messages selected&quot; and has Cancel and Forward buttons">

## Using it

Hold Shift while your mouse is over a message, and its Forward button turns into Forward Multiple:

<img src="images/toolbar.png" width="750" alt="The toolbar on a message, with the mouse on the Forward Multiple button">

It's also in the menu you get by right-clicking a message or clicking its ⋯ button:

<img src="images/menu.png" width="750" alt="The message menu, with Forward Multiple right below Forward">

Then click anywhere on the other messages you want. Shift+click selects everything in between. Esc or Cancel stops without sending, and so does leaving the channel.

Forward opens Discord's own forward window, where you choose up to five places to send to and can add a message:

<img src="images/forward-window.png" width="450" alt="Discord's Forward To window, with a channel ticked and a preview of the four messages">

The screenshots show Discord with a made-up conversation.

### What to expect

- Messages arrive oldest first, whatever order you clicked them in. The message you add comes last.
- In each channel, the first five go out right away and the rest one per second, to stay within Discord's rate limit.
- Channels with slowmode are greyed out when you've selected more than one message, unless slowmode doesn't apply to you.
- If some messages don't go through, a window lists which ones. Retry sends only those.
- Messages that Discord doesn't let you forward, like polls, can't be selected.

Using a modified Discord app is against Discord's Terms of Service, and that includes Vencord and its plugins. Use it at your own risk.

## Installing on Windows

Open PowerShell from the Start menu, paste this and press Enter:

```powershell
irm https://raw.githubusercontent.com/CaiCheng-Li/multiForward/main/scripts/install.ps1 | iex
```

Vencord only loads a plugin like this one when it's built from source, so the [script](scripts/install.ps1) does that for you:

1. It checks for Git, Node.js 22 or newer, and pnpm. If one is missing, it asks before installing it.
2. It downloads Vencord to `Documents\Vencord`, with MultiForward inside it. If you already build Vencord yourself, run the command from your Vencord folder and it uses that one.
3. It builds Vencord and sets Discord up to load that build. If Discord is open, it waits until you quit it from the tray icon.

Afterwards, start Discord, go to User Settings > Vencord > Plugins, turn on MultiForward and restart Discord when Vencord asks you to.

If you already had Vencord from its normal installer, this replaces it with your own build and keeps your settings.

### Vesktop, PTB and Canary

For Vesktop, this command does the same but leaves Discord alone:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/CaiCheng-Li/multiForward/main/scripts/install.ps1))) -SkipDiscord
```

Then point Vesktop Settings > Vencord Location to the `dist` folder in your Vencord folder, and restart Vesktop.

For Discord PTB or Canary, end the command with `-Branch ptb` or `-Branch canary` instead of `-SkipDiscord`.

### macOS and Linux

The plugin has only been tested on Windows. Nothing in it is specific to Windows, so these steps should work elsewhere too:

```sh
git clone https://github.com/Vendicated/Vencord
cd Vencord
git clone https://github.com/CaiCheng-Li/multiForward src/userplugins/multiForward
pnpm install --frozen-lockfile
pnpm build
pnpm inject
```

## Updating

Run the same command again. It updates Vencord and MultiForward, and rebuilds. Then quit Discord from its tray icon and start it again. Ctrl+R isn't enough, because the plugin changes parts of Discord that only load at startup.

If Vencord disappears from Discord's settings after a Discord update, the same command puts it back.

## Uninstalling

To keep Vencord and remove only MultiForward, delete `src\userplugins\multiForward` from your Vencord folder, run `pnpm build` there and restart Discord.

To remove Vencord as well, run this in your Vencord folder before you delete it:

```powershell
node src\userplugins\multiForward\scripts\inject.mjs --uninject
```

## Troubleshooting

| Problem | Fix |
|---|---|
| The installer stops at `git pull` | Git prints the reason above the error. Usually you've edited files in the Vencord or MultiForward folder. Undo or commit those changes, then run it again |
| No Vencord section in Discord's settings | Run the install command again |
| MultiForward isn't in the plugin list | Quit Discord from its tray icon and start it again |
| It's turned on, but there's no Forward Multiple | Restart Discord. If that doesn't help, look at the badge at the top of this page. When it's red, a Discord update may have broken the plugin |
| `pnpm` "cannot be loaded because running scripts is disabled" | Type `pnpm.cmd` instead of `pnpm` |

## Maintaining

### Checks

GitHub runs [these checks](.github/workflows/check.yml) on every push to `main`, on every pull request, and every Monday, since an update to Discord or Vencord can break the plugin without anything changing here.

| Check | What it does | If it fails |
|---|---|---|
| Code | Lint, formatting, types, unit tests and a build, with the latest Vencord | The log names the file and line. If nothing changed here, Vencord did |
| Works with live Discord | Opens Discord's login page in Chrome and tries every patch and lookup the plugin uses, without logging in | The log lists the ones that Discord's update broke. Search the plugin for that text and adjust it |
| Windows installer | Installs, updates and uninstalls, with a stand-in for Discord | The failing step shows the installer's output |

None of them log in, so they can't test sending. After changing that part, forward a few messages to yourself.

GitHub pauses the Monday run after 60 days without activity in the repository. You can turn it back on in the Actions tab.

To run the first two on your computer, from the Vencord folder:

```powershell
node src\userplugins\multiForward\scripts\check.mjs
node src\userplugins\multiForward\scripts\checkDiscord.mjs
```

`check.mjs --fix` also fixes lint and formatting. `checkDiscord.mjs --canary` tries Discord's test version, which gets changes first, so you can see a problem coming.

### Making a change

Edit the files in `src\userplugins\multiForward`, run `pnpm build` in the Vencord folder and restart Discord to try it. The install command downloads whatever is on `main`, so a push there is a release.

| File | What's in it |
|---|---|
| `index.tsx` | The plugin itself: menu items and patches |
| `selection.ts`, `selectionStore.ts` | Which messages are selected, and the limit of 25 |
| `forwardJobs.ts` | The order and speed of sending, and what happens after an error |
| `discord.ts` | Sending, and checking where you're allowed to send |
| `components/` | The buttons, the checkboxes, the bar and the forward window |

`selection.ts` and `forwardJobs.ts` don't use anything from Discord, which is why they're the ones with unit tests.

## License

[GPL-3.0-or-later](LICENSE), the same as Vencord.
