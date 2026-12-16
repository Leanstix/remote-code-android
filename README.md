# Remote Code: Android

Leave the desk while your coding assistant works. When Claude Code or Codex needs you, answer from your phone.

## What it does

- **Home** shows what your assistants are waiting for, with buttons to answer, and everything that is shared now.
- **AI workspaces** let you start or continue Claude Code and Codex conversations, approve or decline, answer questions, and stop a response. Buttons under the message box change what the assistant may do without asking, its model, and how deeply it thinks.
- **Dictation**: in an AI conversation, press the microphone and speak. Your own computer turns it into text, which waits in the message box until you send it. No speech service is used. The first time, the app offers the one-time download of about 160 MB that the computer needs for it.
- **Terminals** can be watched, messaged, or typed into live, one key at a time.
- **App windows** can be tapped, scrolled, dragged and zoomed.
- **Computers** connects a computer with a code, names it, and shows whether it is online or when it last was.

The app follows the light or dark theme of the phone. It needs Android 7 or newer.

## Status

Types, tests and the JavaScript bundle pass, and every screen was checked in a browser rendering in both themes, upright and sideways. It has not been verified on a phone or an emulator yet, and no APK is published.

## Run during development

Requires Node.js 24 or newer and an Android phone with a matching Expo Go version, or an Android development build. Start the [server](https://github.com/Leanstix/remote-code-server) first.

```sh
nvm use
npm ci
npm start
```

Enter the HTTPS address of your server, then sign in or create an account. Local emulator development also accepts `http://10.0.2.2:3001`. To build the app for one server, set `EXPO_PUBLIC_API_URL`: it is then filled in, and **Use my own server** changes it.

## Build an APK

With the Android SDK installed and `ANDROID_HOME` set:

```sh
npx expo run:android --variant release
```

This signs with a development key, which is enough for your own phone. To publish, configure your own signing key first, then set the download address in the website's [links.ts](https://github.com/Leanstix/remote-code-web/blob/main/src/links.ts).

## Use a shared window

| Action | Gesture |
| --- | --- |
| Click | Tap |
| Right-click | Hold |
| Scroll the app | Swipe |
| Zoom | Pinch, or the zoom buttons |
| Move the picture while zoomed | Swipe, or choose **Look around** |
| Select or move things in the app | Choose **Drag** |

Tap a text field in the window before typing, and choose whether Enter follows. **Keys** shows or hides the key row, and **More keys** builds any combination. Hold the phone sideways to give the height to the window. The lock button keeps the computer from locking itself while the window is shared; it is off until you press it, because anyone at the computer can use it in the meantime.

## Good to know

- The session is kept in Android's secure storage. The phone needs no pairing of its own: anything shared from a computer on the account appears by itself.
- On a weak connection you see the newest part of a conversation first and the rest as it arrives, and after that only what is new is sent. When the connection drops, what you were reading and writing stays, and the app picks up where it left off.
- "Reconnecting" under a conversation's name means that your computer lost its own connection. It has a minute to come back before the conversation leaves the list. Nothing can be sent to it meanwhile, so nothing arrives late.
- A connection that stays silent is replaced within a minute. Coming back to the app reconnects at once.
- A message that fails, or may not have arrived, returns to the message box. It is never sent again by itself.
- Dictation goes on while the connection is gone, and what you said is sent once it is back, within five minutes. A recording ends when you leave the app, since Android lets only the app in front listen, and its text is there when you return. The screen stays on while you speak, for up to five minutes.
- Pictures of app windows cannot be sent as changes, so on a weak connection they only follow more slowly.
- App windows update about once a second.

## Dependencies

`.nvmrc` selects Node 24. `allowScripts` approves only the reviewed esbuild version; if esbuild is upgraded, review its install script and run `npm install-scripts approve esbuild` again.

Expo's fingerprint package needs a scoped override to minimatch 11.0.12 for [glob pattern amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249), [literal escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4), and [matcher cache](https://github.com/advisories/GHSA-3924-r96c-gp9w) fixes. Remove it when Expo adopts a patched version.

`npm audit` also reports css-what, through react-native-svg. It is used only by that package's CSS feature, which this app does not import, so it is not in the app bundle. Avoid `npm audit fix --force`: it installs an incompatible version.

## Tests

```sh
npm run typecheck && npm test && npm run export:android
```

They cover the real screens with Android's own parts replaced, the relay connection, message decoding, requests, and session recovery. See the [shared test catalogue and pending device checks](https://github.com/Leanstix/remote-code-server/blob/main/docs/operational-integrity.md). CI runs on pull requests. Preserve individual micro commits.

## Related repositories

- [remote-code-web](https://github.com/Leanstix/remote-code-web)
- [remote-code-server](https://github.com/Leanstix/remote-code-server)
- [remote-code-agent](https://github.com/Leanstix/remote-code-agent)
- [remote-code-vscode](https://github.com/Leanstix/remote-code-vscode)

## License

MIT. See [LICENSE](LICENSE).
