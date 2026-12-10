import unittest
from unittest.mock import Mock

from color_picker import ColorPicker, ColorSelection, color_field, parse_color_input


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

    def test_reference_field_remains_a_full_color_palette(self):
        field = color_field(12, 3)
        self.assertEqual(field.getpixel((0, 0)), (255, 0, 0))
        self.assertEqual(field.getpixel((0, 1)), (128, 0, 0))
        self.assertEqual(field.getpixel((11, 2)), (0, 0, 0))

    def test_hex_entry_accepts_optional_hash_and_rejects_invalid_values(self):
        self.assertEqual(parse_color_input('  abcdef '), '#ABCDEF')
        self.assertEqual(parse_color_input('#123456'), '#123456')
        for value in ('', '#123', 'red', '#12345G', '#12345678'):
            with self.assertRaises(ValueError):
                parse_color_input(value)

    def test_typed_hex_is_not_rounded_by_slider_synchronization(self):
        picker = ColorPicker.__new__(ColorPicker)
        picker.hex_value = Mock()
        picker.hex_value.get.return_value = '#DCE7FA'
        picker.scale = Mock()
        picker.refresh = Mock()
        picker.edit_hex()
        picker.saturate(str(picker.scale_value))
        self.assertEqual(picker.selection.color, '#DCE7FA')
        picker.refresh.assert_called_once_with(update_entry=False)


if __name__ == "__main__":
    unittest.main()
