# Architecture

Vite produces a static site. React renders the supplied V3 workspace. IndexedDB stores VM profiles and ISO blobs on the current origin. The VM controller owns one runtime per workspace, and the engine interface isolates v86 from React. A dedicated media worker validates ISO descriptors via bounded Blob reads.

The stock v86 browser starter binds its real VGA canvas, text display, keyboard and mouse to the DOM. Its upstream CPU worker hook is inactive. V0.1 uses the browser starter on the main thread and gives CPU worker integration its own compatibility milestone. ISO reads are lazy where supported by v86. Browser storage and running sessions belong to the device and origin. Networking is disabled.

Upstream references: https://github.com/copy/v86/blob/master/src/browser/starter.js and https://github.com/copy/v86/blob/master/v86.d.ts

## V0.2 virtual disks

Each configured profile owns one bounded IDE disk. The v86 SyncBuffer uses the supplied ArrayBuffer directly. IDE write events mark the disk dirty. Pausing or stopping the CPU commits the dirty image as a Blob in one IndexedDB transaction with a revision check and profile ownership check. An interrupted commit leaves the previous image available. The browser must remain open until pause or stop completes. Closing a tab with pending writes can lose changes since the previous checkpoint.

## V0.3 machine management

Boot order is an optional profile field. Profiles created before V0.3 use the existing automatic behavior. The runtime translates the preference into the v86 BIOS boot order and reports the configured priority independently of what the BIOS succeeds in booting.

Duplication copies the profile and its latest committed disk Blob in one IndexedDB transaction. The duplicate has its own disk key and checkpoint revision. The ISO reference continues to point to the same library item. Runtime activity is bounded and kept in memory.

## V0.4 disk transfers and recovery

Raw disk imports add a new profile and its disk in one transaction. Storage estimates provide an early check for incoming media, while IndexedDB remains authoritative for writes. A failed checkpoint leaves the previous committed image in storage and the paused guest retains the current image in memory. The console can download that image for recovery.

## V0.5 runtime performance

The v86 adapter compiles WebAssembly as it streams when the browser and MIME type support it. Each tab caches a successful compiled module for later VM starts. Each VM still receives a fresh WebAssembly instance. The basic Wasm build remains available as a fallback.

A Web Lock protects the execution slot across tabs for the lifetime of a starting, running or paused guest. The slot is released on failed startup or successful stop. The Performance view samples the upstream instruction counter only while visible and converts its unsigned 32-bit difference to instructions per second.

## V0.6 isolated network

The v86 adapter listens to the pinned NE2000 transmit event and delivers a response on the instance receive bus. The in-memory peer validates and answers ARP and IPv4 echo requests for a fixed two-address subnet. The peer uses no relay, browser network API, or cross-tab channel. An explicit machine setting enables it.

## V0.7 guest devices

The selected network adapter configures the v86 PCI device. Both adapters use the same private Ethernet peer when the isolated link is enabled. Legacy profiles keep NE2000 and disconnected networking unless already configured.

v86 manages PC speaker and Sound Blaster 16 audio and its context lifecycle. The app inserts a muted master gain between the pinned v86 stereo mixer and the browser destination. The guest cannot change this gain. The console unmutes via a user gesture and uses a gain of 0.15.

## V0.8 live guest presets

ISO inspection checks BIOS bootability before streaming the SHA-256 for matching-size preset candidates. Only exact images receive a suggestion. Existing ISO records stay readable. The standalone Tiny Core ISO uses a temporary IDE disk to match the pinned v86 demo. Its guest writes stay in memory and do not alter the imported ISO. Android retains the regular asynchronous CD-ROM path.
