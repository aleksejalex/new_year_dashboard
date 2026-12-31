#!/usr/bin/env python3
"""Shows the dashboard's address in the local network as a QR code in the terminal. Standard library only.

usage: python qr.py [port]
Makes small QR codes only: byte mode, error correction L, versions 1 to 5 (up to 106 letters), which is plenty for an address."""
import socket, sys

DATA, ECC = (19, 34, 55, 80, 108), (7, 10, 15, 20, 26)      # code words per version, all in a single block


def ecc(data, n):
    """Reed-Solomon check words over GF(256)."""
    exp, log, x = [0] * 512, [0] * 256, 1
    for i in range(255):
        exp[i] = exp[i + 255] = x
        log[x] = i
        x = x << 1 ^ (0x11D if x & 0x80 else 0)
    gen = [1]
    for i in range(n):
        gen = [a ^ b for a, b in zip([exp[log[g] + i] if g else 0 for g in gen] + [0], [0] + gen)]
    gen = gen[::-1]                                            # highest power first
    rest = list(data) + [0] * n
    for i in range(len(data)):
        if rest[i]:
            for j, g in enumerate(gen):
                if g:
                    rest[i + j] ^= exp[log[rest[i]] + log[g]] if j else 0
            rest[i] = 0
    return rest[-n:]


def matrix(text):
    """The code as rows of True (dark) and False."""
    raw = text.encode()
    v = next(i for i, d in enumerate(DATA) if len(raw) + 2 <= d)
    bits = "0100" + format(len(raw), "08b") + "".join(format(b, "08b") for b in raw) + "0000"
    bits += "0" * (-len(bits) % 8)
    words = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]
    words += [(0xEC, 0x11)[i % 2] for i in range(DATA[v] - len(words))]
    stream = "".join(format(w, "08b") for w in words + ecc(words, ECC[v])) + "0" * 7
    n = 21 + 4 * v
    m = [[None] * n for _ in range(n)]
    for r0, c0 in ((0, 0), (0, n - 7), (n - 7, 0)):            # the three big corner squares with their white edge
        for r in range(-1, 8):
            for c in range(-1, 8):
                if 0 <= r0 + r < n and 0 <= c0 + c < n:
                    m[r0 + r][c0 + c] = 0 <= r <= 6 and 0 <= c <= 6 and (r in (0, 6) or c in (0, 6) or 2 <= r <= 4 and 2 <= c <= 4)
    if v:                                                      # the small square
        for r in range(-2, 3):
            for c in range(-2, 3):
                m[n - 7 + r][n - 7 + c] = max(abs(r), abs(c)) != 1
    for i in range(8, n - 8):
        m[6][i] = m[i][6] = i % 2 == 0
    fmt = 0b01000 << 10                                        # level L, mask 0
    rem = fmt
    for i in range(14, 9, -1):
        if rem >> i & 1:
            rem ^= 0b10100110111 << i - 10
    fmt = (fmt | rem) ^ 0b101010000010010
    for i in range(15):
        bit = bool(fmt >> i & 1)
        r = i if i < 6 else i + 1 if i < 8 else n - 15 + i
        c = n - 1 - i if i < 8 else 7 if i == 8 else 14 - i
        m[r][8] = m[8][c] = bit
    m[n - 8][8] = True
    k, up = 0, True
    for c in range(n - 1, 0, -2):
        c -= c <= 6
        for r in range(n - 1, -1, -1) if up else range(n):
            for cc in (c, c - 1):
                if m[r][cc] is None:
                    m[r][cc] = (stream[k] == "1") != ((r + cc) % 2 == 0)
                    k += 1
        up = not up
    return m


def draw(m, edge=2):
    """Two rows per line of text. Colours are set, so it can be scanned from dark and light terminals."""
    n = len(m) + 2 * edge
    g = [[False] * n for _ in range(edge)] + [[False] * edge + r + [False] * edge for r in m] + [[False] * n for _ in range(edge + 1)]
    return "\n".join("    \033[30;107m" + "".join(" ▄▀█"[2 * a + b] for a, b in zip(g[i], g[i + 1])) + "\033[0m" for i in range(0, n, 2))


def address():
    """This computer's address in the local network, or None. Nothing is sent: a UDP socket only picks the route."""
    for target in ("192.0.2.1", "10.255.255.255", "192.168.255.255"):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            try:
                s.connect((target, 9))
                ip = s.getsockname()[0]
            except OSError:
                continue
        if not ip.startswith(("127.", "0.")):
            return ip
    return None


def main():
    port, ip = sys.argv[1] if len(sys.argv) > 1 else "2027", address()
    if not ip:
        print("  No local network, so there is no address for phones.")
        return
    url = f"http://{ip}:{port}"
    try:
        code = draw(matrix(url))
        code.encode(sys.stdout.encoding or "ascii")
        print("\n  Phones and tablets in the same network: scan this, or type the address\n\n" + code)
    except UnicodeEncodeError:                                  # a terminal without block characters
        print("\n  Phones and tablets in the same network:")
    print(f"\n      {url}\n\n  They can watch and pick their own language, but not change this screen.")


if __name__ == "__main__":
    main()
