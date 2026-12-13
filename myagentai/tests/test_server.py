"""Unit tests for MyAgentAI MCP server helpers and tool registration."""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402


class TestMyAgentAIServer(unittest.TestCase):
    """Tests that validate coordinate logic, grid rendering, and MCP tool registration."""

    def test_validate_coordinates_inside_and_outside_bounds(self) -> None:
        with patch.object(server, "_screen_size", return_value=(1920, 1080)):
            self.assertEqual(server._validate_coordinates(0, 0), (0, 0))
            self.assertEqual(server._validate_coordinates(1919, 1079), (1919, 1079))
            with self.assertRaises(ValueError):
                server._validate_coordinates(-1, 100)
            with self.assertRaises(ValueError):
                server._validate_coordinates(1920, 500)
            with self.assertRaises(ValueError):
                server._validate_coordinates(500, 1080)

    def test_draw_coordinate_grid_preserves_dimensions(self) -> None:
        sample = Image.new("RGB", (800, 600), color=(30, 30, 30))
        annotated = server._draw_coordinate_grid(
            img=sample,
            offset_x=0,
            offset_y=0,
            cursor_x=400,
            cursor_y=300,
            scale=1.0,
            step=100,
        )
        self.assertEqual(annotated.size, (800, 600))
        self.assertEqual(annotated.mode, "RGB")

    def test_resolve_save_path_prevents_traversal(self) -> None:
        resolved = server._resolve_save_path("../../evil_name")
        self.assertEqual(resolved.parent, server.SCREENSHOTS_DIR)
        self.assertEqual(resolved.name, "evil_name.png")

    def test_blocked_hotkey_rejected(self) -> None:
        with self.assertRaises(ValueError):
            server.press_hotkey(["ctrl", "alt", "delete"])

    def test_mouse_click_and_type_text_mocked(self) -> None:
        with (
            patch.object(server, "_screen_size", return_value=(1920, 1080)),
            patch.object(server.pyautogui, "moveTo") as mock_move,
            patch.object(server.pyautogui, "click") as mock_click,
            patch.dict(os.environ, {"MYAGENTAI_POPUP_CONFIRM": "0"}),
        ):
            out = json.loads(server.mouse_click(250, 350, button="left", clicks=1))
            self.assertTrue(out["ok"])
            mock_move.assert_called_once()
            mock_click.assert_called_once_with(x=250, y=350, clicks=1, interval=0.08, button="left")

        with (
            patch.object(server.pyperclip, "paste", return_value="old"),
            patch.object(server.pyperclip, "copy") as mock_copy,
            patch.object(server.pyautogui, "hotkey") as mock_hotkey,
            patch.object(server.pyautogui, "press") as mock_press,
            patch.dict(os.environ, {"MYAGENTAI_POPUP_CONFIRM": "0"}),
        ):
            out = json.loads(server.type_text("مرحبا بالعالم", press_enter=True))
            self.assertTrue(out["ok"])
            self.assertEqual(out["method"], "clipboard")
            mock_copy.assert_any_call("مرحبا بالعالم")
            mock_hotkey.assert_called_once_with("ctrl", "v")
            mock_press.assert_called_once_with("enter")

    def test_capture_screenshot_returns_image_and_metadata(self) -> None:
        fake_img = Image.new("RGB", (1280, 720), color=(20, 40, 60))
        fake_mon = {"left": 0, "top": 0, "width": 1280, "height": 720}
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_screenshots = Path(tmpdir)
            with (
                patch.object(server, "SCREENSHOTS_DIR", tmp_screenshots),
                patch.object(server, "_grab_monitor_image", return_value=(fake_img, fake_mon)),
            ):
                blocks = server.capture_screenshot(monitor_index=1, with_grid=True, save_name="unit_shot.png")
            self.assertEqual(len(blocks), 2)
            self.assertTrue((tmp_screenshots / "unit_shot.png").exists())
            meta = json.loads(blocks[1])
            self.assertEqual(meta["image_size"], {"width": 1280, "height": 720})
            self.assertTrue(meta["grid_enabled"])

    def test_mcp_tools_registered(self) -> None:
        tools = asyncio.run(server.mcp.list_tools())
        names = {tool.name for tool in tools}
        expected = {
            "get_screen_info",
            "list_windows",
            "capture_screenshot",
            "mouse_click",
            "mouse_move",
            "mouse_drag",
            "scroll",
            "type_text",
            "press_key",
            "press_hotkey",
            "focus_window",
            "launch_app",
            "open_url",
            "search_web",
            "open_path",
            "list_installed_apps",
            "manage_window",
            "control_media",
            "run_powershell",
            "wait_seconds",
        }
        self.assertTrue(expected.issubset(names), f"Missing tools: {expected - names}")

    def test_launch_target_smart_urls_and_aliases(self) -> None:
        with patch.object(os, "startfile", create=True) as mock_start:
            res_yt = server._launch_target_smart("يوتيوب")
            self.assertEqual(res_yt["resolved"], "https://www.youtube.com")
            mock_start.assert_called_with("https://www.youtube.com")

            res_domain = server._launch_target_smart("google.com")
            self.assertEqual(res_domain["resolved"], "https://google.com")
            mock_start.assert_called_with("https://google.com")

    def test_open_url_and_search_web_and_blocked_ps(self) -> None:
        with patch.object(os, "startfile", create=True) as mock_start:
            out = json.loads(server.search_web("quran recitation", site="youtube"))
            self.assertTrue(out["ok"])
            self.assertIn("youtube.com/results", out["url"])
            mock_start.assert_called_once()

        with self.assertRaises(ValueError):
            server.run_powershell("Format-Volume -DriveLetter C")


if __name__ == "__main__":
    unittest.main()
