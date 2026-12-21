"""Vibration Buttometer, 8-bit logo: a 32x32 icon (a tach-style dial with the
needle in the red and a spectrum with one tall spike) and a banner with the
name in a 5x7 pixel font. Writes SVG (one rect per run of pixels) and PNG, and the
app's own icon into its Android project.
"""
import math
import os

from PIL import Image

OUT = os.path.dirname(os.path.abspath(__file__))
ANDROID = os.path.join(OUT, "..", "app", "android", "app", "src", "main", "res", "drawable")

BG = (26, 28, 44)
RIM = (51, 60, 87)
FACE = (37, 44, 78)
GREEN = (56, 183, 100)
YELLOW = (255, 205, 117)
RED = (239, 125, 87)
NEEDLE = (177, 62, 83)
WHITE = (244, 244, 244)
CYAN = (115, 239, 247)
GRAY = (148, 176, 194)

FONT = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
}


def grid(w, h, fill=None):
    return [[fill for _ in range(w)] for _ in range(h)]


def put(g, x, y, c):
    if 0 <= y < len(g) and 0 <= x < len(g[0]):
        g[y][x] = c


def line(g, x0, y0, x1, y1, c):
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        put(g, x0, y0, c)
        if (x0, y0) == (x1, y1):
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


def icon():
    n = 32
    g = grid(n, n, BG)
    # rounded corners and a one-pixel rim
    for y in range(n):
        for x in range(n):
            edge = min(x, y, n - 1 - x, n - 1 - y)
            corner = min(x, n - 1 - x) + min(y, n - 1 - y)
            if corner < 2:
                g[y][x] = None
            elif edge == 0 or corner == 2:
                g[y][x] = RIM
    cx, cy = 15.5, 18.5
    # dial face and the arc, green to yellow to red from left to right
    for y in range(n):
        for x in range(n):
            dx, dy = x + 0.5 - cx - 0.5, y + 0.5 - cy - 0.5
            d = math.hypot(dx, dy)
            if dy > 0.5:
                continue
            ang = math.degrees(math.atan2(-dy, dx))  # 180 left, 0 right
            if ang < 0:  # the bottom row of the arc, just under the center line
                ang = 180.0 if dx < 0 else 0.0
            if d < 9.3:
                g[y][x] = FACE
            elif d <= 11.6:
                g[y][x] = GREEN if ang > 115 else YELLOW if ang > 60 else RED
    # ticks
    for a in (180, 150, 120, 90, 60, 30, 0):
        r = math.radians(a)
        put(g, int(round(cx + 7.6 * math.cos(r))), int(round(cy - 7.6 * math.sin(r))), WHITE)
    # needle in the red, and the hub
    r = math.radians(38)
    line(g, 16, 18, int(round(16 + 8 * math.cos(r))), int(round(18 - 8 * math.sin(r))), NEEDLE)
    line(g, 15, 18, int(round(15 + 8 * math.cos(r))), int(round(18 - 8 * math.sin(r))), NEEDLE)
    for x, y in ((15, 18), (16, 18), (15, 19), (16, 19)):
        put(g, x, y, WHITE)
    # spectrum: a low floor of green, one tall red spike
    for x in range(5, 27):
        put(g, x, 28, RIM)
    heights = {6: 1, 7: 2, 8: 1, 10: 3, 11: 1, 13: 2, 14: 1, 16: 1, 17: 2, 19: 6, 21: 1, 22: 2, 24: 1, 25: 1}
    for x, h in heights.items():
        for k in range(h):
            put(g, x, 27 - k, RED if x == 19 else GREEN)
    # shake marks either side of the dial
    for x, y in ((4, 9), (3, 10), (3, 11), (3, 12), (4, 13), (27, 9), (28, 10), (28, 11), (28, 12), (27, 13)):
        put(g, x, y, CYAN)
    return g


def text(g, s, x0, y0, scale, c, shadow=None, gap=1):
    x = x0
    for ch in s:
        rows = FONT[ch]
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit == "1":
                    for sy in range(scale):
                        for sx in range(scale):
                            if shadow:
                                put(g, x + rx * scale + sx + 1, y0 + ry * scale + sy + 1, shadow)
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit == "1":
                    for sy in range(scale):
                        for sx in range(scale):
                            put(g, x + rx * scale + sx, y0 + ry * scale + sy, c)
        x += 5 * scale + gap * scale


def banner():
    w, h = 162, 34
    g = grid(w, h, BG)
    ic = icon()
    for y in range(32):
        for x in range(32):
            if ic[y][x] is not None:
                g[y + 1][x + 1] = ic[y][x]
    text(g, "VIBRATION", 39, 5, 1, YELLOW, gap=2)
    text(g, "BUTTOMETER", 39, 15, 2, WHITE, shadow=RIM)
    return g


def save(g, name, scale):
    h, w = len(g), len(g[0])
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for y in range(h):
        for x in range(w):
            if g[y][x] is not None:
                img.putpixel((x, y), g[y][x] + (255,))
    img.resize((w * scale, h * scale), Image.NEAREST).save(os.path.join(OUT, name + ".png"))
    rects = []
    for y in range(h):
        x = 0
        while x < w:
            c = g[y][x]
            if c is None:
                x += 1
                continue
            x1 = x
            while x1 < w and g[y][x1] == c:
                x1 += 1
            rects.append(f'<rect x="{x}" y="{y}" width="{x1 - x}" height="1" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"/>')
            x = x1
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w * scale}" height="{h * scale}" '
           f'shape-rendering="crispEdges">\n' + "\n".join(rects) + "\n</svg>\n")
    with open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8", newline="\n") as f:
        f.write(svg)


def android():
    """The app's icon as Android takes it, a drawing over a ground it cuts to any shape, and a one-color drawing for a
    home screen that tints its icons. The icon's frame and ground are left out: the ground is the color in
    res/values/ic_launcher_background.xml. A pixel here is 2 dp of the 108, so it is sharp at every density, and all of
    it lies in the 66 dp circle that no shape cuts into.
    """
    g = icon()
    n = len(g)
    # the frame, by where it is, since the spectrum's floor has its color
    drawn = {
        (x, y): g[y][x]
        for y in range(3, n - 3)
        for x in range(3, n - 3)
        if g[y][x] not in (None, BG)
    }
    xs, ys = [x for x, _ in drawn], [y for _, y in drawn]
    left = (54 - (min(xs) + max(xs) + 1)) // 2
    top = (54 - (min(ys) + max(ys) + 1)) // 2
    hub = {(15, 18), (16, 18), (15, 19), (16, 19)}
    one = {at: WHITE for at, c in drawn.items() if c != FACE and (c != WHITE or at in hub)}

    def write(name, cells):
        paths = []
        for c in dict.fromkeys(cells.values()):
            runs = []
            for y in range(n):
                x = 0
                while x < n:
                    x1 = x
                    while cells.get((x1, y)) == c:
                        x1 += 1
                    if x1 > x:
                        runs.append(f"M{x + left},{y + top}h{x1 - x}v1h-{x1 - x}z")
                    x = max(x1, x + 1)
            paths.append(f'    <path android:fillColor="#{c[0]:02X}{c[1]:02X}{c[2]:02X}" android:pathData="{"".join(runs)}" />')
        xml = (
            '<?xml version="1.0" encoding="utf-8"?>\n<!-- Drawn by logo/logo.py: change it there. -->\n'
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp"'
            ' android:viewportWidth="54" android:viewportHeight="54">\n' + "\n".join(paths) + "\n</vector>\n"
        )
        with open(os.path.join(ANDROID, name + ".xml"), "w", encoding="utf-8", newline="\n") as f:
            f.write(xml)

    write("ic_launcher_foreground", drawn)
    write("ic_launcher_monochrome", one)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    save(icon(), "icon", 16)
    save(banner(), "banner", 6)
    android()
    print("written:", sorted(os.listdir(OUT)))
