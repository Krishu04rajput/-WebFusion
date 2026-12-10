#!/usr/bin/env python3
"""Native WEBCORE window for selecting and launching local QEMU machines."""
import json
import subprocess
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

from webcore import import_archive, qemu_arguments


class Launcher:
    def __init__(self, window):
        self.window = window
        self.guest = None
        self.directory = tk.StringVar()
        self.architecture = tk.StringVar(value="x86")
        self.memory = tk.StringVar(value="512")
        self.boot = tk.StringVar(value="Disk")
        self.status = tk.StringVar(value="Select a machine directory.")
        window.title("WEBCORE Desktop")
        window.protocol("WM_DELETE_WINDOW", self.close)
        controls = ttk.Frame(window, padding=16)
        controls.grid(sticky="nsew")
        ttk.Label(controls, text="Machine directory").grid(row=0, column=0, sticky="w")
        ttk.Entry(controls, textvariable=self.directory, width=42).grid(row=0, column=1, sticky="ew")
        ttk.Button(controls, text="Browse", command=self.browse).grid(row=0, column=2)
        ttk.Button(controls, text="Import .webcore", command=self.import_machine).grid(row=1, column=2)
        for row, label, value, choices in (
            (2, "Architecture", self.architecture, ("x86", "x64")),
            (3, "Guest RAM (MiB)", self.memory, ()),
            (4, "Boot device", self.boot, ("Disk", "CD-ROM")),
        ):
            ttk.Label(controls, text=label).grid(row=row, column=0, sticky="w")
            field = ttk.Combobox(controls, textvariable=value, values=choices, state="readonly") if choices else ttk.Entry(controls, textvariable=value)
            field.grid(row=row, column=1, sticky="ew")
        self.start_button = ttk.Button(controls, text="Start machine", command=self.start)
        self.start_button.grid(row=5, column=0)
        self.stop_button = ttk.Button(controls, text="Force stop", command=self.stop, state="disabled")
        self.stop_button.grid(row=5, column=1, sticky="w")
        ttk.Label(controls, textvariable=self.status, wraplength=440).grid(row=6, column=0, columnspan=3, pady=(12, 0), sticky="w")

    def use_directory(self, directory):
        self.directory.set(str(directory))
        config = directory / "profile.json"
        if config.is_file():
            profile = json.loads(config.read_text(encoding="utf-8"))
            self.memory.set(str(max(16, profile.get("ram", 512))))
            self.boot.set("CD-ROM" if profile.get("bootOrder") == "cdrom" else "Disk")

    def browse(self):
        selection = filedialog.askdirectory(title="Choose a WEBCORE machine directory")
        if selection:
            try:
                self.use_directory(Path(selection))
            except (OSError, ValueError, TypeError) as error:
                messagebox.showerror("WEBCORE", str(error))

    def import_machine(self):
        archive = filedialog.askopenfilename(filetypes=[("WEBCORE backups", "*.webcore")])
        if not archive:
            return
        destination = filedialog.asksaveasfilename(title="Choose a new directory for the imported machine")
        if not destination:
            return
        try:
            import_archive(Path(archive), Path(destination))
            self.use_directory(Path(destination))
            self.status.set("Machine imported.")
        except (OSError, ValueError) as error:
            messagebox.showerror("WEBCORE import", str(error))

    def start(self):
        if self.guest:
            return
        try:
            if not self.directory.get():
                raise ValueError("Choose a machine directory.")
            directory = Path(self.directory.get()).resolve()
            args = qemu_arguments(directory, self.architecture.get(), int(self.memory.get()), 1, "auto", self.boot.get() == "CD-ROM")
            self.guest = subprocess.Popen(args, cwd=directory)
        except (OSError, ValueError) as error:
            messagebox.showerror("WEBCORE launch", str(error))
            return
        self.start_button.state(["disabled"])
        self.stop_button.state(["!disabled"])
        self.status.set("QEMU started. Use the guest window to shut down normally.")
        self.window.after(300, self.poll_guest)

    def poll_guest(self):
        if not self.guest:
            return
        result = self.guest.poll()
        if result is None:
            self.window.after(300, self.poll_guest)
            return
        self.guest = None
        self.start_button.state(["!disabled"])
        self.stop_button.state(["disabled"])
        self.status.set(f"QEMU exited with status {result}.")

    def stop(self):
        if self.guest and messagebox.askyesno("Force stop", "Force stop this guest? Unsaved guest changes may be lost."):
            self.guest.terminate()

    def close(self):
        if self.guest and self.guest.poll() is None:
            messagebox.showinfo("WEBCORE", "Shut down the guest or use Force stop before closing the launcher.")
            return
        self.window.destroy()


if __name__ == "__main__":
    root = tk.Tk()
    Launcher(root)
    root.mainloop()
