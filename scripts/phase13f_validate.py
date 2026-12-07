#!/usr/bin/env python3
"""Independent validator for Phase 13F.

Only uses the Python standard library. It parses the downloaded files
directly (PNG/BMP/ICO/GIF/JPEG/WebP/AVIF, WOFF/SFNT, ZIP/TAR/GZIP,
JSON/CSV/TSV/XML/TOML and a small YAML subset) instead of trusting the
converter's success message.
"""
import csv
import gzip
import hashlib
import json
import struct
import sys
import tarfile
import tomllib
import xml.etree.ElementTree as ET
import zipfile
import zlib


def sha256(data):
    return hashlib.sha256(data).hexdigest()


# ---------------------------------------------------------------------------
# Raster images
# ---------------------------------------------------------------------------


def _paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def _unfilter(data, width, height, bpp, stride):
    out = bytearray(height * stride)
    pos = 0
    prev = bytearray(stride)
    for y in range(height):
        if pos >= len(data):
            raise ValueError("PNG image data is truncated.")
        ftype = data[pos]
        pos += 1
        line = bytearray(data[pos : pos + stride])
        pos += stride
        if len(line) != stride:
            raise ValueError("PNG scanline is truncated.")
        for x in range(stride):
            left = line[x - bpp] if x >= bpp else 0
            up = prev[x]
            upleft = prev[x - bpp] if x >= bpp else 0
            if ftype == 1:
                line[x] = (line[x] + left) & 0xFF
            elif ftype == 2:
                line[x] = (line[x] + up) & 0xFF
            elif ftype == 3:
                line[x] = (line[x] + ((left + up) >> 1)) & 0xFF
            elif ftype == 4:
                line[x] = (line[x] + _paeth(left, up, upleft)) & 0xFF
            elif ftype != 0:
                raise ValueError(f"Unsupported PNG filter type {ftype}.")
        out[y * stride : (y + 1) * stride] = line
        prev = line
    return bytes(out)


def _sample_points(width, height):
    points = {
        "tl": (max(0, width // 4), max(0, height // 4)),
        "tr": (max(0, (3 * width) // 4), max(0, height // 4)),
        "bl": (max(0, width // 4), max(0, (3 * height) // 4)),
        "br": (max(0, (3 * width) // 4), max(0, (3 * height) // 4)),
        "origin": (0, 0),
    }
    return points


def _rgba_sample(pixels, width, height, channels, has_alpha, point):
    x, y = point
    x = min(max(0, x), width - 1)
    y = min(max(0, y), height - 1)
    idx = (y * width + x) * channels
    if channels == 1:
        value = pixels[idx]
        return [value, value, value, 255]
    if channels == 2:
        value, alpha = pixels[idx], pixels[idx + 1]
        return [value, value, value, alpha]
    if channels == 3:
        return [pixels[idx], pixels[idx + 1], pixels[idx + 2], 255]
    return [pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3]]


def _decode_png(data):
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Not a PNG file.")
    pos = 8
    width = height = bit_depth = color_type = interlace = None
    idat = bytearray()
    chunks = []
    while pos + 8 <= len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        payload = data[pos + 8 : pos + 8 + length]
        crc_stored = struct.unpack(">I", data[pos + 8 + length : pos + 12 + length])[0]
        crc_calc = zlib.crc32(ctype + payload) & 0xFFFFFFFF
        if crc_stored != crc_calc:
            raise ValueError(f"PNG chunk {ctype!r} has a bad CRC.")
        chunks.append(ctype.decode("latin1"))
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, comp, filt, interlace = struct.unpack(
                ">IIBBBBB", payload
            )
            if comp != 0 or filt != 0:
                raise ValueError("Unsupported PNG compression/filter method.")
        elif ctype == b"IDAT":
            idat.extend(payload)
        elif ctype == b"IEND":
            break
        pos += 12 + length
    if width is None or height is None:
        raise ValueError("PNG is missing IHDR.")
    if bit_depth != 8:
        raise ValueError(f"Unsupported PNG bit depth {bit_depth}.")
    if interlace != 0:
        raise ValueError("Interlaced PNG is not supported by this validator.")
    channel_map = {0: 1, 2: 3, 4: 2, 6: 4}
    if color_type not in channel_map:
        raise ValueError(f"Unsupported PNG color type {color_type}.")
    channels = channel_map[color_type]
    stride = width * channels
    raw = zlib.decompress(bytes(idat))
    pixels = _unfilter(raw, width, height, channels, stride)
    has_alpha = color_type in (4, 6)
    samples = {
        key: _rgba_sample(pixels, width, height, channels, has_alpha, point)
        for key, point in _sample_points(width, height).items()
    }
    return {
        "kind": "png",
        "width": width,
        "height": height,
        "bitDepth": bit_depth,
        "colorType": color_type,
        "channels": channels,
        "hasAlpha": has_alpha,
        "chunks": chunks,
        "samples": samples,
    }


def validate_png(path):
    with open(path, "rb") as fh:
        return _decode_png(fh.read())


def _decode_bmp(data):
    if data[:2] != b"BM":
        raise ValueError("Not a BMP file.")
    file_size = struct.unpack("<I", data[2:6])[0]
    data_offset = struct.unpack("<I", data[10:14])[0]
    dib_size = struct.unpack("<I", data[14:18])[0]
    width = struct.unpack("<i", data[18:22])[0]
    height_raw = struct.unpack("<i", data[22:26])[0]
    bpp = struct.unpack("<H", data[28:30])[0]
    compression = struct.unpack("<I", data[30:34])[0]
    if dib_size < 40:
        raise ValueError("Unsupported BMP DIB header.")
    if compression not in (0, 3):
        raise ValueError(f"Unsupported BMP compression {compression}.")
    top_down = height_raw < 0
    height = abs(height_raw)
    if width <= 0 or height <= 0:
        raise ValueError("BMP has invalid dimensions.")
    if bpp not in (24, 32):
        raise ValueError(f"Unsupported BMP bit depth {bpp}.")
    row_size = ((width * bpp + 31) // 32) * 4
    required = data_offset + row_size * height
    if required > len(data):
        raise ValueError("BMP pixel data is truncated.")
    pixels = bytearray(width * height * 4)
    for row in range(height):
        src_y = row if top_down else height - 1 - row
        base = data_offset + src_y * row_size
        for x in range(width):
            off = base + x * (bpp // 8)
            b, g, r = data[off], data[off + 1], data[off + 2]
            a = data[off + 3] if bpp == 32 else 255
            dst = (row * width + x) * 4
            pixels[dst : dst + 4] = bytes((r, g, b, a))
    samples = {
        key: _rgba_sample(bytes(pixels), width, height, 4, bpp == 32, point)
        for key, point in _sample_points(width, height).items()
    }
    return {
        "kind": "bmp",
        "width": width,
        "height": height,
        "bpp": bpp,
        "topDown": top_down,
        "fileSize": file_size,
        "hasAlpha": bpp == 32,
        "samples": samples,
    }


def validate_bmp(path):
    with open(path, "rb") as fh:
        return _decode_bmp(fh.read())


def _decode_ico(data):
    if len(data) < 22:
        raise ValueError("ICO is too small.")
    reserved, kind, count = struct.unpack("<HHH", data[:6])
    if reserved != 0 or kind != 1:
        raise ValueError("Invalid ICO header.")
    if count != 1:
        raise ValueError(f"Expected a single ICO image, found {count}.")
    w, h, palette, reserved2, planes, bpp, size, offset = struct.unpack(
        "<BBBBHHII", data[6:22]
    )
    if offset + size > len(data):
        raise ValueError("ICO payload is out of bounds.")
    payload = data[offset : offset + size]
    if payload.startswith(b"\x89PNG\r\n\x1a\n"):
        inner = _decode_png(payload)
        return {
            "kind": "ico",
            "count": count,
            "declaredWidth": w,
            "declaredHeight": h,
            "bpp": bpp,
            "payload": "png",
            "inner": inner,
        }
    bmp = _decode_bmp(payload[8:] if payload[:4] == b"\x28\x00\x00\x00" else payload)
    return {
        "kind": "ico",
        "count": count,
        "declaredWidth": w,
        "declaredHeight": h,
        "bpp": bpp,
        "payload": "bmp",
        "inner": bmp,
    }


def validate_ico(path):
    with open(path, "rb") as fh:
        return _decode_ico(fh.read())


def validate_gif(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:6] not in (b"GIF87a", b"GIF89a"):
        raise ValueError("Not a GIF file.")
    width, height, flags = struct.unpack("<HHB", data[6:11])
    frames = 0
    pos = 13
    if flags & 0x80:
        pos += 3 * (2 ** ((flags & 0x07) + 1))
    while pos < len(data):
        marker = data[pos]
        if marker == 0x2C:
            frames += 1
            if pos + 10 > len(data):
                break
            local_flags = data[pos + 9]
            pos += 10
            if local_flags & 0x80:
                pos += 3 * (2 ** ((local_flags & 0x07) + 1))
            pos += 1  # LZW minimum code size
            while pos < len(data) and data[pos] != 0:
                pos += 1 + data[pos]
            pos += 1
        elif marker == 0x21:
            pos += 2
            while pos < len(data) and data[pos] != 0:
                pos += 1 + data[pos]
            pos += 1
        elif marker == 0x3B:
            break
        else:
            break
    return {
        "kind": "gif",
        "width": width,
        "height": height,
        "frames": frames,
        "animated": frames > 1,
        "transparent": bool(flags & 0x01),
    }


def _jpeg_dimensions(data):
    if data[:3] != b"\xff\xd8\xff":
        raise ValueError("Not a JPEG file.")
    pos = 2
    sof_markers = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
    while pos + 4 <= len(data):
        if data[pos] != 0xFF:
            pos += 1
            continue
        marker = data[pos + 1]
        pos += 2
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
            continue
        if pos + 2 > len(data):
            break
        length = struct.unpack(">H", data[pos : pos + 2])[0]
        if marker in sof_markers:
            if pos + 7 > len(data):
                break
            precision = data[pos + 2]
            height, width = struct.unpack(">HH", data[pos + 3 : pos + 7])
            components = data[pos + 7]
            return {
                "kind": "jpeg",
                "width": width,
                "height": height,
                "precision": precision,
                "components": components,
                "sof": hex(marker),
            }
        pos += length
    raise ValueError("JPEG SOF marker not found.")


def validate_jpeg(path):
    with open(path, "rb") as fh:
        return _jpeg_dimensions(fh.read())


def _webp_dimensions(data):
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError("Not a WebP file.")
    pos = 12
    chunks = []
    has_alpha = False
    width = height = None
    while pos + 8 <= len(data):
        fourcc = data[pos : pos + 4]
        size = struct.unpack("<I", data[pos + 4 : pos + 8])[0]
        payload = data[pos + 8 : pos + 8 + size]
        chunks.append(fourcc.decode("latin1"))
        if fourcc == b"VP8X":
            flags = payload[0]
            has_alpha = bool(flags & 0x10)
            width = 1 + int.from_bytes(payload[4:7], "little")
            height = 1 + int.from_bytes(payload[7:10], "little")
        elif fourcc == b"VP8L" and width is None:
            bits = int.from_bytes(payload[1:5], "little")
            width = 1 + (bits & 0x3FFF)
            height = 1 + ((bits >> 14) & 0x3FFF)
            has_alpha = bool((bits >> 28) & 1)
        elif fourcc == b"VP8 " and width is None:
            if payload[3:6] == b"\x9d\x01\x2a":
                width = struct.unpack("<H", payload[6:8])[0] & 0x3FFF
                height = struct.unpack("<H", payload[8:10])[0] & 0x3FFF
        elif fourcc == b"ANIM" or fourcc == b"ANMF":
            has_alpha = has_alpha
        pos += 8 + size + (size & 1)
    if width is None:
        raise ValueError("Unable to determine WebP dimensions.")
    return {
        "kind": "webp",
        "width": width,
        "height": height,
        "hasAlpha": has_alpha,
        "chunks": chunks,
    }


def validate_webp(path):
    with open(path, "rb") as fh:
        return _webp_dimensions(fh.read())


def _find_boxes(data, start, end, target):
    pos = start
    found = []
    while pos + 8 <= end:
        size = struct.unpack(">I", data[pos : pos + 4])[0]
        box_type = data[pos + 4 : pos + 8]
        header = 8
        if size == 1 and pos + 16 <= end:
            size = struct.unpack(">Q", data[pos + 8 : pos + 16])[0]
            header = 16
        if size < header:
            break
        if box_type == target:
            found.append((pos + header, pos + size))
        if box_type in (b"meta", b"iprp", b"ipco", b"moov", b"trak", b"mdia"):
            child_start = pos + header
            if box_type == b"meta":
                child_start += 4  # version/flags
            found.extend(_find_boxes(data, child_start, pos + size, target))
        pos += size
    return found


def validate_avif(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if data[4:8] != b"ftyp":
        raise ValueError("Not an ISO BMFF file.")
    box_size = struct.unpack(">I", data[:4])[0]
    major = data[8:12].decode("latin1")
    compatible = [
        data[i : i + 4].decode("latin1") for i in range(16, box_size, 4)
    ]
    ispe = _find_boxes(data, 0, len(data), b"ispe")
    if not ispe:
        raise ValueError("AVIF ispe box not found.")
    start, _ = ispe[0]
    width, height = struct.unpack(">II", data[start + 4 : start + 12])
    return {
        "kind": "avif",
        "majorBrand": major,
        "compatibleBrands": compatible,
        "width": width,
        "height": height,
        "hasAlpha": b"auxl" in data or b"auxi" in data,
    }


# ---------------------------------------------------------------------------
# Fonts
# ---------------------------------------------------------------------------


def _checksum(data):
    padded = data + b"\0" * ((4 - len(data) % 4) % 4)
    total = 0
    for i in range(0, len(padded), 4):
        total = (total + struct.unpack(">I", padded[i : i + 4])[0]) & 0xFFFFFFFF
    return total


def _table_checksum(tag, data):
    payload = data
    if tag == b"head" and len(payload) >= 12:
        payload = payload[:8] + b"\0\0\0\0" + payload[12:]
    return _checksum(payload)


def validate_woff(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:4] != b"wOFF":
        raise ValueError("Not a WOFF file.")
    flavor, length, num_tables, reserved, total_sfnt = struct.unpack(
        ">IIHHI", data[4:20]
    )
    if length != len(data):
        raise ValueError(f"WOFF length field {length} does not match {len(data)}.")
    if reserved != 0:
        raise ValueError("WOFF reserved field is not zero.")
    if not 1 <= num_tables <= 128:
        raise ValueError("WOFF table count is out of range.")
    tables = []
    checksum_errors = []
    for i in range(num_tables):
        base = 44 + i * 20
        tag, offset, comp_len, orig_len, checksum = struct.unpack(
            ">IIIII", data[base : base + 20]
        )
        if offset + comp_len > len(data):
            raise ValueError("WOFF table is out of bounds.")
        payload = data[offset : offset + comp_len]
        raw = zlib.decompress(payload) if comp_len < orig_len else payload
        if len(raw) != orig_len:
            raise ValueError(
                f"WOFF table {tag.to_bytes(4, 'big')!r} decompressed to {len(raw)} bytes, expected {orig_len}."
            )
        actual = _table_checksum(tag.to_bytes(4, "big"), raw)
        if actual != checksum:
            checksum_errors.append(
                {
                    "tag": tag.to_bytes(4, "big").decode("latin1"),
                    "expected": checksum,
                    "actual": actual,
                }
            )
        tables.append(
            {
                "tag": tag.to_bytes(4, "big").decode("latin1"),
                "offset": offset,
                "compLength": comp_len,
                "origLength": orig_len,
                "checksum": checksum,
            }
        )
    return {
        "kind": "woff",
        "flavor": f"{flavor:08x}",
        "outline": "cff" if flavor == 0x4F54544F else "truetype",
        "numTables": num_tables,
        "totalSfntSize": total_sfnt,
        "length": length,
        "tables": tables,
        "checksumErrors": checksum_errors,
    }


def validate_sfnt(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 12:
        raise ValueError("SFNT is too small.")
    flavor, num_tables = struct.unpack(">IH", data[:6])
    if not 1 <= num_tables <= 512:
        raise ValueError("SFNT table count is out of range.")
    if 12 + num_tables * 16 > len(data):
        raise ValueError("SFNT table directory is truncated.")
    tables = []
    checksum_errors = []
    by_tag = {}
    for i in range(num_tables):
        base = 12 + i * 16
        tag, checksum, offset, orig_len = struct.unpack(">IIII", data[base : base + 16])
        if offset + orig_len > len(data):
            raise ValueError("SFNT table is out of bounds.")
        raw = data[offset : offset + orig_len]
        by_tag[tag.to_bytes(4, "big")] = raw
        actual = _table_checksum(tag.to_bytes(4, "big"), raw)
        if actual != checksum:
            checksum_errors.append(
                {
                    "tag": tag.to_bytes(4, "big").decode("latin1"),
                    "expected": checksum,
                    "actual": actual,
                }
            )
        tables.append(
            {
                "tag": tag.to_bytes(4, "big").decode("latin1"),
                "offset": offset,
                "length": orig_len,
                "checksum": checksum,
            }
        )
    if b"head" not in by_tag:
        raise ValueError("SFNT is missing the head table.")
    head = by_tag[b"head"]
    if len(head) < 16:
        raise ValueError("SFNT head table is truncated.")
    magic = struct.unpack(">I", head[12:16])[0]
    if magic != 0x5F0F3CF5:
        raise ValueError("SFNT head magic number is invalid.")
    whole = 0
    limit = len(data) - (len(data) % 4)
    for i in range(0, limit, 4):
        whole = (whole + struct.unpack(">I", data[i : i + 4])[0]) & 0xFFFFFFFF
    outline = "unknown"
    if flavor == 0x4F54544F and b"CFF " in by_tag:
        outline = "cff"
    elif flavor in (0x00010000, 0x74727565) and b"glyf" in by_tag:
        outline = "truetype"
    return {
        "kind": "sfnt",
        "flavor": f"{flavor:08x}",
        "outline": outline,
        "numTables": num_tables,
        "tables": tables,
        "checksumErrors": checksum_errors,
        "headMagic": f"{magic:08x}",
        "wholeChecksum": f"{whole:08x}",
        "wholeChecksumOk": whole == 0xB1B0AFBA,
    }


# ---------------------------------------------------------------------------
# Archives
# ---------------------------------------------------------------------------


def _read_tar(data):
    entries = []
    pos = 0
    while pos + 512 <= len(data):
        header = data[pos : pos + 512]
        if header == b"\0" * 512:
            break
        name = header[0:100].split(b"\0", 1)[0].decode("utf-8", "replace")
        stored = int(header[148:156].split(b"\0", 1)[0].strip() or b"0", 8)
        unsigned = sum(header[:148]) + 8 * 32 + sum(header[156:])
        signed = sum(b - 256 if b > 127 else b for b in header[:148]) + 8 * 32 + sum(
            b - 256 if b > 127 else b for b in header[156:]
        )
        if stored not in (unsigned, signed):
            raise ValueError(f"TAR checksum mismatch for {name!r}.")
        size = int(header[124:136].split(b"\0", 1)[0].strip() or b"0", 8)
        typeflag = header[156:157]
        body = data[pos + 512 : pos + 512 + size]
        if len(body) != size:
            raise ValueError(f"TAR entry {name!r} is truncated.")
        text = None
        try:
            text = body.decode("utf-8")
        except UnicodeDecodeError:
            pass
        entries.append(
            {
                "name": name,
                "size": size,
                "type": typeflag.decode("latin1"),
                "sha256": sha256(body),
                "text": text,
            }
        )
        pos += 512 + ((size + 511) // 512) * 512
    return entries


def validate_tar(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) % 512 != 0:
        raise ValueError("TAR size is not a multiple of 512.")
    return {"kind": "tar", "entries": _read_tar(data), "size": len(data)}


def validate_gzip(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:2] != b"\x1f\x8b":
        raise ValueError("Not a GZIP file.")
    inner = gzip.decompress(data)
    is_tar = len(inner) >= 263 and inner[257:262] == b"ustar"
    result = {
        "kind": "gzip",
        "compressedSize": len(data),
        "decompressedSize": len(inner),
        "sha256": sha256(inner),
        "isTar": is_tar,
        "name": None,
        "entries": None,
    }
    if is_tar:
        result["entries"] = _read_tar(inner)
    else:
        try:
            result["text"] = inner.decode("utf-8")
        except UnicodeDecodeError:
            pass
    return result


def validate_zip(path):
    with open(path, "rb") as fh:
        data = fh.read()
    with zipfile.ZipFile(path) as zf:
        bad = zf.testzip()
        if bad is not None:
            raise ValueError(f"ZIP entry {bad!r} failed its CRC check.")
        entries = []
        for info in zf.infolist():
            body = zf.read(info.filename)
            text = None
            try:
                text = body.decode("utf-8")
            except UnicodeDecodeError:
                pass
            entries.append(
                {
                    "name": info.filename,
                    "size": info.file_size,
                    "compressedSize": info.compress_size,
                    "compression": info.compress_type,
                    "sha256": sha256(body),
                    "text": text,
                    "unsafe": info.filename.startswith("/")
                    or ".." in info.filename.split("/")
                    or ":" in info.filename.split("/")[0],
                }
            )
    return {"kind": "zip", "entries": entries, "size": len(data)}


# ---------------------------------------------------------------------------
# Structured data
# ---------------------------------------------------------------------------


def validate_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return {"kind": "json", "data": json.load(fh)}


def validate_delimited(path, delimiter):
    with open(path, "r", encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.reader(fh, delimiter=delimiter))
    return {"kind": "delimited", "rows": rows}


def _xml_value_to_python(element):
    is_array = element.get("array") == "true"
    is_object = element.get("object") == "true"
    for attr in element.attrib:
        if attr in ("array", "object") and element.get(attr) == "true":
            continue
        raise ValueError(f"XML attribute {attr!r} is not supported.")
    children = list(element)
    if is_array:
        if not children:
            return []
        for child in children:
            if child.tag.rsplit("}", 1)[-1] != "value":
                raise ValueError("XML array element must contain only <value> children.")
        return [_xml_value_to_python(child) for child in children]
    if is_object:
        if children:
            raise ValueError("XML object marker must be empty.")
        return {}
    if not children:
        return element.text or ""
    obj = {}
    for child in children:
        key = child.tag.rsplit("}", 1)[-1]
        value = _xml_value_to_python(child)
        if key in obj:
            if not isinstance(obj[key], list):
                obj[key] = [obj[key]]
            obj[key].append(value)
        else:
            obj[key] = value
    return obj


def validate_xml(path):
    with open(path, "r", encoding="utf-8") as fh:
        text = fh.read()
    if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        raise ValueError("XML output contains a DOCTYPE/ENTITY declaration.")
    root = ET.fromstring(text)
    rows = []
    for child in list(root):
        value = _xml_value_to_python(child)
        rows.append(value if isinstance(value, dict) else {"value": value})
    return {"kind": "xml", "rows": rows, "root": root.tag}


def validate_toml(path):
    with open(path, "r", encoding="utf-8") as fh:
        data = tomllib.loads(fh.read())
    if list(data.keys()) == ["items"] and isinstance(data["items"], list):
        data = data["items"]
    elif list(data.keys()) == ["item"] and isinstance(data["item"], list):
        data = data["item"]
    return {"kind": "toml", "data": data}


class _YamlParser:
    def __init__(self, lines):
        self.lines = lines
        self.pos = 0

    @staticmethod
    def _strip_comment(line):
        in_single = in_double = False
        i = 0
        while i < len(line):
            ch = line[i]
            if in_double:
                if ch == "\\":
                    i += 1
                elif ch == '"':
                    in_double = False
            elif in_single:
                if ch == "'":
                    if i + 1 < len(line) and line[i + 1] == "'":
                        i += 1
                    else:
                        in_single = False
            elif ch == '"':
                in_double = True
            elif ch == "'":
                in_single = True
            elif ch == "#" and (i == 0 or line[i - 1].isspace()):
                return line[:i]
            i += 1
        return line

    @staticmethod
    def _split_key(content):
        in_single = in_double = False
        i = 0
        while i < len(content):
            ch = content[i]
            if in_double:
                if ch == "\\":
                    i += 1
                elif ch == '"':
                    in_double = False
            elif in_single:
                if ch == "'":
                    if i + 1 < len(content) and content[i + 1] == "'":
                        i += 1
                    else:
                        in_single = False
            elif ch == '"':
                in_double = True
            elif ch == "'":
                in_single = True
            elif ch == ":" and (i + 1 == len(content) or content[i + 1].isspace()):
                return content[:i], content[i + 1 :]
            i += 1
        return None, None

    @staticmethod
    def _scalar(raw):
        text = raw.strip()
        if text == "":
            return ""
        if text.startswith('"'):
            return json.loads(text)
        if text.startswith("'"):
            if not text.endswith("'") or len(text) == 1:
                raise ValueError(f"Malformed YAML string {text!r}.")
            return text[1:-1].replace("''", "'")
        low = text.lower()
        if low in ("true", "false"):
            return low == "true"
        if low in ("null", "~"):
            return None
        if text == "[]":
            return []
        if text == "{}":
            return {}
        try:
            if any(ch in text for ch in ".eE"):
                return float(text)
            return int(text)
        except ValueError:
            pass
        return text

    def _inline(self, raw):
        text = raw.strip()
        if text.startswith("["):
            if not text.endswith("]"):
                raise ValueError(f"Malformed YAML flow sequence {text!r}.")
            inner = text[1:-1].strip()
            if not inner:
                return []
            items = []
            current = ""
            depth = 0
            in_single = in_double = False
            for ch in inner:
                if in_double:
                    current += ch
                    if ch == '"':
                        in_double = False
                elif in_single:
                    current += ch
                    if ch == "'":
                        in_single = False
                elif ch == '"':
                    in_double = True
                    current += ch
                elif ch == "'":
                    in_single = True
                    current += ch
                elif ch in "[{":
                    depth += 1
                    current += ch
                elif ch in "]}":
                    depth -= 1
                    current += ch
                elif ch == "," and depth == 0:
                    items.append(current.strip())
                    current = ""
                else:
                    current += ch
            if current.strip():
                items.append(current.strip())
            return [self._inline(item) for item in items]
        return self._scalar(text)

    def _parse_block(self, indent):
        line = self.lines[self.pos]
        if line[0] < indent:
            return None
        if line[1] == "-" or line[1].startswith("- "):
            return self._parse_sequence(indent)
        if self._split_key(line[1])[0] is not None:
            return self._parse_mapping(indent)
        self.pos += 1
        return self._inline(line[1])

    def _parse_sequence(self, indent):
        result = []
        while self.pos < len(self.lines):
            line_indent, content = self.lines[self.pos]
            if line_indent != indent or not (
                content == "-" or content.startswith("- ")
            ):
                break
            rest = "" if content == "-" else content[2:].strip()
            self.pos += 1
            if rest == "":
                if self.pos < len(self.lines) and self.lines[self.pos][0] > indent:
                    result.append(self._parse_block(self.lines[self.pos][0]))
                else:
                    result.append(None)
                continue
            key, _ = self._split_key(rest)
            if key is not None:
                item = {}
                self._assign(item, rest, indent + 2, advance=False)
                while self.pos < len(self.lines):
                    child_indent, child_content = self.lines[self.pos]
                    if child_indent <= indent:
                        break
                    if self._split_key(child_content)[0] is None:
                        break
                    self._assign(item, child_content, child_indent)
                result.append(item)
            else:
                result.append(self._inline(rest))
        return result

    def _parse_mapping(self, indent):
        result = {}
        while self.pos < len(self.lines):
            line_indent, content = self.lines[self.pos]
            if line_indent != indent:
                break
            if content == "-" or content.startswith("- "):
                break
            if self._split_key(content)[0] is None:
                raise ValueError(f"Malformed YAML mapping line {content!r}.")
            self._assign(result, content, indent)
        return result

    def _assign(self, target, content, indent, advance=True):
        key_raw, value_raw = self._split_key(content)
        if key_raw is None:
            raise ValueError(f"Malformed YAML mapping line {content!r}.")
        key = key_raw.strip()
        if key.startswith('"') or key.startswith("'"):
            key = str(self._scalar(key))
        if advance:
            self.pos += 1
        if value_raw.strip() == "":
            if self.pos < len(self.lines) and self.lines[self.pos][0] > indent:
                target[key] = self._parse_block(self.lines[self.pos][0])
            else:
                target[key] = None
        else:
            target[key] = self._inline(value_raw)

    def parse(self):
        if not self.lines:
            return []
        value = self._parse_block(self.lines[0][0])
        if self.pos != len(self.lines):
            raise ValueError("Unexpected trailing YAML content.")
        return value


def validate_yaml(path):
    with open(path, "r", encoding="utf-8") as fh:
        raw_lines = fh.read().replace("\ufeff", "").splitlines()
    lines = []
    for line in raw_lines:
        if "\t" in line[: len(line) - len(line.lstrip())]:
            raise ValueError("YAML indentation must use spaces.")
        stripped = _YamlParser._strip_comment(line)
        if not stripped.strip():
            continue
        indent = len(stripped) - len(stripped.lstrip(" "))
        lines.append((indent, stripped[indent:].rstrip()))
    return {"kind": "yaml", "data": _YamlParser(lines).parse()}


def validate_text(path):
    with open(path, "r", encoding="utf-8", errors="strict") as fh:
        return {"kind": "text", "text": fh.read()}


def main():
    kind = sys.argv[1]
    path = sys.argv[2]
    validators = {
        "png": validate_png,
        "bmp": validate_bmp,
        "ico": validate_ico,
        "gif": validate_gif,
        "jpeg": validate_jpeg,
        "webp": validate_webp,
        "avif": validate_avif,
        "woff": validate_woff,
        "sfnt": validate_sfnt,
        "tar": validate_tar,
        "gzip": validate_gzip,
        "zip": validate_zip,
        "json": validate_json,
        "xml": validate_xml,
        "toml": validate_toml,
        "yaml": validate_yaml,
        "text": validate_text,
    }
    if kind == "csv":
        result = validate_delimited(path, ",")
    elif kind == "tsv":
        result = validate_delimited(path, "\t")
    elif kind in validators:
        result = validators[kind](path)
    else:
        raise SystemExit(f"unknown kind: {kind}")
    print(json.dumps(result))


if __name__ == "__main__":
    main()
