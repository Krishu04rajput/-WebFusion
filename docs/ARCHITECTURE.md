# Architecture

Vite produces a static site. React renders the supplied V3 workspace. IndexedDB stores VM profiles and ISO blobs on the current origin. The VM controller owns one runtime per workspace, and the engine interface isolates v86 from React. A dedicated media worker validates ISO descriptors via bounded Blob reads.

The stock v86 browser starter binds its real VGA canvas, text display, keyboard and mouse to the DOM. Its upstream CPU worker hook is inactive. V0.1 uses the browser starter on the main thread and gives CPU worker integration its own compatibility milestone. ISO reads are lazy where supported by v86. Browser storage and running sessions belong to the device and origin. Networking is disabled.

Upstream references: https://github.com/copy/v86/blob/master/src/browser/starter.js and https://github.com/copy/v86/blob/master/v86.d.ts

## Virtual IDE disks

Machine profiles declare sector-aligned capacity. A storage adapter reads immutable 256 KiB pages from IndexedDB and overlays dirty pages. Legacy raw Blobs remain available as a read-only base. Blank sectors read as zeroes. The pinned v86 File adapter exposes the virtual size and loads the MBR, then WEBCORE attaches its own sector handlers before the CPU starts. This integration depends on pinned v86 IDE internals. The guest boot and persistence tests guard the boundary.

At a dirty-page threshold, or when paused or stopped, WEBCORE commits the page map in a single transaction. Each commit checks disk revision and profile ownership. Failed commits preserve the previous checkpoint and keep retryable changes in memory. Page reads and writes are serialized through the emulator attachment. Growth changes capacity without allocating empty sectors or moving partitions.

## V0.3 machine management

Boot order is an optional profile field. Profiles created before V0.3 use the existing automatic behavior. The runtime translates the preference into the v86 BIOS boot order and reports the configured priority independently of what the BIOS succeeds in booting.

Duplication copies the profile and the latest committed disk references in one IndexedDB transaction. The duplicate has its own disk key and checkpoint revision. The ISO reference continues to point to the same library item. Runtime activity is bounded and kept in memory.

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

ISO inspection checks the volume descriptor and El Torito catalog, then streams the full file through SHA-256 for deduplication and verified fixture detection. Only exact images receive a suggestion. Existing ISO records stay readable. The standalone Tiny Core ISO uses a temporary IDE disk to match the pinned v86 demo. Its guest writes stay in memory and do not alter the imported ISO. Android retains the regular asynchronous CD-ROM path.

## V0.8 storage and diagnostics

IndexedDB version 3 adds a digest index. The index allows hashes already duplicated in existing libraries. New imports reuse an existing content hash within the write transaction. Older ISO records retain their metadata and receive a structural check when booted. Machine archives wrap a versioned manifest, raw disk sectors and the original ISO. Restores validate component lengths and import all records in one transaction under a new machine ID.

The lifecycle controller enforces the session RAM budget before starting v86 and forwards explicit boot priorities to SeaBIOS. It records a bounded event log with categorized errors and corrective actions. A running CPU does not report guest-level boot success. The emulated Ethernet card (NE2000, VirtIO, or absent) is independent of the isolated peer. The v86 mixer is muted until user interaction, and mixer setup errors are reported without stopping guest execution.

The V1.0 development increment adds disk-only restore points and a Download section to the existing workspace. See the [storage migration notes](STORAGE_ARCHITECTURE.md) and [native launcher architecture](DESKTOP.md).
