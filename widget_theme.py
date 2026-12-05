"""Accessible, undecorated widget palettes derived from a user-selected color."""

import colorsys
import re

DEFAULT_CUSTOM_COLOR = "#DCE7FA"


def normalize_color(value):
    if not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        raise ValueError("Expected a six-digit hex color")
    return value.upper()


def _rgb(color):
    return tuple(int(color[index:index + 2], 16) / 255 for index in (1, 3, 5))


def _hex(channels):
    return "#" + "".join(f"{max(0, min(255, round(value * 255))):02X}" for value in channels)


def blend(first, second, weight):
    return _hex(a * (1 - weight) + b * weight for a, b in zip(_rgb(first), _rgb(second)))


def luminance(color):
    channels = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in _rgb(color)]
    return sum(value * weight for value, weight in zip(channels, (0.2126, 0.7152, 0.0722)))


def contrast(first, second):
    a, b = sorted((luminance(first), luminance(second)))
    return (b + 0.05) / (a + 0.05)


def readable(background, preferred, minimum=4.5):
    anchor = max(("#000000", "#FFFFFF"), key=lambda color: contrast(color, background))
    for step in range(26):
        color = blend(preferred, anchor, step / 25)
        if contrast(color, background) >= minimum:
            return color
    return anchor


def custom_palette(color):
    card = normalize_color(color)
    text = readable(card, "#302638")
    hue, _, saturation = colorsys.rgb_to_hls(*_rgb(card))
    if saturation < 0.12:
        hue = 0.74
    preferred = _hex(colorsys.hls_to_rgb(hue, 0.5, max(0.35, min(0.7, saturation))))
    series = readable(card, preferred, 3)
    states = {}
    for key, desired, label in (
        ("loading", "#756A83", "Loading"),
        ("comfortable", "#3C8265", "Gym time!"),
        ("moderate", "#A96D24", "fuwaa"),
        ("busy", "#B84268", "Stay in lab"),
    ):
        accent = readable(card, desired)
        soft = blend(card, accent, 0.13)
        states[key] = (accent, readable(soft, accent), soft, label)
    return {
        "name": "Custom color", "card": card, "window": blend(card, text, 0.12),
        "text": text, "muted": readable(card, blend(card, text, 0.65)),
        "line": blend(card, text, 0.22), "series": series,
        "series_soft": blend(card, series, 0.15),
        "threshold": readable(card, "#5C886D", 3), "hover": blend(card, text, 0.08),
        "ornament": "none", "flower": None, "flower_layout": "none", "swatch": card,
        "states": states,
    }
