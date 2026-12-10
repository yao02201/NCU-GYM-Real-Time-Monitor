"""Compact color chooser: hue/value field, saturation, and a preview."""

import colorsys
import tkinter as tk
from dataclasses import dataclass
from tkinter import simpledialog

from PIL import Image, ImageTk

from widget_theme import normalize_color, readable


def _clamp(value):
    return max(0.0, min(1.0, value))


def parse_color_input(value):
    value = value.strip()
    return normalize_color(value if value.startswith("#") else "#" + value)


@dataclass
class ColorSelection:
    hue: float
    saturation: float
    value: float

    @classmethod
    def from_hex(cls, color):
        color = normalize_color(color)
        rgb = [int(color[index:index + 2], 16) / 255 for index in (1, 3, 5)]
        return cls(*colorsys.rgb_to_hsv(*rgb))

    @property
    def color(self):
        rgb = colorsys.hsv_to_rgb(self.hue, self.saturation, self.value)
        return "#" + "".join(f"{round(channel * 255):02X}" for channel in rgb)

    def pick(self, x, y, width, height):
        self.hue = _clamp(x / max(1, width - 1))
        self.value = 1 - _clamp(y / max(1, height - 1))

    def set_saturation(self, percent):
        self.saturation = _clamp(float(percent) / 100)


def color_field(width, height):
    """Keep the hue/value reference field fixed at full saturation."""

    hue = Image.new("L", (width, height))
    hue.putdata([round(255 * x / max(1, width - 1)) for x in range(width)] * height)
    sat = Image.new("L", (width, height), 255)
    value = Image.new("L", (width, height))
    value.putdata([
        round(255 * (1 - y / max(1, height - 1)))
        for y in range(height) for _ in range(width)
    ])
    return Image.merge("HSV", (hue, sat, value)).convert("RGB")


class ColorPicker(simpledialog.Dialog):
    WIDTH = 264
    HEIGHT = 144

    def __init__(self, parent, color, theme):
        self.selection = ColorSelection.from_hex(color)
        self.theme = theme
        super().__init__(parent, title="Custom color")

    def body(self, master):
        theme = self.theme
        self.configure(bg=theme["card"])
        master.configure(bg=theme["card"], padx=14, pady=10)
        self.resizable(False, False)
        self.canvas = tk.Canvas(
            master, width=self.WIDTH, height=self.HEIGHT, cursor="crosshair",
            highlightthickness=1, highlightbackground=theme["line"],
            highlightcolor=theme["series"], takefocus=True, bd=0,
        )
        self.canvas.pack()
        self.canvas.bind("<Button-1>", self.pick)
        self.canvas.bind("<B1-Motion>", self.pick)
        for key, dx, dy in (("Left", -1, 0), ("Right", 1, 0), ("Up", 0, -1), ("Down", 0, 1)):
            self.canvas.bind(f"<{key}>", lambda _event, x=dx, y=dy: self.move(x, y))

        caption = tk.Frame(master, bg=theme["card"])
        caption.pack(fill="x", pady=(12, 0))
        tk.Label(caption, text="Saturation", bg=theme["card"], fg=theme["text"], font=("Segoe UI", 10)).pack(side="left")
        self.percent = tk.Label(caption, bg=theme["card"], fg=theme["muted"], font=("Segoe UI", 10))
        self.percent.pack(side="right")
        self.scale = tk.Scale(
            master, from_=0, to=100, orient="horizontal", showvalue=False,
            resolution=1, bg=theme["card"], fg=theme["text"],
            troughcolor=theme["line"], activebackground=theme["series"],
            highlightthickness=0, bd=0, sliderlength=20, width=12,
        )
        self.scale.set(self.selection.saturation * 100)
        self.scale_value = self.scale.get()
        self.scale.pack(fill="x", pady=(2, 10))
        self.preview = tk.Frame(master, padx=10, pady=9)
        self.preview.pack(fill="x")
        self.hex_value = tk.StringVar(master=self, value=self.selection.color)
        self.hex_entry = tk.Entry(
            self.preview, textvariable=self.hex_value, justify="center",
            font=("Consolas", 12), bd=0, highlightthickness=0,
        )
        self.hex_entry.pack(fill="x")
        self.hex_entry.bind("<KeyRelease>", self.edit_hex)
        self.hint = tk.Label(master, text="RGB HEX · #RRGGBB", font=("Segoe UI", 9), bg=theme["card"], fg=theme["muted"])
        self.hint.pack(anchor="w", pady=(5, 0))
        self.scale.configure(command=self.saturate)
        self.refresh(redraw_field=True)
        return self.canvas

    def buttonbox(self):
        theme = self.theme
        box = tk.Frame(self, bg=theme["card"], padx=18, pady=12)
        box.pack(fill="x")
        common = dict(font=("Segoe UI", 10), relief="flat", bd=0, padx=14, pady=6, cursor="hand2")
        tk.Button(
            box, text="Apply", command=self.ok, default="active",
            bg=theme["series"], fg=readable(theme["series"], "#FFFFFF"),
            activebackground=theme["series"], activeforeground=readable(theme["series"], "#FFFFFF"), **common,
        ).pack(side="right")
        tk.Button(
            box, text="Cancel", command=self.cancel, bg=theme["card"],
            fg=theme["text"], activebackground=theme["hover"], **common,
        ).pack(side="right", padx=(0, 8))
        self.bind("<Return>", self.ok)
        self.bind("<Escape>", self.cancel)

    def pick(self, event):
        self.canvas.focus_set()
        self.selection.pick(event.x, event.y, self.WIDTH, self.HEIGHT)
        self.refresh()
        return "break"

    def move(self, dx, dy):
        self.selection.pick(
            self.selection.hue * (self.WIDTH - 1) + dx * 3,
            (1 - self.selection.value) * (self.HEIGHT - 1) + dy * 3,
            self.WIDTH, self.HEIGHT,
        )
        self.refresh()
        return "break"

    def saturate(self, percent):
        if float(percent) == self.scale_value:
            return
        self.scale_value = float(percent)
        self.selection.set_saturation(percent)
        self.refresh()

    def edit_hex(self, event=None):
        try:
            color = parse_color_input(self.hex_value.get())
        except ValueError:
            return
        self.selection = ColorSelection.from_hex(color)
        # Updating the slider must not quantize the exact typed RGB value.
        self.scale_value = round(self.selection.saturation * 100)
        self.scale.set(self.scale_value)
        self.refresh(update_entry=False)

    def refresh(self, redraw_field=False, update_entry=True):
        if redraw_field:
            self.photo = ImageTk.PhotoImage(color_field(self.WIDTH, self.HEIGHT), master=self.canvas)
            self.canvas.delete("field")
            self.canvas.create_image(0, 0, image=self.photo, anchor="nw", tags="field")
        self.canvas.delete("cursor")
        x = self.selection.hue * (self.WIDTH - 1)
        y = (1 - self.selection.value) * (self.HEIGHT - 1)
        for radius, color in ((6, "#202020"), (5, "#FFFFFF")):
            self.canvas.create_oval(x - radius, y - radius, x + radius, y + radius, outline=color, width=1, tags="cursor")
        color = self.selection.color
        ink = readable(color, "#302638")
        self.preview.configure(bg=color)
        self.hex_entry.configure(bg=color, fg=ink, insertbackground=ink)
        if update_entry:
            self.hex_value.set(color)
        self.hint.configure(text="RGB HEX · #RRGGBB", fg=self.theme["muted"])
        self.percent.configure(text=f"{round(self.selection.saturation * 100)}%")

    def validate(self):
        try:
            self.selection = ColorSelection.from_hex(parse_color_input(self.hex_value.get()))
        except ValueError:
            self.hint.configure(text="Enter 6 hex digits, e.g. #DCE7FA", fg=self.theme["text"])
            self.initial_focus = self.hex_entry
            self.hex_entry.selection_range(0, "end")
            return False
        return True

    def apply(self):
        self.result = self.selection.color


def ask_color(parent, color, theme):
    """Return a hex color after Apply; closing/canceling returns None."""

    return ColorPicker(parent, color, theme).result
