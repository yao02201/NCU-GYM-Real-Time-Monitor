import unittest

from color_picker import ColorSelection, color_field


class ColorPickerTests(unittest.TestCase):
    def test_opening_and_applying_without_edits_preserves_exact_color(self):
        for color in ("#DCE7FA", "#123456", "#777777", "#FFFFFF", "#000000", "#FF0080"):
            with self.subTest(color=color):
                self.assertEqual(ColorSelection.from_hex(color).color, color)

    def test_saturation_changes_color_without_moving_hue_or_brightness(self):
        selected = ColorSelection.from_hex("#00FF00")
        selected.set_saturation(50)
        self.assertEqual(selected.color, "#80FF80")
        selected.set_saturation(0)
        self.assertEqual(selected.color, "#FFFFFF")
        selected.set_saturation(100)
        self.assertEqual(selected.color, "#00FF00")

    def test_field_edges_and_out_of_bounds_drags_are_valid(self):
        selected = ColorSelection.from_hex("#FF0000")
        selected.pick(-20, -10, 264, 144)
        self.assertEqual(selected.color, "#FF0000")
        selected.pick(400, 200, 264, 144)
        self.assertEqual(selected.color, "#000000")
        selected.pick(263, 0, 264, 144)
        self.assertEqual(selected.color, "#FF0000")

    def test_zero_saturation_field_includes_white_gray_and_black(self):
        field = color_field(12, 3, 0)
        self.assertEqual(field.getpixel((0, 0)), (255, 255, 255))
        self.assertEqual(field.getpixel((6, 1)), (128, 128, 128))
        self.assertEqual(field.getpixel((11, 2)), (0, 0, 0))


if __name__ == "__main__":
    unittest.main()
