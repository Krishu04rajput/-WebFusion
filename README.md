# WEBCORE V0.1

Local-first x86 virtualization in a V3-style workspace. v86 runs in the browser with real VGA output, keyboard, and mouse adapters. Vercel serves only static application files.

## Run locally

Requires Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

1. Download and extract the [FreeDOS LiveCD](https://www.freedos.org/download/).
2. In WEBCORE, choose **New machine**, enter a name, and select **Browse ISO**. Choose the extracted `FD14LIVE.iso`.
3. Create the profile and choose **Start**. Focus the guest display to type. Choose the FreeDOS live environment in the boot menu.
4. Choose **Stop** to release guest resources. Profiles and imported media are available after reopening the same origin.

## Verify

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium firefox webkit
bash scripts/freedos-fixture.sh
npm run test:e2e
```

## Deploy with GitHub and Vercel

GitHub Actions checks types, lint, unit tests, the static build, and Playwright. Connect the repository to a Vercel project using the Vite preset. Vercel reads `vercel.json` and serves `dist`. The Git integration can create preview deployments for pull requests. The application requires no deployment secrets or server runtime.

## Scope

FreeDOS is the first target. The BIOS catalog check cannot identify guest architecture or confirm that a particular OS can boot. The release runs one active guest per workspace and persists profiles and ISO images in IndexedDB. Guest hard disks, installation persistence and snapshots are later milestones. Physical keyboard and pointer capabilities depend on the device.

See [architecture](docs/ARCHITECTURE.md), [compatibility](docs/COMPATIBILITY.md), [testing](docs/TESTING.md), and [roadmap](docs/ROADMAP.md).
