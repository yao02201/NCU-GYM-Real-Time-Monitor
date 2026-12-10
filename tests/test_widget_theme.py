import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import gym
from widget_theme import DEFAULT_CUSTOM_COLOR, contrast, custom_palette, normalize_color


class CustomThemeTests(unittest.TestCase):
    def setUp(self):
        old = gym.state.copy()
        self.addCleanup(lambda: gym.state.update(old))

    def test_readability_across_light_dark_and_saturated_backgrounds(self):
        for color in ('#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#777777', '#DCE7FA'):
            with self.subTest(color=color):
                palette = custom_palette(color)
                self.assertEqual(palette['card'], color)
                self.assertEqual(palette['ornament'], 'none')
                self.assertGreaterEqual(contrast(palette['text'], color), 4.5)
                self.assertGreaterEqual(contrast(palette['muted'], color), 4.5)
                self.assertGreaterEqual(contrast(palette['series'], color), 3)
                for accent, foreground, soft, _ in palette['states'].values():
                    self.assertGreaterEqual(contrast(foreground, soft), 4.5)

    def test_invalid_colors_rejected(self):
        for color in (None, '', 'blue', '#FFF', '#12345G'):
            with self.assertRaises(ValueError):
                normalize_color(color)

    def test_custom_color_and_selection_survive_restart(self):
        with tempfile.TemporaryDirectory() as temporary, patch.object(gym, 'theme_preference_path', return_value=Path(temporary) / 'prefs.json'):
            gym.state['custom_color'] = '#112233'
            gym.state['show_gif'] = False
            gym.save_theme_preference('custom')
            gym.state['custom_color'] = DEFAULT_CUSTOM_COLOR
            gym.state['show_gif'] = True
            self.assertEqual(gym.load_theme_preference(), 'custom')
            self.assertEqual(gym.state['custom_color'], '#112233')
            self.assertFalse(gym.state['show_gif'])

    def test_cancel_has_no_side_effect(self):
        before = gym.state.copy()
        with patch.object(gym, 'root', Mock(), create=True), patch.object(gym, 'ask_color', return_value=None), patch.object(gym, 'save_theme_preference') as save:
            gym.choose_custom_color()
            self.assertEqual(gym.state, before)
            save.assert_not_called()

    def test_selection_applies_and_saves_color(self):
        with patch.object(gym, 'root', Mock(), create=True), patch.object(gym, 'ask_color', return_value='#abcdef'), patch.object(gym, 'save_theme_preference') as save, patch.object(gym, 'apply_theme') as apply, patch.object(gym, 'update_trend_display'), patch.object(gym, 'draw_chart'):
            gym.choose_custom_color()
            self.assertEqual(gym.state['theme_key'], 'custom')
            self.assertEqual(gym.get_theme(25)['card'], '#ABCDEF')
            save.assert_called_once_with('custom')
            apply.assert_called_once()

    def test_closed_picker_only_shows_the_active_color_and_arrow(self):
        canvas = Mock()
        with patch.object(gym, 'theme_picker_canvas', canvas, create=True):
            gym.draw_theme_picker()
            self.assertEqual(canvas.create_oval.call_count, 1)
            self.assertEqual(canvas.create_line.call_count, 1)

    def test_dropdown_custom_option_opens_the_simplified_picker(self):
        menu, canvas = Mock(), Mock()
        canvas.winfo_rootx.return_value = 100
        canvas.winfo_rooty.return_value = 100
        canvas.winfo_height.return_value = 22
        with patch.object(gym, 'root', Mock(), create=True), patch.object(gym, 'theme_picker_canvas', canvas, create=True), patch.object(gym, 'theme_menu', None, create=True), patch.object(gym.tk, 'Menu', return_value=menu), patch.object(gym.tk, 'StringVar'), patch.object(gym.ImageTk, 'PhotoImage'), patch.object(gym, 'choose_custom_color') as choose:
            gym.show_theme_menu()
            self.assertEqual(menu.add_radiobutton.call_count, 5)
            self.assertEqual(menu.add_separator.call_count, 1)
            self.assertEqual([c.kwargs['value'] for c in menu.add_radiobutton.call_args_list], [*gym.THEME_PALETTES, 'custom'])
            menu.add_radiobutton.call_args_list[-1].kwargs['command']()
            choose.assert_called_once()
            menu.grab_release.assert_called_once()


if __name__ == '__main__':
    unittest.main()
