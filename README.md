# Remote Code: Android

Remote Code is a developer tool for monitoring and interacting with explicitly shared workstation applications and terminal sessions from an Android phone.

## Planned scope

A React Native client for selecting explicitly shared sources, monitoring output, and sending supported input. It will show connection state and reflect whether an assistant accepts, queues, or requires interruption for a follow-up. No APK exists yet.

## Status

The Expo React Native Android client signs in with the website account, stores its session using Android secure storage, lists shared sources, streams terminal screens and application-window images, and sends follow-ups and navigation keys. Window images support zoom, pan, scaled taps, and long-press for right-click when input is enabled. Typechecking and the Android JavaScript/Hermes bundle export pass. Physical-device and emulator runtime verification are pending.

## Run during development

Requires Node.js 24 or newer and an Android phone with a matching Expo Go version, or an Android development build. Start the backend and pair a workstation through the website first.

```sh
npm ci
npm start
```

Open the project using the compatible Expo client. Enter the HTTPS backend origin and sign in with the website account. List application windows with `remote-code windows`, then share one with `remote-code share --window WINDOW_ID`. Linux X11 can add `--interactive` with xdotool and x11-utils installed. Select the source in the app. Tap a field before typing and choose whether to press Enter. Window input on Windows and macOS, plus Wayland portal support, remain pending. The tmux terminal adapter is also available.

`EXPO_PUBLIC_API_URL` supplies the initial server field. Local emulator development accepts `http://10.0.2.2:3001`. A physical phone needs an API origin it can reach. Production connections require HTTPS/WSS.

```sh
npm run typecheck
npm run export:android
```

The export produces the Android JavaScript bundle. To compile an installable Android application with an Android SDK, run `npx expo run:android`. A signed downloadable APK and store publication remain pending. Signing credentials and release distribution need to be configured before the website can offer an APK.

Terminal text input sends one line and presses Enter. Navigation controls handle terminal selection prompts. Interrupt sends Ctrl+C. The assistant decides when to act on follow-ups. Terminal screens show the current snapshot. The current application-window view uses JPEG snapshots at approximately one frame per second. Higher-frame-rate video and structured assistant cards remain planned.

## Related repositories

- [remote-code-web](https://github.com/Leanstix/remote-code-web)
- [remote-code-server](https://github.com/Leanstix/remote-code-server)
- [remote-code-agent](https://github.com/Leanstix/remote-code-agent)
- [remote-code-vscode](https://github.com/Leanstix/remote-code-vscode)

## License

License selection is pending. No open-source license has been granted yet.
