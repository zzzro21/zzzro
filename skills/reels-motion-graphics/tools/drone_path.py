#!/usr/bin/env python3
"""사진 한 장 → 드론 영상: 비행 경로 그리기 + AI 영상 명령어 + 후처리.

설명서: references/photo-to-drone.md

  # 1) 사진에 빨간 비행선 긋고 명령어 만들기 (사진은 9:16 으로 자동 크롭)
  python3 drone_path.py draw 사진.jpg --course door --out 작업폴더
  #    코스: door / dive / water / food / pullback / orbit
  #    선 위치를 바꾸려면 --points "0.5,0.92 0.5,0.6 0.5,0.35" (가로,세로 비율 0~1, 가까운 곳 → 먼 곳 순서)
  #    → 작업폴더/path.jpg (AI 도구에 올릴 사진), prompt.txt (붙여넣을 명령어), preview.jpg (확인용)

  # 2) AI 도구가 만든 영상 다듬기
  python3 drone_path.py fix 결과.mp4 --out 최종.mp4 --trim-start 0.5 --cut 3.2-3.9 --label
  #    --trim-start : 앞부분에 빨간 선이 보이면 잘라내기
  #    --cut a-b    : 장면이 겹치는 구간 잘라내고 이어붙이기 (여러 번 가능)
  #    --label      : 오른쪽 위에 'AI 생성 영상' 표시
"""
import argparse, json, math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

# 코스별 기본 경로 (가로, 세로 비율). 첫 점 = 카메라 출발(가까운 곳, 굵게) → 마지막 점 = 도착(먼 곳, 가늘게)
# dive 만 반대: 하늘(먼 곳)에서 가늘게 시작해 아래로 굵어진다.
COURSES = {
    "door": dict(name="문 뚫고 들어가기", fit="카페·식당",
        points=[(0.50, 0.93), (0.50, 0.74), (0.50, 0.56), (0.52, 0.42)], thin_to_thick=False,
        motion="The camera starts low just above the ground in front of the entrance, glides forward through the exact center of the door, continues through the interior past the tables, and exits out the far side of the room.",
        keep="Keep the storefront, door, signage and interior layout exactly as in the photo."),
    "dive": dict(name="하늘에서 급강하", fit="펜션·바닷가 숙소",
        points=[(0.50, 0.06), (0.50, 0.24), (0.47, 0.45), (0.50, 0.66), (0.55, 0.90)], thin_to_thick=True,
        motion="The camera starts high in the sky, dives steeply downward toward the building, skims just over the roof, and continues out toward the sea.",
        keep="Keep the number of buildings, their shape, roof and colors exactly as in the photo. Keep the whole building visible; do not fly between buildings."),
    "water": dict(name="물 위 스치기", fit="계곡·호수·캠핑장",
        points=[(0.50, 0.95), (0.46, 0.78), (0.53, 0.62), (0.50, 0.46), (0.50, 0.22)], thin_to_thick=False,
        motion="The camera flies very low, skimming just above the water surface and following the stream, then rises smoothly into the sky to reveal the whole landscape.",
        keep="Keep the water, rocks, trees and any tents or buildings exactly as in the photo."),
    "food": dict(name="음식 사이로 날기", fit="고깃집·한식당",
        points=[(0.30, 0.95), (0.40, 0.78), (0.58, 0.64), (0.48, 0.50), (0.60, 0.38)], thin_to_thick=False,
        motion="The camera glides low between the bowls and side dishes on the table, passes just over the main dish, and ends close on the last dish.",
        keep="Keep every dish, its food, garnish, portion and the table setting exactly as in the photo. Do not add or remove dishes."),
    "pullback": dict(name="뒤로 솟아오르기", fit="경치 좋은 숙소",
        points=[(0.50, 0.42), (0.50, 0.30), (0.50, 0.17)], thin_to_thick=False, pull=True,
        motion="The camera starts right in front of the window, then pulls backward and rises upward in one smooth move to reveal the whole building and the scenery around it.",
        keep="Keep the window, the building and the view exactly as in the photo. Keep the number of buildings the same."),
    "orbit": dict(name="돌면서 올라가기", fit="건물 외관",
        points=[(0.50, 0.95), (0.30, 0.80), (0.16, 0.58), (0.30, 0.36), (0.55, 0.22)], thin_to_thick=False, white_arrows=True,
        motion="The camera starts low in the front yard, arcs around the side of the building while rising, and ends above the roof looking down. The white arrows show which way the camera faces: always toward the building.",
        keep="Keep the number of buildings, their shape, windows and colors exactly as in the photo. Keep the whole building visible; do not fly between buildings."),
}

COMMON = ("Vertical 9:16, 8 seconds. One continuous uninterrupted drone shot, no cuts, smooth and stable. "
          "Follow the red line drawn on the image as the flight path; the red line and arrow are guide marks only "
          "and must NOT appear in the video — do not draw lines or arrows. {keep} "
          "Do not invent new objects. No music, no voice, no text, no captions, no watermark.")

KO_GUIDE = """[{name}] 추천 장소: {fit}
1. path.jpg 를 AI 영상 도구에 올리고 아래 명령어를 붙여넣기 (세로 9:16, 8초)
2. 안 나올 때
   - 빨간 선이 보이면: fix --trim-start 로 앞부분 자르기 (명령어에 이미 do not draw lines/arrows 포함)
   - 건물이 달라지면: 명령어 끝에 "Keep exactly N buildings. Keep the whole building in frame. Do not fly between buildings." 추가
   - 장면이 겹치면: fix --cut 시작-끝 으로 그 구간 잘라 이어붙이기
3. 사진에 없는 부분(실내 안쪽, 건물 뒤, 지붕 위)은 AI가 상상해서 채운다 → 실제와 다른지 확인하고, 게시할 때 'AI 생성' 표시(fix --label)
"""


def fit_916(im, max_h=1920):
    W, H = im.size
    if W / H > 9 / 16:  # 가로가 넓다 → 가운데 기준 좌우 크롭
        nw = round(H * 9 / 16); im = im.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
    elif W / H < 9 / 16 - 0.01:
        nh = round(W * 16 / 9); im = im.crop((0, (H - nh) // 2, W, (H - nh) // 2 + nh))
    if im.size[1] > max_h:
        im = im.resize((round(max_h * 9 / 16), max_h), Image.LANCZOS)
    return im


def catmull(pts, n=24):
    """점들을 지나는 부드러운 곡선 (한 번에 그은 선처럼)."""
    P = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    out.append(pts[-1])
    return out


def arrow_head(d, tip, prev, size, color):
    ang = math.atan2(tip[1] - prev[1], tip[0] - prev[0])
    a, b = ang + math.radians(152), ang - math.radians(152)
    d.polygon([tip, (tip[0] + size * math.cos(a), tip[1] + size * math.sin(a)),
               (tip[0] + size * math.cos(b), tip[1] + size * math.sin(b))], fill=color)


def draw_path(im, pts_n, thin_to_thick=False, white_arrows=False, target=(0.5, 0.5), red=(235, 20, 20)):
    W, H = im.size
    pts = [(x * W, y * H) for x, y in pts_n]
    curve = catmull(pts)
    base = W / 1080
    w_near, w_far = 34 * base, 9 * base
    # 4배로 그린 뒤 줄여서 가장자리를 매끈하게
    S = 4
    big = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(big)
    n = len(curve)
    for i in range(n - 1):
        f = i / (n - 1)
        w = (w_far + (w_near - w_far) * f) if thin_to_thick else (w_near + (w_far - w_near) * f)
        r = w * S / 2
        x0, y0 = curve[i][0] * S, curve[i][1] * S; x1, y1 = curve[i + 1][0] * S, curve[i + 1][1] * S
        d.line([(x0, y0), (x1, y1)], fill=red + (255,), width=max(1, round(w * S)))
        d.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], fill=red + (255,))
    end_w = w_near if thin_to_thick else w_far
    tip = curve[-1]; prev = curve[-6]
    arrow_head(d, (tip[0] * S, tip[1] * S), (prev[0] * S, prev[1] * S), max(end_w * 3.2, 70 * base) * S, red + (255,))
    if white_arrows:  # 카메라가 바라보는 방향 (건물 쪽) 2~3개
        tx, ty = target[0] * W, target[1] * H
        for k in (0.2, 0.5, 0.8):
            p = curve[int(k * (n - 1))]
            vx, vy = tx - p[0], ty - p[1]; L = math.hypot(vx, vy) or 1
            L0 = 150 * base
            q = (p[0] + vx / L * L0, p[1] + vy / L * L0)
            d.line([(p[0] * S, p[1] * S), (q[0] * S, q[1] * S)], fill=(255, 255, 255, 255), width=round(10 * base * S))
            arrow_head(d, (q[0] * S, q[1] * S), (p[0] * S, p[1] * S), 38 * base * S, (255, 255, 255, 255))
    lay = big.resize((W, H), Image.LANCZOS)
    out = im.convert("RGBA"); out.alpha_composite(lay)
    return out.convert("RGB")


def cmd_draw(a):
    c = COURSES[a.course]
    im = fit_916(Image.open(a.photo).convert("RGB"))
    pts = c["points"]
    if a.points:
        pts = [tuple(float(v) for v in p.split(",")) for p in a.points.split()]
    os.makedirs(a.out, exist_ok=True)
    tgt = tuple(float(v) for v in a.target.split(",")) if a.target else (0.5, 0.5)
    marked = draw_path(im, pts, c.get("thin_to_thick", False), c.get("white_arrows", False), tgt)
    marked.save(os.path.join(a.out, "path.jpg"), quality=93)
    prompt = c["motion"] + " " + COMMON.format(keep=c["keep"])
    if a.extra:
        prompt += " " + a.extra
    with open(os.path.join(a.out, "prompt.txt"), "w", encoding="utf-8") as f:
        f.write(prompt + "\n\n---\n" + KO_GUIDE.format(name=c["name"], fit=c["fit"]))
    # 확인용: 원본 | 선 그은 사진
    pw = 540; ph = round(pw * 16 / 9)
    pv = Image.new("RGB", (pw * 2 + 20, ph), (20, 20, 20))
    pv.paste(im.resize((pw, ph)), (0, 0)); pv.paste(marked.resize((pw, ph)), (pw + 20, 0))
    pv.save(os.path.join(a.out, "preview.jpg"), quality=88)
    json.dump({"course": a.course, "points": pts, "size": im.size}, open(os.path.join(a.out, "path.json"), "w"))
    print(f"[{c['name']}] → {a.out}/path.jpg, prompt.txt, preview.jpg")
    print("\n" + prompt)


def ff(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def duration(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True)
    return float(r.stdout.strip())


def cmd_fix(a):
    dur = duration(a.video)
    keep = [(a.trim_start, dur - a.trim_end)]
    for c in a.cut or []:
        s, e = (float(v) for v in c.split("-"))
        nk = []
        for ks, ke in keep:
            if e <= ks or s >= ke: nk.append((ks, ke)); continue
            if s > ks: nk.append((ks, s))
            if e < ke: nk.append((e, ke))
        keep = nk
    keep = [k for k in keep if k[1] - k[0] > 0.05]
    parts = []
    for i, (s, e) in enumerate(keep):
        parts.append(f"[0:v]trim={s:.3f}:{e:.3f},setpts=PTS-STARTPTS[v{i}]")
    chain = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(len(keep))) + f"concat=n={len(keep)}:v=1:a=0[cat]"
    last = "[cat]"
    if len(keep) > 1 and a.xfade > 0:  # 이음매를 짧게 섞어 덜 튀게
        segs = [f"[v{i}]" for i in range(len(keep))]
        chain = ";".join(parts); acc = segs[0]; off = 0.0
        for i in range(1, len(keep)):
            off += (keep[i - 1][1] - keep[i - 1][0]) - a.xfade
            chain += f";{acc}{segs[i]}xfade=transition=fade:duration={a.xfade}:offset={off:.3f}[x{i}]"; acc = f"[x{i}]"
        last = acc
    if a.label:
        font = a.font
        if not font:  # 한글이 되는 글꼴 아무거나
            r = subprocess.run(["fc-list", ":lang=ko", "file"], capture_output=True, text=True)
            font = next((l.split(":")[0] for l in r.stdout.splitlines() if l.strip()), None)
        if font:
            chain += (f";{last}drawtext=fontfile='{font}':text='{a.label_text}':fontsize=h/42:fontcolor=white:"
                      f"box=1:boxcolor=black@0.45:boxborderw=14:x=w-tw-w/22:y=h/22[lab]")
            last = "[lab]"
        else:
            print("! 한글 글꼴을 찾지 못해 라벨을 영어로 넣습니다 (--font 로 지정 가능)")
            chain += f";{last}drawtext=text='AI generated':fontsize=h/42:fontcolor=white:box=1:boxcolor=black@0.45:boxborderw=14:x=w-tw-w/22:y=h/22[lab]"
            last = "[lab]"
    ff("-i", a.video, "-filter_complex", chain, "-map", last, "-an",
       "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", a.out)
    print(f"→ {a.out}  (남긴 구간: {', '.join(f'{s:.2f}-{e:.2f}s' for s, e in keep)})")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    d = sp.add_parser("draw"); d.add_argument("photo"); d.add_argument("--course", choices=COURSES, required=True)
    d.add_argument("--points", help='"x,y x,y ..." 비율 좌표, 출발(가까운 곳) → 도착'); d.add_argument("--out", default="drone_out")
    d.add_argument("--target", help='orbit 코스: 흰 화살표가 가리킬 건물 중심 "x,y" (기본 0.5,0.5)')
    d.add_argument("--extra", help="명령어 끝에 덧붙일 영어 문장 (예: Keep exactly 2 buildings.)")
    f = sp.add_parser("fix"); f.add_argument("video"); f.add_argument("--out", required=True)
    f.add_argument("--trim-start", type=float, default=0.0); f.add_argument("--trim-end", type=float, default=0.0)
    f.add_argument("--cut", action="append", help="잘라낼 구간 a-b (초)"); f.add_argument("--xfade", type=float, default=0.0)
    f.add_argument("--label", action="store_true"); f.add_argument("--label-text", default="AI 생성 영상"); f.add_argument("--font")
    a = ap.parse_args()
    {"draw": cmd_draw, "fix": cmd_fix}[a.cmd](a)


if __name__ == "__main__":
    main()
