"""Генерирует installer/resource_windows_amd64.syso с иконкой (RT_ICON + RT_GROUP_ICON) без внешних утилит.

Запуск: python installer/make_syso.py assets/icon.png installer/resource_windows_amd64.syso
"""
import io
import struct
import sys

from PIL import Image

SIZES = (16, 32, 48, 256)


def build(src_png: str, out: str) -> None:
    src = Image.open(src_png).convert("RGBA")
    pngs = []
    for s in SIZES:
        buf = io.BytesIO()
        src.resize((s, s), Image.LANCZOS).save(buf, "PNG")
        pngs.append((s, buf.getvalue()))

    # Группа иконок
    grp = struct.pack("<HHH", 0, 1, len(pngs))
    for i, (s, data) in enumerate(pngs, 1):
        grp += struct.pack("<BBBBHHIH", 0 if s >= 256 else s, 0 if s >= 256 else s, 0, 0, 1, 32, len(data), i)

    # (type_id, [(res_id, data)])
    types = [(3, [(i, d) for i, (_, d) in enumerate(pngs, 1)]), (14, [(1, grp)])]

    def dir_size(n):
        return 16 + 8 * n

    # Раскладка: root, type-dirs, id-dirs(lang-dirs), data entries, data
    offset = dir_size(len(types))
    type_off = {}
    for t, res in types:
        type_off[t] = offset
        offset += dir_size(len(res))
    id_off = {}
    for t, res in types:
        for rid, _ in res:
            id_off[(t, rid)] = offset
            offset += dir_size(1)
    ent_off = {}
    for t, res in types:
        for rid, _ in res:
            ent_off[(t, rid)] = offset
            offset += 16
    data_off = {}
    blob = b""
    for t, res in types:
        for rid, d in res:
            pad = (-offset - len(blob)) % 8
            blob += b"\0" * pad
            data_off[(t, rid)] = offset + len(blob)
            blob += d

    def hdr(n):
        return struct.pack("<IIHHHH", 0, 0, 4, 0, 0, n)

    raw = hdr(len(types))
    for t, _ in types:
        raw += struct.pack("<II", t, 0x80000000 | type_off[t])
    for t, res in types:
        raw += hdr(len(res))
        for rid, _ in res:
            raw += struct.pack("<II", rid, 0x80000000 | id_off[(t, rid)])
    for t, res in types:
        for rid, _ in res:
            raw += hdr(1) + struct.pack("<II", 0x0409, ent_off[(t, rid)])
    relocs = []
    for t, res in types:
        for rid, d in res:
            relocs.append(len(raw))
            raw += struct.pack("<IIII", data_off[(t, rid)], len(d), 0, 0)
    assert len(raw) + (-len(raw) % 1) <= data_off[(3, 1)]
    raw += b"\0" * (data_off[(3, 1)] - len(raw)) + blob
    raw += b"\0" * (-len(raw) % 4)

    ptr_raw = 20 + 40
    ptr_rel = ptr_raw + len(raw)
    ptr_sym = ptr_rel + 10 * len(relocs)
    coff = struct.pack("<HHIIIHH", 0x8664, 1, 0, ptr_sym, 1, 0, 0)
    coff += struct.pack("<8sIIIIIIHHI", b".rsrc", 0, 0, len(raw), ptr_raw, ptr_rel, 0, len(relocs), 0, 0xC0000040)
    coff += raw
    for r in relocs:
        coff += struct.pack("<IIH", r, 0, 3)  # IMAGE_REL_AMD64_ADDR32NB к символу 0
    coff += struct.pack("<8sIhHBB", b".rsrc", 0, 1, 0, 3, 0)  # символ секции
    coff += struct.pack("<I", 4)
    open(out, "wb").write(coff)


if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2])
