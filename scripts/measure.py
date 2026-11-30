#!/usr/bin/env python3
"""상세페이지 블록 픽셀 측정기.

눈대중을 없애기 위한 도구. 잉크 박스·여백·색·사진 비율을 실측한다.

사용법
  python3 measure.py ref.png                    # 기본 측정
  python3 measure.py ref.png --target-width 610 # 목표 캔버스로 환산
  python3 measure.py page.png --segment         # 블록 경계 추정
  python3 measure.py page.png --colors          # 색 분포만
  python3 measure.py page.png --split refs/     # 경계에서 잘라 refs/ref-NN.png 로 저장
  python3 measure.py page.png --split refs/ --cuts 1410,2260   # 자를 위치 직접 지정

의존성: pillow
"""
import argparse, sys
from collections import Counter

try:
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
except ImportError:
    sys.exit("pillow 가 필요하다:  pip install pillow\n"
             "막히면:  python3 -m venv .venv && ./.venv/bin/pip install pillow")


def hexs(c):
    return "#%02X%02X%02X" % c


def load(path):
    im = Image.open(path).convert("RGB")
    return im, im.size[0], im.size[1], im.load()


def bands(px, W, y0, y1, test, minc=3):
    out, cur = [], None
    for y in range(y0, y1):
        c = sum(1 for x in range(W) if test(px[x, y]))
        if c >= minc:
            cur = [y, y] if cur is None else [cur[0], y]
        else:
            if cur:
                out.append(tuple(cur))
                cur = None
    if cur:
        out.append(tuple(cur))
    return out


def xext(px, W, a, b, test):
    xs = [x for x in range(W) for y in range(a, b + 1) if test(px[x, y])]
    return (min(xs), max(xs)) if xs else None


def char_runs(px, W, a, b, test, gap=3):
    """글자별 열 런. 인접 런의 시작 간 거리가 글자 pitch(advance)."""
    cols = [x for x in range(W) if any(test(px[x, y]) for y in range(a, b + 1))]
    runs, cur = [], None
    for x in cols:
        if cur is None:
            cur = [x, x]
        elif x - cur[1] <= gap:
            cur[1] = x
        else:
            runs.append(tuple(cur)); cur = [x, x]
    if cur:
        runs.append(tuple(cur))
    return runs


def bg_color(px, W, H):
    c = Counter()
    for y in list(range(0, 6)) + list(range(H - 6, H)):
        for x in range(0, W, 3):
            c[px[x, y]] += 1
    return c.most_common(1)[0][0]


def row_info(px, W, y, step=4):
    """행이 단색이면 (True, 대표색). 표본 95% 이상이 대표색 ±10 안이면 단색."""
    xs = range(0, W, step)
    cs = sorted(px[x, y] for x in xs)
    med = cs[len(cs) // 2]
    ok = sum(1 for c in cs if max(abs(a - b) for a, b in zip(c, med)) < 10)
    return ok >= len(cs) * 0.95, med


def find_cuts(px, W, H, k, min_gap, manual):
    """자를 위치(원본 px)를 정한다.
    - 배경색 전환: 연속한 단색 행의 색이 크게 바뀌는 곳 (다크↔라이트 블록 경계)
    - 두꺼운 단색 띠: min_gap(목표 캔버스 px) 이상이면 띠 한가운데
    - manual 이 있으면 그것만 쓴다"""
    info = [row_info(px, W, y) for y in range(H)]
    runs, cur = [], None
    for y, (flat, col) in enumerate(info):
        if flat and cur and max(abs(a - b) for a, b in zip(col, cur[2])) < 12 and y == cur[1] + 1:
            cur[1] = y
        else:
            if cur:
                runs.append(tuple(cur))
            cur = [y, y, col] if flat else None
    if cur:
        runs.append(tuple(cur))
    runs = [r for r in runs if r[1] - r[0] >= 3]
    if manual:
        return sorted(int(c) for c in manual), runs
    cuts = []
    for i, (a, b, col) in enumerate(runs):
        if i and runs[i - 1][1] + 1 == a and max(abs(x - y) for x, y in zip(col, runs[i - 1][2])) > 30:
            cuts.append(a)                      # 배경색이 바로 바뀌는 지점
        elif (b - a + 1) * k >= min_gap and 0 < a and b < H - 1:
            cuts.append((a + b) // 2)           # 두꺼운 여백 한가운데
    return cuts, runs


def split(im, cuts, out_dir, min_h):
    """cuts 위치로 잘라 ref-01.png … 로 저장. min_h 보다 짧은 조각은 앞 조각에 붙인다."""
    import os
    os.makedirs(out_dir, exist_ok=True)
    W, H = im.size
    edges = [0] + [c for c in cuts if 0 < c < H] + [H]
    parts = []
    for a, b in zip(edges, edges[1:]):
        if parts and (b - a) < min_h:
            parts[-1] = (parts[-1][0], b)
        else:
            parts.append((a, b))
    if len(parts) > 1 and parts[0][1] - parts[0][0] < min_h:
        parts[1] = (0, parts[1][1]); parts.pop(0)
    for i, (a, b) in enumerate(parts, 1):
        f = os.path.join(out_dir, f"ref-{i:02d}.png")
        im.crop((0, a, W, b)).save(f)
        print(f"   저장 {f}  y {a}-{b}  높이 {b-a}")


def sheet(im, cuts, out, col_h=1600, thumb_w=260):
    """페이지 축소판에 자를 위치 후보를 빨간 선 + 원본 y 로 표시해 한 장으로 저장.
    Claude 가 이 한 장을 보고 진짜 블록 경계만 골라 --cuts 로 다시 자른다."""
    from PIL import ImageDraw
    W, H = im.size
    r = thumb_w / W
    th = im.resize((thumb_w, max(1, round(H * r))))
    dr = ImageDraw.Draw(th)
    for c in cuts:
        y = round(c * r)
        dr.line([(0, y), (thumb_w, y)], fill=(255, 0, 0), width=2)
        dr.rectangle([0, y - 12, 54, y], fill=(255, 0, 0))
        dr.text((3, y - 12), str(c), fill=(255, 255, 255))
    cols = max(1, -(-th.height // col_h))
    S = Image.new("RGB", (cols * (thumb_w + 16), min(col_h, th.height)), "white")
    for i in range(cols):
        S.paste(th.crop((0, i * col_h, thumb_w, min(th.height, (i + 1) * col_h))), (i * (thumb_w + 16), 0))
    S.save(out, quality=85)
    print(f"   경계 후보 시트 {out}  (축소 {r:.3f}배, {cols}열)")


def measure(path, target_w=None, show_colors=False, segment=False, split_dir=None, min_gap=60, min_h=200, manual_cuts=None, sheet_path=None):
    im, W, H, px = load(path)
    k = (target_w / W) if target_w else 1.0
    unit = f"(→{target_w}px 환산)" if target_w else "(원본 px)"
    print(f"== {path}")
    print(f"   원본 {W} x {H}" + (f"   배율 k = {k:.4f}   환산 {target_w} x {round(H*k)}" if target_w else ""))

    bg = bg_color(px, W, H)
    dark_bg = sum(bg) < 330
    print(f"   배경색 {hexs(bg)}  ({'다크' if dark_bg else '라이트'})")

    if show_colors:
        c = Counter()
        for y in range(0, H, 4):
            for x in range(0, W, 4):
                c[tuple(v // 8 * 8 for v in px[x, y])] += 1
        print("\n-- 색 분포 상위 8 --")
        for col, n in c.most_common(8):
            print(f"   {hexs(col)}  {n:>7}  {n*100/sum(c.values()):.1f}%")
        return

    if segment or split_dir or sheet_path:
        cuts, rows = find_cuts(px, W, H, k, min_gap, manual_cuts)
        print()
        print("-- 블록 경계 후보 --")
        print("   (배경색이 바뀌는 지점 = 강한 경계, 단색 띠 = 여백 후보. 블록 안 여백도 잡히므로 PNG를 보고 고른다)")
        for a, b, col in rows:
            print(f"   단색 띠 y {a*k:7.1f}-{b*k:7.1f}  두께 {(b-a+1)*k:6.1f}  색 {hexs(col)}")
        print()
        print(f"   자를 위치 (원본 px): {', '.join(str(c) for c in cuts) or '없음'}")
        if sheet_path:
            sheet(im, cuts, sheet_path)
        if split_dir:
            split(im, cuts, split_dir, min_h)
        return

    # 텍스트: 배경과 반대 극성
    ink = (lambda c: min(c) > 215) if dark_bg else (lambda c: max(c) < 110)
    print(f"\n-- 잉크 밴드 ({'밝은 글자' if dark_bg else '어두운 글자'}) {unit} --")
    bs = bands(px, W, 0, H, ink, minc=4)
    prev_top = None
    for a, b in bs:
        e = xext(px, W, a, b, ink)
        if not e:
            continue
        runs = char_runs(px, W, a, b, ink)
        pitch = None
        if len(runs) >= 3:
            starts = [r[0] for r in runs]
            gaps = [starts[i + 1] - starts[i] for i in range(len(starts) - 1)]
            gaps = [g for g in gaps if g > 3]
            if gaps:
                gaps.sort()
                pitch = gaps[len(gaps) // 2]
        h = (b - a + 1) * k
        line = (f"   y {a*k:7.1f}-{b*k:7.1f}  잉크높이 {h:6.1f}"
                f"  x {e[0]*k:6.1f}-{e[1]*k:6.1f}  폭 {(e[1]-e[0]+1)*k:6.1f}"
                f"  중심 {(e[0]+e[1])*k/2:6.1f}")
        if pitch:
            line += f"  pitch {pitch*k:5.1f}  잉크/pitch {h/(pitch*k):.3f}"
        print(line)
        if prev_top is not None:
            print(f"        └ 앞 밴드와 행 pitch {(a-prev_top)*k:.1f}")
        prev_top = a

    print("\n   잉크/pitch 해석:  ~0.72 일반 고딕   0.95+ 헤비 스퀘어 고딕")
    print(f"   캔버스 중심 {W*k/2:.1f}  (중심값이 이와 ±5 안이면 가운데 정렬)")


def main():
    ap = argparse.ArgumentParser(description="상세페이지 블록 픽셀 측정")
    ap.add_argument("image")
    ap.add_argument("--target-width", type=int, default=None, help="목표 캔버스 폭으로 환산 (예: 610)")
    ap.add_argument("--colors", action="store_true", help="색 분포만 출력")
    ap.add_argument("--segment", action="store_true", help="블록 경계 추정")
    ap.add_argument("--split", metavar="DIR", help="경계에서 잘라 DIR/ref-NN.png 로 저장")
    ap.add_argument("--min-gap", type=int, default=60, help="여백 띠를 경계로 볼 최소 두께 (목표 캔버스 px, 기본 60)")
    ap.add_argument("--min-h", type=int, default=200, help="이보다 짧은 조각은 앞 조각에 붙임 (원본 px)")
    ap.add_argument("--sheet", metavar="JPG", help="경계 후보를 표시한 축소 시트 저장 (눈으로 고를 때)")
    ap.add_argument("--cuts", help="자를 위치를 직접 지정 (원본 px, 쉼표 구분). 주면 자동 추정 대신 이것만 쓴다")
    a = ap.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    measure(a.image, a.target_width, a.colors, a.segment, a.split, a.min_gap, a.min_h,
            a.cuts.split(",") if a.cuts else None, a.sheet)


if __name__ == "__main__":
    main()
