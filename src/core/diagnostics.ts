export function diagnose(details: string) {
  const checks = [
    [/unsupported.*architecture/i, 'Unsupported guest architecture', 'Select confirmed 32-bit x86 BIOS media.'],
    [/unsupported.*firmware|UEFI/i, 'Unsupported boot firmware', 'Attach media with a default x86 El Torito BIOS entry.'],
    [/ISO|media is missing/i, 'Boot media validation', 'Import a complete copy and reattach it in machine configuration.'],
    [/missing boot device/i, 'Missing boot device', 'Attach bootable installation media or an installed disk.'],
    [/RAM|memory budget/i, 'Guest memory allocation', 'Check the selected profile and browser allocation limits.'],
    [/disk capacity/i, 'Virtual disk capacity', 'Check the guest disk requirements and grow the disk while stopped.'],
    [/VGA|display/i, 'Guest display initialization', 'Restart the guest and check WebAssembly and Canvas availability.'],
    [/storage|checkpoint|another tab|disk/i, 'Virtual disk or browser storage', 'Check browser quota, close competing tabs, and export a backup.'],
    [/network|card/i, 'Virtual network configuration', 'Check the selected card, guest driver and isolated link settings.'],
  ] as const
  const match = checks.find(([pattern]) => pattern.test(details))
  return {
    title: match?.[1] ?? 'Emulator runtime failure',
    details,
    action: match?.[2] ?? 'Review the last runtime events, then retry with confirmed BIOS media.',
  }
}
