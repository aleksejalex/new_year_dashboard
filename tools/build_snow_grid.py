"""Makes static/data/snowgrid.json: points on land, north of 36 degrees, where the server asks whether it is snowing.
Each entry is [latitude, longitude, width of its cell in degrees]. Few points, because the free weather service counts every one."""
import json, math, os
data = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static", "data")
rings = [[(r[i] / 50, r[i + 1] / 50) for i in range(0, len(r), 2)] for s in json.load(open(f"{data}/map.json"))["shapes"] for r in s["r"]]


def land(x, y):
    n = 0
    for r in rings:
        if min(p[0] for p in r) <= x <= max(p[0] for p in r):
            n += sum((a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(r, r[1:] + r[:1]))
    return n % 2


out = []
for lat in range(38, 72, 5):
    n = round(360 / (5.6 / math.cos(math.radians(lat))))
    for k in range(n):
        lon = -180 + (k + .5) * 360 / n
        if land(lon, lat):
            out.append([lat, round(lon, 1), round(360 / n, 1)])
json.dump(out, open(f"{data}/snowgrid.json", "w"), separators=(",", ":"))
print(len(out), "points")
