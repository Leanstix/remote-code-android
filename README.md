# Remote Code: Android

Remote Code is a developer tool for monitoring and interacting with explicitly shared workstation applications and terminal sessions from an Android phone.

## Planned scope

A React Native client for selecting explicitly shared sources, monitoring output, and sending supported input. It will show connection state and reflect whether an assistant accepts, queues, or requires interruption for a follow-up. No APK exists yet.

## Status

The Expo React Native Android client signs in with the website account, stores its session using Android secure storage, lists shared sources, streams terminal screens and application-window images, and sends follow-ups and navigation keys. Window images support zoom, preview panning, scaled taps, long-press for right-click, application scrolling, and an explicit drag mode when input is enabled. The composer accepts multiline text and a shortcut panel provides quick actions and configurable key combinations. Typechecking and the Android JavaScript/Hermes bundle export pass. Physical-device and emulator runtime verification are pending.

## Run during development

Requires Node.js 24 or newer and an Android phone with a matching Expo Go version, or an Android development build. Start the backend and pair a workstation through the website first.

```sh
nvm use
npm ci
npm start
```

The `.nvmrc` selects Node 24. The package's `allowScripts` entry approves only the reviewed esbuild version. If esbuild is upgraded, review its install script and run `npm install-scripts approve esbuild` again. Expo's fingerprint dependency currently requires a scoped override to minimatch 11.0.12 for [glob pattern amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249), [literal escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4), and [matcher cache](https://github.com/advisories/GHSA-3924-r96c-gp9w) fixes. Remove the override when Expo's fingerprint package adopts a patched version. Avoid `npm audit fix --force`, which can replace the supported Expo SDK with an incompatible major version.

Open the project using the compatible Expo client. Enter the HTTPS backend origin and sign in with the website account. List application windows with `remote-code windows`, then share one with `remote-code share --window WINDOW_ID`. Add `--interactive` to allow input. Linux X11 requires xdotool, xclip, and x11-utils. Windows uses native input APIs and macOS requires Accessibility and Screen Recording permission. Select the source in the app. The shared window fills the screen. Tap to click, hold for a right click, swipe to scroll the application, and pinch to zoom; while zoomed in, swipe to look around. Choose **Drag** to select or move things in the application. Tap a text field in the window before typing, and choose whether Enter follows. **Keys** shows or hides the key row. The lock button keeps the computer from locking itself while the window is shared; it is off until you press it, because anyone at the computer can use it in the meantime. The phone's Back button returns to the list. On Wayland, use `portal:window` and approve the selected window through the workstation system picker. Portal backend support varies. See the agent platform matrix. The tmux terminal adapter is also available.

`EXPO_PUBLIC_API_URL` supplies the initial server field. Local emulator development accepts `http://10.0.2.2:3001`. A physical phone needs an API origin it can reach. Production connections require HTTPS/WSS.

```sh
npm run typecheck
npm run export:android
```

The export produces the Android JavaScript bundle. To compile an installable Android application with an Android SDK, run `npx expo run:android`. A signed downloadable APK and store publication remain pending. Signing credentials and release distribution need to be configured before the website can offer an APK.

After login or saved-session restoration, the app automatically lists the AI sessions, terminals and windows already shared by computers linked to that account. The phone needs no separate pairing or sharing command. New shares appear as they are published. Connection failures show a connecting state rather than claiming that nothing is shared.

The client detects dead connections within 30 seconds (for example after switching between Wi-Fi and mobile data), reconnects, and reopens the selected session. Returning from the background immediately replaces a stale connection and refreshes the account's shared list. A malformed stream is retried once; repeated protocol failures require an app update rather than an endless retry loop. Rejected credentials still require sign-in. A message that fails or whose delivery is unknown returns to the composer and is never resent automatically. Each session shared from a workstation appears separately. AI conversation text wraps to the phone width.

Terminal text input preserves multiple lines through tmux paste and presses Enter after sending. Navigation controls handle terminal selection prompts. Interrupt sends Ctrl+C. The assistant decides when to act on follow-ups. Terminal screens show the current snapshot. The current application-window view uses JPEG snapshots at approximately one frame per second. Higher-frame-rate video and structured assistant cards remain planned.

## Operational tests

Run `npm run typecheck && npm test && npm run export:android`. Tests cover the actual relay hook, protocol decoding, API requests, secure-store recovery, and offline session restoration. These tests and bundle export do not replace physical-device or emulator acceptance checks.

See the [shared test catalogue and pending device/desktop acceptance cases](https://github.com/Leanstix/remote-code-server/blob/main/docs/operational-integrity.md). CI runs on pull requests. Preserve individual micro commits.

## Related repositories

- [remote-code-web](https://github.com/Leanstix/remote-code-web)
- [remote-code-server](https://github.com/Leanstix/remote-code-server)
- [remote-code-agent](https://github.com/Leanstix/remote-code-agent)
- [remote-code-vscode](https://github.com/Leanstix/remote-code-vscode)

## License

License selection is pending. No open-source license has been granted yet.

## Combined AI workspace

Open a shared **AI workspace** to start **New Claude Code** or **New Codex** directly on the phone, or choose an existing conversation. Each opens its own transcript and composer. Use **AI workspace** in the header to return, switch providers, or close an unused share. The project is shared once from the computer; individual conversations do not need to be selected in VS Code.
