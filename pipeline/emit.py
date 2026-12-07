#!/usr/bin/env python
# Formats pipeline results as one JSON line for the backend (Python 2.6 compatible).
#
#   emit.py stage <name> <status> <duration_ms> <rows_in> <rows_out> <notes_file> <before_tsv> <after_tsv>
#       -> @@STAGE {"name": ..., "sampleBefore": [...], ...}
#   emit.py analytics <hive_output>
#       -> @@ANALYTICS {"funnel": [...], "topBrands": [...], ...}
#
# TSV files have a header line; rows keep the column order of the header.
import sys
import json


def obj(pairs):
    # json object that keeps key order (no OrderedDict in Python 2.6)
    return "{" + ", ".join([json.dumps(k) + ": " + json.dumps(v) for k, v in pairs]) + "}"


def read_lines(path):
    try:
        f = open(path)
    except IOError:
        return []
    try:
        return [l.rstrip("\r\n") for l in f if l.strip()]
    finally:
        f.close()


def tsv(path):
    lines = read_lines(path)
    if len(lines) < 2:
        return "[]"
    head = lines[0].split("\t")
    rows = []
    for line in lines[1:]:
        vals = line.split("\t")
        vals += [""] * (len(head) - len(vals))
        rows.append(obj(zip(head, vals)))
    return "[" + ", ".join(rows) + "]"


def num(s):
    try:
        if "." in s or "E" in s:
            return round(float(s), 2)
        return int(s)
    except (ValueError, TypeError):
        return 0


def stage(args):
    name, status, dur, rows_in, rows_out, notes, before, after = args
    out = "{" + ", ".join([
        '"name": ' + json.dumps(name),
        '"status": ' + json.dumps(status),
        '"durationMs": ' + str(num(dur)),
        '"rowsIn": ' + str(num(rows_in)),
        '"rowsOut": ' + str(num(rows_out)),
        '"notes": ' + json.dumps(read_lines(notes)),
        '"sampleBefore": ' + tsv(before),
        '"sampleAfter": ' + tsv(after),
    ]) + "}"
    print("@@STAGE " + out)


def analytics(path):
    res = {"funnel": [], "topBrands": [], "peakHours": [], "categories": [],
           "totalEvents": 0, "days": 0, "sessions": 0, "purchasedSessions": 0}
    for line in read_lines(path):
        f = line.split("\t")
        tag = f[0]
        if tag == "TOTAL" and len(f) >= 3:
            res["totalEvents"], res["days"] = num(f[1]), num(f[2])
        elif tag == "SESSIONS" and len(f) >= 3:
            res["sessions"], res["purchasedSessions"] = num(f[1]), num(f[2])
        elif tag == "FUNNEL" and len(f) >= 4:
            res["funnel"].append({"eventType": f[1], "sessions": num(f[2]), "events": num(f[3])})
        elif tag == "BRAND" and len(f) >= 4:
            res["topBrands"].append({"brand": f[1], "purchases": num(f[2]), "revenue": num(f[3])})
        elif tag == "HOUR" and len(f) >= 4:
            res["peakHours"].append({"hour": num(f[1]), "views": num(f[2]), "purchases": num(f[3])})
        elif tag == "CATEGORY" and len(f) >= 6:
            res["categories"].append({"category": f[1], "views": num(f[2]), "carts": num(f[3]),
                                      "purchases": num(f[4]), "revenue": num(f[5])})
    res["topBrands"].sort(key=lambda r: -r["revenue"])
    res["peakHours"].sort(key=lambda r: r["hour"])
    res["categories"].sort(key=lambda r: -r["views"])
    print("@@ANALYTICS " + json.dumps(res))


if __name__ == "__main__":
    if sys.argv[1] == "stage":
        stage(sys.argv[2:10])
    elif sys.argv[1] == "analytics":
        analytics(sys.argv[2])
