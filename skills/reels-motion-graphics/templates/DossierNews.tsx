// 뉴스 해설 + 영어 공부 릴스 ('기밀 문서' 톤) — 레퍼런스: 인스타 뉴스 해설 릴스 1·2부 (references/dossier-news.md)
// 흑백 화면 위에: 조준선 + 인물 라벨 / 가려진 메모 / 점 지구본 경로 / 큰 숫자 / 따옴표 한 단어 / 숫자 하나
// 자막 3겹: 한국어(노랑 2줄) + 영어 원문 덩어리(작게, 하나씩) + 단어장(V. 표현 : 뜻)
// 사람 영상은 person_matte.py 결과(투명) 또는 일반 영상 → 자동 흑백. 실제 인물·사실은 출처 있는 것만.
import React from "react";
import { AbsoluteFill, Easing, interpolate, Loop, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS } from "./fonts";

type Vis =
  | { kind: "person"; src: string; transparent?: boolean; target: [number, number]; label: string; sub?: string }
  | { kind: "memo"; title?: string }
  | { kind: "globe"; from: { name: string; lat: number; lon: number }; to?: { name: string; lat: number; lon: number } }
  | { kind: "stat"; value: number; prefix?: string; suffix?: string; decimals?: number }
  | { kind: "quote"; text: string; over?: string }
  | { kind: "count"; value: string; over?: string };
export type DossierScene = { from: number; to: number; vis: Vis; ko: string; en?: { t: number; text: string }[]; vocab?: { pos: string; term: string; meaning: string } };
export type DossierNewsProps = { scenes: DossierScene[]; yellow: string; clipSec?: number };

export const dossierNewsDefaults: DossierNewsProps = {
  yellow: "#FFE600", clipSec: 17.5,
  scenes: [
    { from: 0, to: 3.6, vis: { kind: "person", src: "mine/cut/person.webm", transparent: true, target: [0.3, 0.33], label: "CREATOR", sub: "REELS · VLOG" },
    ko: "이 영상은 편집 프로그램 없이\n코드로만 만들어졌습니다.", en: [{ t: 0.2, text: "this video" }, { t: 1.2, text: "was made" }, { t: 2.2, text: "with code" }],
    vocab: { pos: "V", term: "be made with", meaning: "~로 만들어지다" } },
    { from: 3.6, to: 7.0, vis: { kind: "memo", title: "MEMORANDUM" }, ko: "내부 메모에 따르면\n작업 시간은 크게 줄었습니다.", en: [{ t: 3.8, text: "a memo" }, { t: 5.0, text: "shows" }, { t: 6.0, text: "less time" }] },
    { from: 7.0, to: 10.4, vis: { kind: "globe", from: { name: "SEOUL", lat: 37.5, lon: 127 }, to: { name: "SAN FRANCISCO", lat: 37.8, lon: -122.4 } },
    ko: "서울에서 만든 영상이\n전 세계로 공유됩니다.", en: [{ t: 7.2, text: "from Seoul" }, { t: 8.4, text: "to the world" }],
    vocab: { pos: "V", term: "be shared", meaning: "공유되다" } },
    { from: 10.4, to: 13.6, vis: { kind: "stat", value: 1.2, suffix: "K", decimals: 1 }, ko: "[예시] 저장 수\n1,200회를 기록했습니다.", en: [{ t: 10.6, text: "saved" }, { t: 11.6, text: "1,200 times" }] },
    { from: 13.6, to: 17.0, vis: { kind: "quote", text: "Routine", over: "CREATOR · SAYS" }, ko: "본인은 이를\n'일상적인 작업'이라고 말했습니다.", en: [{ t: 13.8, text: "called it" }, { t: 15.0, text: "routine" }],
    vocab: { pos: "V", term: "be routine", meaning: "일상적인 일이다" } },
  ],
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.16, 1, 0.3, 1);
const MONO = FONTS.mono;

const Grain: React.FC<{ W: number; H: number; o?: number }> = ({ W, H, o = 0.18 }) => (
  <svg width={W} height={H} style={{ position: "absolute", inset: 0, mixBlendMode: "screen", opacity: o, pointerEvents: "none" }}>
    <filter id="dn-g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={4} /><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.5 0" /></filter><rect width={W} height={H} filter="url(#dn-g)" />
  </svg>
);

/** 조준선 + 라벨: 원이 줄어들며 잠기고 → 지시선 → 고정폭 글꼴 라벨 */
const Reticle: React.FC<{ x: number; y: number; lt: number; label: string; sub?: string; u: number }> = ({ x, y, lt, label, sub, u }) => {
  const lock = interpolate(lt, [0.1, 0.6], [2.2, 1], { ...clamp, easing: ease }), op = interpolate(lt, [0.1, 0.3], [0, 1], clamp);
  const line = interpolate(lt, [0.6, 0.9], [0, 1], clamp), txt = interpolate(lt, [0.85, 1.1], [0, 1], clamp), R = 90 * u;
  return (
    <svg style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }} width="100%" height="100%">
      <g transform={`translate(${x} ${y})`} opacity={op} stroke="#FFFFFF" fill="none" strokeWidth={1.6 * u}>
        <circle r={R * lock} opacity={0.85} />
        {[0, 90, 180, 270].map((a) => <line key={a} x1={0} y1={-(R * lock + 18 * u)} x2={0} y2={-(R * lock - 10 * u)} transform={`rotate(${a})`} />)}
        <line x1={R * 0.7} y1={R * 0.7} x2={R * 0.7 + 140 * u * line} y2={R * 0.7 + 60 * u * line} />
      </g>
      <g opacity={txt} fontFamily={MONO} fill="#FFFFFF">
        <text x={x + R * 0.7 + 150 * u} y={y + R * 0.7 + 60 * u} fontSize={26 * u} letterSpacing={3 * u}>{label}</text>
        {sub && <text x={x + R * 0.7 + 150 * u} y={y + R * 0.7 + 92 * u} fontSize={18 * u} letterSpacing={3 * u} fill="#9A9A9A">{sub}</text>}
      </g>
    </svg>
  );
};

const Memo: React.FC<{ lt: number; W: number; H: number; title: string }> = ({ lt, W, H, title }) => {
  const push = interpolate(lt, [0, 3.4], [1.08, 1.0]);
  const bars = [[0.12, 0.3, 0.55], [0.12, 0.36, 0.7], [0.12, 0.42, 0.4], [0.5, 0.42, 0.3], [0.12, 0.5, 0.65], [0.12, 0.56, 0.5], [0.12, 0.62, 0.72], [0.12, 0.68, 0.35]];
  return (
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, #3a3a3a, #0b0b0b 70%)", transform: `scale(${push})` }}>
      <div style={{ position: "absolute", left: W * 0.1, top: H * 0.16, width: W * 0.8, height: H * 0.5, background: "#ECECEA", transform: "rotate(-8deg) skewX(4deg)", boxShadow: "0 30px 60px rgba(0,0,0,0.7)" }}>
        <div style={{ position: "absolute", left: "10%", top: "8%", fontFamily: MONO, fontSize: W * 0.045, letterSpacing: 6, color: "#333" }}>{title}</div>
        {bars.map(([x, y, w], i) => { const k = interpolate(lt, [0.3 + i * 0.12, 0.5 + i * 0.12], [0, 1], { ...clamp, easing: ease });
          return <div key={i} style={{ position: "absolute", left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100 * k}%`, height: "3%", background: i % 3 === 1 ? "#999" : "#111" }} />; })}
      </div>
    </AbsoluteFill>
  );
};

/** 점 지구본 (위도·경도 격자 점) + 핀 + 점선 경로 — 실제 해안선이 아닌 추상 표현 */
const Globe: React.FC<{ lt: number; W: number; H: number; from: { name: string; lat: number; lon: number }; to?: { name: string; lat: number; lon: number } }> = ({ lt, W, H, from, to }) => {
  const R = W * 0.4, cx = W / 2, cy = H * 0.34, rot = interpolate(lt, [0, 3.4], [-175, -195]);
  const P = (lat: number, lon: number) => { const la = (lat * Math.PI) / 180, lo = ((lon + rot) * Math.PI) / 180; return { x: cx + R * Math.cos(la) * Math.sin(lo), y: cy - R * Math.sin(la), z: Math.cos(la) * Math.cos(lo) }; };
  const dots: React.ReactNode[] = [];
  for (let la = -80; la <= 80; la += 4) for (let lo = -180; lo < 180; lo += 4) { const p = P(la, lo); if (p.z > 0) dots.push(<circle key={`${la},${lo}`} cx={p.x} cy={p.y} r={1.6 + p.z * 1.2} fill="#222" opacity={0.25 + 0.6 * p.z} />); }
  const a = P(from.lat, from.lon), b = to ? P(to.lat, to.lon) : null, route = interpolate(lt, [1.0, 2.2], [0, 1], { ...clamp, easing: ease });
  return (
    <AbsoluteFill style={{ background: "#F4F4F2" }}>
      <svg width={W} height={H}>{dots}
        {[a, b].filter(Boolean).map((p, i) => p!.z > 0 && <g key={i} opacity={i === 0 ? 1 : route}><circle cx={p!.x} cy={p!.y} r={9} fill="#111" /><circle cx={p!.x} cy={p!.y} r={20 + 10 * Math.sin(lt * 4)} fill="none" stroke="#111" opacity={0.4} />
          <text x={p!.x + 16} y={p!.y + 40} fontFamily={MONO} fontSize={24} letterSpacing={3} fill="#111">{i === 0 ? from.name : to!.name}</text></g>)}
        {b && a.z > 0 && b.z > 0 && <path d={`M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - 160} ${b.x} ${b.y}`} fill="none" stroke="#111" strokeWidth={3} strokeDasharray="6 10" pathLength={1} strokeDashoffset={0} style={{ clipPath: `inset(0 ${(1 - route) * 100}% 0 0)` }} />}
      </svg>
    </AbsoluteFill>
  );
};

export const DossierNews: React.FC<DossierNewsProps> = ({ scenes, yellow, clipSec = 10 }) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const t = frame / fps, u = W / 1080;
  const sc = scenes.find((s) => t >= s.from && t < s.to) ?? scenes[scenes.length - 1];
  const lt = t - sc.from;
  const v = sc.vis;
  const fadeIn = interpolate(lt, [0, 0.25], [0, 1], clamp);

  let visual: React.ReactNode = null;
  if (v.kind === "person") visual = (
    <AbsoluteFill style={{ background: "#050505" }}>
      <Loop durationInFrames={Math.round(clipSec * fps)}><OffthreadVideo src={staticFile(v.src)} transparent={v.transparent} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1) contrast(1.25) brightness(0.9)", transform: `scale(${interpolate(lt, [0, 4], [1.0, 1.06])})` }} /></Loop>
      <Reticle x={v.target[0] * W} y={v.target[1] * H} lt={lt} label={v.label} sub={v.sub} u={u} />
    </AbsoluteFill>);
  if (v.kind === "memo") visual = <Memo lt={lt} W={W} H={H} title={v.title ?? "MEMORANDUM"} />;
  if (v.kind === "globe") visual = <Globe lt={lt} W={W} H={H} from={v.from} to={v.to} />;
  if (v.kind === "stat") { const val = interpolate(lt, [0.2, 1.4], [0, v.value], { ...clamp, easing: ease });
    visual = (
      <AbsoluteFill style={{ background: "#060606" }}>
        {[-1, 1].map((s) => <div key={s} style={{ position: "absolute", top: 0, left: W / 2 + s * 120 * u, width: 6 * u, height: H * 0.55, background: "linear-gradient(#ffffff55, transparent)", transform: `rotate(${s * 14}deg)`, transformOrigin: "top" }} />)}
        <div style={{ position: "absolute", top: H * 0.22, width: "100%", textAlign: "center", fontFamily: FONTS.ko, fontWeight: 800, fontSize: 150 * u, color: "#EDEDED", letterSpacing: "-0.02em" }}>{v.prefix ?? ""}{val.toFixed(v.decimals ?? 0)}{v.suffix ?? ""}</div>
      </AbsoluteFill>); }
  if (v.kind === "quote" || v.kind === "count") visual = (
    <AbsoluteFill style={{ background: "#050505" }}>
      {v.over && <div style={{ position: "absolute", top: H * 0.22, width: "100%", textAlign: "center", fontFamily: MONO, fontSize: 22 * u, letterSpacing: 8 * u, color: "#8a8a8a" }}>{v.over}</div>}
      <div style={{ position: "absolute", top: H * 0.27, width: "100%", textAlign: "center", fontFamily: v.kind === "quote" ? FONTS.story : FONTS.ko, fontStyle: v.kind === "quote" ? "italic" : "normal", fontWeight: 600, fontSize: (v.kind === "quote" ? 110 : 220) * u, color: "#F2F2F2",
        opacity: interpolate(lt, [0.2, 0.6], [0, 1], clamp), letterSpacing: interpolate(lt, [0.2, 1.2], [12, 0], clamp) }}>{v.kind === "quote" ? `“${v.text}”` : v.value}</div>
    </AbsoluteFill>);

  const en = sc.en?.filter((e) => t >= e.t).pop();
  const enK = en ? interpolate(t - en.t, [0, 0.12], [0, 1], clamp) : 0;
  const voK = interpolate(lt, [0.5, 0.8], [0, 1], { ...clamp, easing: ease });
  const light = v.kind === "globe";
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ opacity: fadeIn }}>{visual}</AbsoluteFill>
      <Grain W={W} H={H} o={light ? 0.05 : 0.14} />
      {light && <div style={{ position: "absolute", left: 0, right: 0, top: H * 0.55, bottom: 0, background: "linear-gradient(transparent, rgba(0,0,0,0.38) 30%, rgba(0,0,0,0.38))" }} />}
      {/* ① 한국어 자막: 노랑, 2줄, 검은 테두리 */}
      <div style={{ position: "absolute", top: H * 0.59, left: 50 * u, right: 160 * u, textAlign: "center", whiteSpace: "pre-line", fontFamily: FONTS.ko, fontWeight: 800, fontSize: 46 * u, lineHeight: 1.35,
        color: yellow, WebkitTextStroke: `${5 * u}px #000`, paintOrder: "stroke fill", opacity: interpolate(lt, [0, 0.15], [0, 1], clamp) }}>{sc.ko}</div>
      {/* ② 영어 원문 덩어리: 말하는 부분만 하나씩 */}
      {en && <div style={{ position: "absolute", top: H * 0.71, width: W - 160 * u, textAlign: "center", fontFamily: MONO, fontSize: 32 * u, color: light ? "#FFFFFF" : "#E8E8E8", opacity: enK,
        }}><span style={{ padding: `${2 * u}px ${10 * u}px`, background: light ? "rgba(0,0,0,0.45)" : "transparent" }}>{en.text}</span></div>}
      {/* ③ 단어장 */}
      {sc.vocab && <div style={{ position: "absolute", top: H * 0.77, left: 40 * u, right: 150 * u, textAlign: "center", opacity: voK, transform: `translateY(${(1 - voK) * 12 * u}px)` }}>
        <div style={{ fontFamily: FONTS.ko, fontWeight: 800, fontSize: 34 * u, color: "#FFFFFF" }}>{sc.vocab.pos}. <span style={{ color: "#FF6B5A" }}>{sc.vocab.term}</span> :</div>
        <div style={{ fontFamily: FONTS.ko, fontWeight: 700, fontSize: 30 * u, color: "#FFFFFF", marginTop: 4 * u }}>{sc.vocab.meaning}</div>
      </div>}
    </AbsoluteFill>
  );
};
export const dossierNewsDuration = (p: DossierNewsProps, fps = 30) => Math.round(Math.max(...p.scenes.map((s) => s.to)) * fps);
