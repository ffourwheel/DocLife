import json
import sys
from pathlib import Path
from textwrap import wrap
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile


def write_docx(path, text):
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as document:
        document.writestr("[Content_Types].xml", """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
          <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
          <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
        </Types>""")
        document.writestr("_rels/.rels", """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
          <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
        </Relationships>""")
        document.writestr("word/document.xml", f"""<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
          <w:body><w:p><w:r><w:t>{escape(text)}</w:t></w:r></w:p></w:body>
        </w:document>""")


def write_pdf(path, text):
    lines = "\n".join(f"({line}) Tj T*" for line in wrap(text, width=76))
    content = f"BT /F1 12 Tf 15 TL 45 700 Td\n{lines}\nET".encode("ascii")
    entries = (
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(content)} >>\nstream\n".encode() + content + b"\nendstream",
    )
    data = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, entry in enumerate(entries, 1):
        offsets.append(len(data))
        data.extend(f"{number} 0 obj\n".encode() + entry + b"\nendobj\n")
    xref = len(data)
    data.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for offset in offsets:
        data.extend(f"{offset:010d} 00000 n \n".encode())
    data.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    path.write_bytes(data)


def main():
    directory = Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    corpus = json.loads(Path(__file__).with_name("corpus.json").read_text(encoding="utf-8"))
    for code, _, _, text, _ in corpus["documents"]:
        if code.startswith("EN") and int(code[-3:]) % 2:
            write_pdf(directory / f"{code}.pdf", text)
        else:
            write_docx(directory / f"{code}.docx", text)


if __name__ == "__main__":
    main()
