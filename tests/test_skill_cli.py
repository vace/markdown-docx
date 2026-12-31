"""Run after pnpm build with python -m unittest discover -s tests."""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "skills/markdown-to-docx/scripts/convert_md_to_docx.py"


class SkillCliTest(unittest.TestCase):
    def run_skill(self, *args):
        env = dict(os.environ, npm_config_offline="true")
        if sys.platform == "win32":
            # Model a Chinese Windows terminal with redirected output.
            env.update(PYTHONUTF8="0", PYTHONIOENCODING="gbk")
        return subprocess.run(
            [sys.executable, str(SCRIPT), *args],
            cwd=ROOT,
            env=env,
            capture_output=True,
            encoding="utf-8",
            timeout=30,
        )

    def test_chinese_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "第一章&附录(一).md"
            target = Path(tmp) / "输出 目录" / "报告 (终稿).docx"
            source.write_text("# 中文标题", encoding="utf-8")
            result = self.run_skill("-i", source, "-o", target)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(str(target), result.stdout)
            with ZipFile(target) as doc:
                self.assertIn("中文标题", doc.read("word/document.xml").decode("utf-8"))

    def test_batch_preserves_error_from_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            first = Path(tmp) / "正文.md"
            empty = Path(tmp) / "空白文档.md"
            first.write_text("正文", encoding="utf-8")
            empty.write_text("", encoding="utf-8")
            result = self.run_skill("-i", first, empty)
            self.assertEqual(result.returncode, 1)
            self.assertTrue(first.with_suffix(".docx").is_file())
            self.assertIn(f"File {empty} is empty", result.stdout)
            self.assertNotIn("UnicodeDecodeError", result.stderr)
