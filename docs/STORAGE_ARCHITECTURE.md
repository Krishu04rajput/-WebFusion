# Storage architecture and migration

IndexedDB remains at schema version 3. Optional engine and firmware fields travel with profile edits, copies and machine archives. Profiles with no engine field retain the V0.8 BIOS policy. New profiles default to AUTO. ISO metadata is compatible with earlier records, with newer detection evidence retained when matching content is reimported. V0.8 disks stay attached to their original profiles and retain their sparse page maps. Keep the same origin and export backups before changing builds.

V86 uses raw IDE sectors through the existing sparse disk contract. A future runtime must explicitly support that sector interface or use a separate disk adapter. Engine preference changes do not convert disks.
