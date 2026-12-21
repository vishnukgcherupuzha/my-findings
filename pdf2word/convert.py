"""PDF -> DOCX: pdf2docx + post-fix (blank pages, page numbers, oversize rows, sidebars).
Usage: python convert.py in.pdf out.docx"""
import sys, os, tempfile, subprocess
from pdf2docx import Converter
src, out = sys.argv[1], sys.argv[2]
raw = tempfile.mktemp(suffix=".docx")
c = Converter(src); c.convert(raw); c.close()
subprocess.check_call([sys.executable, os.path.join(os.path.dirname(__file__), "fix.py"), raw, out])
