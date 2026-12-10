# Storage architecture and migration

IndexedDB remains at schema version 3. Optional engine and firmware fields travel with profile edits, copies and machine archives. Profiles with no engine field retain the V0.8 BIOS policy. New profiles default to AUTO. ISO metadata is compatible with earlier records, with newer detection evidence retained when matching content is reimported. V0.8 disks stay attached to their original profiles and retain their sparse page maps. Keep the same origin and export backups before changing builds.

V86 uses raw IDE sectors through the existing sparse disk contract. A future runtime must explicitly support that sector interface or use a separate disk adapter. Engine preference changes do not convert disks.

## V1.0 snapshots

Schema v4 adds two stores for snapshot metadata and disk checkpoints. Migration retains profiles, media and disks. Snapshot creation commits metadata and disk together. Restore adds a separate disk-first machine and starts with installation media detached. Snapshot disks survive deletion of their source and can be deleted separately. Storage quota applies to snapshots. IndexedDB may share immutable Blob storage internally, but physical deduplication is implementation-dependent.

Existing v1 machine archives remain readable. Export a backup before rolling back to a build that opens database version 3. Such a build cannot open a version 4 database in place.
