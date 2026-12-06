# Architecture

Vite produces a static site. React renders the supplied V3 workspace. IndexedDB stores VM profiles and ISO blobs on the current origin. The VM controller owns one runtime per workspace, and the engine interface isolates v86 from React. A dedicated media worker validates ISO descriptors via bounded Blob reads.

The stock v86 browser starter binds its real VGA canvas, text display, keyboard and mouse to the DOM. Its upstream CPU worker hook is inactive. V0.1 uses the browser starter on the main thread and gives CPU worker integration its own compatibility milestone. ISO reads are lazy where supported by v86. Browser storage and running sessions belong to the device and origin. Networking is disabled.

The V0.2 disk backend will require random-access writes, explicit flushing and recovery verification before guest installation is offered.

Upstream references: https://github.com/copy/v86/blob/master/src/browser/starter.js and https://github.com/copy/v86/blob/master/v86.d.ts
