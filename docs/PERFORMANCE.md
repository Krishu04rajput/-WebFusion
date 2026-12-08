# Performance

V86 compiles WebAssembly on demand and runs the guest CPU on the main thread. The performance page samples its actual instruction counter. Device memory, storage quota and logical processor count are browser reports. ISO inspection and hashing use a worker. Disk operations use sparse pages to avoid allocating the full virtual capacity.

The independent X64 proof runs in a test worker with bounded mapped memory and an instruction count limit. It uses no SharedArrayBuffer or multithreading. It provides no system benchmark. A future runtime must measure translation throughput, peak Wasm memory, disk I/O, framebuffer transfer costs and scheduling across supported browsers before choosing resource limits.
