# Testing

Run type checking, lint, Vitest, Playwright, and a production build. The integration test imports a known FreeDOS image and checks guest VGA text and a command typed into the guest. Mobile layout is tested separately.

Manual verification on a physical device should include entering a DOS command, fullscreen, pause and reset, and pointer capture on a mouse-capable guest. FreeDOS command prompt interaction verifies keyboard input. It does not exercise a graphical mouse driver.

## V0.1 verification

- TypeScript strict check, ESLint, six Vitest cases, and the production build passed.
- Chromium passed the mobile layout, invalid media, profile reopen, real FreeDOS 1.4 boot, VGA command output, pause, resume, reset, and stop checks.
- Firefox could launch after relocating its XDG directories, but its browser context crashed before navigation in the cloud environment.
- Playwright WebKit was blocked by missing host libraries. Safari and physical mobile devices remain unverified. GitHub CI is configured to install the browser dependencies and run all three Playwright projects.
- The guest keyboard was verified from command output. Guest mouse behavior requires a mouse-capable guest test.
