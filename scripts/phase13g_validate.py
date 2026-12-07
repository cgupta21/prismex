#!/usr/bin/env python3
"""Independent stdlib validator for Phase 13G media outputs.

Parses ISO BMFF (MP4/MOV), EBML (WebM/MKV), WAV, AIFF, MP3, FLAC and OGG
without using Mediabunny, so converted outputs are checked independently of
the converter that produced them.
"""
import json
import struct
import sys


def be16(data, pos):
    return struct.unpack(">H", data[pos : pos + 2])[0]


def be32(data, pos):
    return struct.unpack(">I", data[pos : pos + 4])[0]


def be64(data, pos):
    return struct.unpack(">Q", data[pos : pos + 8])[0]


def le16(data, pos):
    return struct.unpack("<H", data[pos : pos + 2])[0]


def le32(data, pos):
    return struct.unpack("<I", data[pos : pos + 4])[0]


# ---------------------------------------------------------------------------
# ISO BMFF (MP4 / MOV)
# ---------------------------------------------------------------------------

ISO_CONTAINERS = {
    b"moov",
    b"trak",
    b"mdia",
    b"minf",
    b"stbl",
    b"edts",
    b"dinf",
    b"udta",
    b"moof",
    b"traf",
    b"mvex",
}


def iso_boxes(data, start, end):
    boxes = []
    pos = start
    while pos + 8 <= end:
        size = be32(data, pos)
        box_type = data[pos + 4 : pos + 8]
        header = 8
        if size == 1:
            if pos + 16 > end:
                break
            size = be64(data, pos + 8)
            header = 16
        elif size == 0:
            size = end - pos
        if size < header or pos + size > end:
            break
        boxes.append((box_type, pos + header, pos + size))
        pos += size
    return boxes


def iso_find(data, start, end, target):
    found = []
    for box_type, child_start, child_end in iso_boxes(data, start, end):
        if box_type == target:
            found.append((child_start, child_end))
        if box_type in ISO_CONTAINERS:
            found.extend(iso_find(data, child_start, child_end, target))
        elif box_type == b"meta":
            found.extend(iso_find(data, child_start + 4, child_end, target))
    return found


CODEC_NAMES = {
    b"avc1": "h264",
    b"avc3": "h264",
    b"hvc1": "hevc",
    b"hev1": "hevc",
    b"vp08": "vp8",
    b"vp09": "vp9",
    b"av01": "av1",
    b"mp4a": "aac",
    b"Opus": "opus",
    b"fLaC": "flac",
    b"alac": "alac",
    b"ac-3": "ac3",
    b"ec-3": "eac3",
    b"pcm ": "pcm",
    b"twos": "pcm",
    b"sowt": "pcm",
    b"lpcm": "pcm",
}


def validate_isobmff(data):
    if len(data) < 16 or data[4:8] != b"ftyp":
        raise ValueError("Not an ISO BMFF file.")
    ftyp_end = be32(data, 0)
    major = data[8:12].decode("latin1", "replace")
    compatible = [
        data[i : i + 4].decode("latin1", "replace")
        for i in range(16, min(ftyp_end, len(data)), 4)
    ]

    duration = None
    timescale = None
    for start, end in iso_find(data, 0, len(data), b"mvhd"):
        version = data[start]
        if version == 1:
            timescale = be32(data, start + 20)
            duration = be64(data, start + 24)
        else:
            timescale = be32(data, start + 12)
            duration = be32(data, start + 16)

    tracks = []
    for trak_start, trak_end in iso_find(data, 0, len(data), b"trak"):
        handlers = iso_find(data, trak_start, trak_end, b"hdlr")
        handler = "unknown"
        if handlers:
            hs, _ = handlers[0]
            handler = data[hs + 8 : hs + 12].decode("latin1", "replace")
        widths = iso_find(data, trak_start, trak_end, b"tkhd")
        width = height = None
        if widths:
            ts, _ = widths[0]
            version = data[ts]
            base = ts + 76 if version == 0 else ts + 88
            if base + 8 <= len(data):
                width = round(be32(data, base) / 65536, 3)
                height = round(be32(data, base + 4) / 65536, 3)
        codec = None
        for ss, se in iso_find(data, trak_start, trak_end, b"stsd"):
            if ss + 16 <= len(data):
                fmt = data[ss + 12 : ss + 16]
                codec = CODEC_NAMES.get(fmt, fmt.decode("latin1", "replace"))
        tracks.append(
            {
                "handler": handler,
                "kind": {"vide": "video", "soun": "audio"}.get(
                    handler, "other"
                ),
                "codec": codec,
                "width": width,
                "height": height,
            }
        )

    return {
        "kind": "isobmff",
        "majorBrand": major,
        "compatibleBrands": compatible,
        "durationSec": round(duration / timescale, 4)
        if duration is not None and timescale
        else None,
        "tracks": tracks,
        "videoTracks": sum(1 for t in tracks if t["handler"] == "vide"),
        "audioTracks": sum(1 for t in tracks if t["handler"] == "soun"),
    }


# ---------------------------------------------------------------------------
# EBML (WebM / MKV)
# ---------------------------------------------------------------------------


def vint_length(data, pos):
    first = data[pos]
    mask = 0x80
    length = 1
    while length <= 8 and not (first & mask):
        mask >>= 1
        length += 1
    if length > 8:
        raise ValueError("Invalid EBML vint.")
    return length


def read_element_id(data, pos):
    length = vint_length(data, pos)
    value = int.from_bytes(data[pos : pos + length], "big")
    return value, pos + length


def read_element_size(data, pos):
    length = vint_length(data, pos)
    raw = int.from_bytes(data[pos : pos + length], "big")
    value = raw & ((1 << (7 * length)) - 1)
    return value, pos + length


def ebml_children(data, start, end):
    pos = start
    while pos < end:
        element_id, pos = read_element_id(data, pos)
        size, pos = read_element_size(data, pos)
        payload_end = pos + size
        if payload_end > end:
            raise ValueError("EBML child exceeds parent size.")
        yield element_id, pos, payload_end
        pos = payload_end


EBML_CONTAINERS = {
    0x1A45DFA3,  # EBML header
    0x18538067,  # Segment
    0x1549A966,  # Info
    0x1654AE6B,  # Tracks
    0xAE,  # TrackEntry
    0xE0,  # Video
    0xE1,  # Audio
    0x1254C367,  # Tags
}


def ebml_read_uint(data, start, end):
    return int.from_bytes(data[start:end], "big")


def ebml_read_float(data, start, end):
    if end - start == 4:
        return struct.unpack(">f", data[start:end])[0]
    if end - start == 8:
        return struct.unpack(">d", data[start:end])[0]
    raise ValueError("Unsupported EBML float size.")


def ebml_read_string(data, start, end):
    return data[start:end].decode("utf-8", "replace").rstrip("\x00")


def validate_ebml(data):
    if data[:4] != b"\x1a\x45\xdf\xa3":
        raise ValueError("Not an EBML file.")
    doc_type = None
    timecode_scale = 1_000_000
    duration = None
    tracks = []
    codec_id = None

    def walk(start, end, depth=0):
        nonlocal doc_type, timecode_scale, duration, codec_id
        if depth > 20:
            return
        for element_id, payload_start, payload_end in ebml_children(
            data, start, end
        ):
            if element_id == 0x4282:  # DocType
                doc_type = ebml_read_string(data, payload_start, payload_end)
            elif element_id == 0x2AD7B1:  # TimecodeScale
                timecode_scale = ebml_read_uint(data, payload_start, payload_end)
            elif element_id == 0x4489:  # Duration
                duration = ebml_read_float(data, payload_start, payload_end)
            elif element_id in EBML_CONTAINERS:
                if element_id == 0xAE:
                    if codec_id is not None or len(tracks) == 0:
                        pass
                    tracks.append(
                        {
                            "type": None,
                            "codec": None,
                            "width": None,
                            "height": None,
                            "channels": None,
                            "sampleRate": None,
                            "_entry": (payload_start, payload_end),
                        }
                    )
                walk(payload_start, payload_end, depth + 1)
            elif element_id == 0x83:  # TrackType
                if not tracks:
                    raise ValueError("TrackType outside TrackEntry.")
                tracks[-1]["type"] = ebml_read_uint(data, payload_start, payload_end)
            elif element_id == 0x86:  # CodecID
                if not tracks:
                    raise ValueError("CodecID outside TrackEntry.")
                tracks[-1]["codec"] = ebml_read_string(data, payload_start, payload_end)
            elif element_id == 0xB0:  # PixelWidth
                tracks[-1]["width"] = ebml_read_uint(data, payload_start, payload_end)
            elif element_id == 0xBA:  # PixelHeight
                tracks[-1]["height"] = ebml_read_uint(data, payload_start, payload_end)
            elif element_id == 0x9F:  # Channels
                tracks[-1]["channels"] = ebml_read_uint(
                    data, payload_start, payload_end
                )
            elif element_id == 0xB5:  # SamplingFrequency
                tracks[-1]["sampleRate"] = ebml_read_float(
                    data, payload_start, payload_end
                )

    walk(0, len(data))
    for track in tracks:
        track.pop("_entry", None)
        track["kind"] = {1: "video", 2: "audio"}.get(track["type"], "other")

    return {
        "kind": "ebml",
        "docType": doc_type,
        "durationSec": round(duration * timecode_scale / 1e9, 4)
        if duration is not None
        else None,
        "tracks": tracks,
        "videoTracks": sum(1 for t in tracks if t["kind"] == "video"),
        "audioTracks": sum(1 for t in tracks if t["kind"] == "audio"),
    }


# ---------------------------------------------------------------------------
# WAV / AIFF
# ---------------------------------------------------------------------------


def validate_wav(data):
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise ValueError("Not a WAV file.")
    fmt = None
    data_size = None
    data_start = -1
    pos = 12
    while pos + 8 <= len(data):
        chunk = data[pos : pos + 4]
        size = le32(data, pos + 4)
        body = pos + 8
        if chunk == b"fmt ":
            fmt = {
                "format": le16(data, body),
                "channels": le16(data, body + 2),
                "sampleRate": le32(data, body + 4),
                "bitsPerSample": le16(data, body + 14),
            }
        elif chunk == b"data":
            data_start = body
            data_size = min(size, len(data) - body)
            break
        pos = body + size + (size & 1)
    if fmt is None or data_size is None or data_start < 0:
        raise ValueError("WAV is missing fmt/data chunks.")
    duration = data_size / (fmt["channels"] * (fmt["bitsPerSample"] // 8)) / fmt[
        "sampleRate"
    ]
    rms = 0.0
    if fmt["bitsPerSample"] == 16 and data_size >= 2:
        count = 0
        total = 0.0
        pos = data_start
        step = fmt["channels"] * 2 * 16
        while pos + 1 < data_start + data_size:
            sample = struct.unpack("<h", data[pos : pos + 2])[0] / 32768.0
            total += sample * sample
            count += 1
            pos += step
        rms = (total / count) ** 0.5 if count else 0.0
    return {
        "kind": "wav",
        "format": fmt["format"],
        "channels": fmt["channels"],
        "sampleRate": fmt["sampleRate"],
        "bitsPerSample": fmt["bitsPerSample"],
        "dataBytes": data_size,
        "durationSec": round(duration, 4),
        "rms": round(rms, 6),
        "nonSilent": rms > 0.0005,
        "audioTracks": 1,
        "videoTracks": 0,
        "tracks": [
            {"kind": "audio", "codec": "pcm", "channels": fmt["channels"], "sampleRate": fmt["sampleRate"]}
        ],
    }


def read_ieee_extended(data, pos):
    exponent = be16(data, pos) & 0x7FFF
    mantissa = be64(data, pos + 2)
    if exponent == 0 and mantissa == 0:
        return 0.0
    sign = -1 if be16(data, pos) & 0x8000 else 1
    return sign * mantissa * 2.0 ** (exponent - 16383 - 63)


def validate_aiff(data):
    if data[:4] != b"FORM" or data[8:12] not in (b"AIFF", b"AIFC"):
        raise ValueError("Not an AIFF file.")
    channels = frames = bits = None
    sample_rate = None
    sound_bytes = None
    sound_start = -1
    pos = 12
    while pos + 8 <= len(data):
        chunk = data[pos : pos + 4]
        size = be32(data, pos + 4)
        body = pos + 8
        if chunk == b"COMM":
            channels = be16(data, body)
            frames = be32(data, body + 2)
            bits = be16(data, body + 6)
            sample_rate = read_ieee_extended(data, body + 8)
        elif chunk == b"SSND":
            sound_start = body + 8
            sound_bytes = min(size - 8, len(data) - sound_start)
            break
        pos = body + size + (size & 1)
    if (
        channels is None
        or frames is None
        or sample_rate is None
        or sound_start < 0
    ):
        raise ValueError("AIFF is missing COMM/SSND chunks.")
    expected = frames * channels * (bits // 8)
    if sound_bytes != expected:
        raise ValueError(
            f"AIFF SSND size mismatch: {sound_bytes} != {expected}."
        )
    rms = 0.0
    if bits == 16 and frames > 0:
        count = 0
        total = 0.0
        step = channels * 2 * 16
        for pos in range(sound_start, sound_start + expected, step):
            sample = struct.unpack(">h", data[pos : pos + 2])[0] / 32768.0
            total += sample * sample
            count += 1
        rms = (total / count) ** 0.5 if count else 0.0
    return {
        "kind": "aiff",
        "channels": channels,
        "sampleRate": round(sample_rate, 3),
        "bitsPerSample": bits,
        "frames": frames,
        "soundBytes": sound_bytes,
        "durationSec": round(frames / sample_rate, 4),
        "rms": round(rms, 6),
        "nonSilent": rms > 0.0005,
        "audioTracks": 1,
        "videoTracks": 0,
        "tracks": [
            {"kind": "audio", "codec": "pcm", "channels": channels, "sampleRate": round(sample_rate, 3)}
        ],
    }


# ---------------------------------------------------------------------------
# MP3 / FLAC / OGG
# ---------------------------------------------------------------------------

MP3_BITRATES = {
    (1, 1): [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    (1, 2): [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    (1, 3): [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    (2, 1): [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    (2, 2): [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    (2, 3): [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
MP3_RATES = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def validate_mp3(data):
    pos = 0
    if data[:3] == b"ID3" and len(data) >= 10:
        size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        pos = 10 + size
    while pos + 4 <= len(data) and data[pos] != 0xFF:
        pos += 1
    if pos + 4 > len(data) or (data[pos + 1] & 0xE0) != 0xE0:
        raise ValueError("MP3 frame sync not found.")
    header = int.from_bytes(data[pos : pos + 4], "big")
    version_bits = (header >> 19) & 0x3
    layer_bits = (header >> 17) & 0x3
    bitrate_index = (header >> 12) & 0xF
    rate_index = (header >> 10) & 0x3
    channel_mode = (header >> 6) & 0x3
    if version_bits == 1 or layer_bits == 0 or rate_index == 3 or bitrate_index in (0, 15):
        raise ValueError("Invalid MP3 frame header.")
    version_group = 1 if version_bits == 3 else 2
    layer_group = 4 - layer_bits  # 1=Layer I, 2=Layer II, 3=Layer III
    bitrate = MP3_BITRATES[(version_group, layer_group)][bitrate_index] * 1000
    sample_rate = MP3_RATES[version_bits][rate_index]
    channels = 1 if channel_mode == 3 else 2
    duration = None
    side_info = 17 if channels == 1 else 32
    if layer_bits == 1:
        xing = pos + 4 + side_info
        if data[xing : xing + 4] in (b"Xing", b"Info") and xing + 8 <= len(data):
            frames = be32(data, xing + 4)
            duration = frames * 1152 / sample_rate
    if duration is None:
        duration = len(data) * 8 / bitrate
    return {
        "kind": "mp3",
        "sampleRate": sample_rate,
        "channels": channels,
        "bitrate": bitrate,
        "durationSec": round(duration, 4),
        "audioTracks": 1,
        "videoTracks": 0,
        "tracks": [
            {"kind": "audio", "codec": "mp3", "channels": channels, "sampleRate": sample_rate}
        ],
    }


def validate_flac(data):
    if data[:4] != b"fLaC":
        raise ValueError("Not a FLAC file.")
    pos = 4
    stream_info = None
    while pos + 4 <= len(data):
        header = data[pos]
        last = header & 0x80
        block_type = header & 0x7F
        length = int.from_bytes(data[pos + 1 : pos + 4], "big")
        body = pos + 4
        if block_type == 0 and length >= 34:
            stream_info = data[body : body + 34]
        pos = body + length
        if last:
            break
    if stream_info is None:
        raise ValueError("FLAC is missing STREAMINFO.")
    packed = int.from_bytes(stream_info[10:18], "big")
    sample_rate = (packed >> 44) & 0xFFFFF
    channels = ((packed >> 41) & 0x7) + 1
    bits = ((packed >> 36) & 0x1F) + 1
    total_samples = packed & ((1 << 36) - 1)
    return {
        "kind": "flac",
        "sampleRate": sample_rate,
        "channels": channels,
        "bitsPerSample": bits,
        "totalSamples": total_samples,
        "durationSec": round(total_samples / sample_rate, 4) if sample_rate else None,
        "audioTracks": 1,
        "videoTracks": 0,
        "tracks": [
            {"kind": "audio", "codec": "flac", "channels": channels, "sampleRate": sample_rate}
        ],
    }


def validate_ogg(data):
    if data[:4] != b"OggS":
        raise ValueError("Not an OGG file.")
    pos = 0
    first_packet = None
    last_granule = 0
    pages = 0
    while pos + 27 <= len(data):
        if data[pos : pos + 4] != b"OggS":
            raise ValueError("OGG page sync lost.")
        granule = struct.unpack("<q", data[pos + 6 : pos + 14])[0]
        segments = data[pos + 26]
        table = data[pos + 27 : pos + 27 + segments]
        payload_start = pos + 27 + segments
        payload_end = payload_start + sum(table)
        if payload_end > len(data):
            raise ValueError("OGG page payload truncated.")
        if first_packet is None and table and table[0] > 0:
            first_packet = data[payload_start : payload_start + table[0]]
        if granule > 0:
            last_granule = granule
        pages += 1
        pos = payload_end
    codec = None
    sample_rate = None
    channels = None
    pre_skip = 0
    if first_packet and first_packet.startswith(b"OpusHead"):
        codec = "opus"
        channels = first_packet[9]
        pre_skip = le16(first_packet, 10)
        sample_rate = 48000
    elif first_packet and first_packet[1:7] == b"vorbis":
        codec = "vorbis"
        channels = first_packet[11]
        sample_rate = le32(first_packet, 12)
    duration = None
    if sample_rate and last_granule > 0:
        duration = (last_granule - pre_skip) / sample_rate
    return {
        "kind": "ogg",
        "codec": codec,
        "channels": channels,
        "sampleRate": sample_rate,
        "pages": pages,
        "durationSec": round(duration, 4) if duration else None,
        "audioTracks": 1,
        "videoTracks": 0,
        "tracks": [{"kind": "audio", "codec": codec, "channels": channels, "sampleRate": sample_rate}],
    }


def detect_and_validate(data):
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return validate_wav(data)
    if data[:4] == b"FORM" and data[8:12] in (b"AIFF", b"AIFC"):
        return validate_aiff(data)
    if data[:4] == b"fLaC":
        return validate_flac(data)
    if data[:4] == b"OggS":
        return validate_ogg(data)
    if data[:3] == b"ID3" or (len(data) > 1 and data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):
        return validate_mp3(data)
    if len(data) >= 12 and data[4:8] == b"ftyp":
        return validate_isobmff(data)
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return validate_ebml(data)
    raise ValueError("Unrecognized media container.")


def main():
    path = sys.argv[1]
    with open(path, "rb") as fh:
        data = fh.read()
    result = detect_and_validate(data)
    result["bytes"] = len(data)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
