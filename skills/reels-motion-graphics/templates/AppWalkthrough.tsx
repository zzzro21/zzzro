// 도구·프로그램 소개 릴스 (레퍼런스: 인스타 '클로드 영상편집 무료 프로그램' 릴스, references/app-walkthrough.md)
// 화면 위 절반: 고정 제목 배지 + 챕터 진행 표시 / 가운데 UI 패널 (목록 카드 → 확대 / 터미널 설치 / 좌우 전후 비교)
// 화면 아래: 말하는 사람(내 촬영본) + 2줄 자막. 사람은 덮지 않는다 (인스타 규칙).
import React from "react";
import { AbsoluteFill, Easing, interpolate, Loop, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS } from "./fonts";

type Item = { name: string; desc: string; tag?: string };
type Panel =
  | { kind: "list"; title: string; groups: { no: number; title: string; items: Item[] }[]; zoomTo?: number; zoomAt?: number }
  | { kind: "terminal"; prompt: string; items: string[]; doneLabel: string }
  | { kind: "compare"; left: string; right: string; pick?: "left" | "right" };
export type WalkScene = { from: number; to: number; chapter: number; panel: Panel; caption: string };
export type AppWalkthroughProps = { video: string; clipSec: number; panelArea?: "top" | "bottom" /* 얼굴이 위에 있는 셀카면 bottom */; title: [string, string]; kicker: string; chapters: string[]; scenes: WalkScene[]; accent: string };

export const appWalkthroughDefaults: AppWalkthroughProps = {
  video: "mine/clip.mp4", clipSec: 17.5, accent: "#2F7BFF",
  kicker: "릴스 크리에이터 도전기", title: ["클로드 영상편집", "무료 프로그램"], chapters: ["소개", "프로그램", "전후 비교", "마무리"],
  scenes: [
    { from: 0, to: 5, chapter: 1, caption: "1번은 편집 *필수*\n2번은 퀄리티 업", panel: { kind: "list", title: "내 영상편집 프로그램", zoomTo: 1, zoomAt: 2.4, groups: [
      { no: 1, title: "필수 프로그램", items: [{ name: "FFmpeg", desc: "영상 자르기·합치기", tag: "무료" }, { name: "Whisper", desc: "말 → 자막", tag: "무료" }, { name: "yt-dlp", desc: "레퍼런스 받기", tag: "무료" }] },
      { no: 2, title: "추가 프로그램", items: [{ name: "Remotion", desc: "모션그래픽", tag: "개인 무료" }, { name: "MediaPipe", desc: "누끼·배경 교체", tag: "무료" }, { name: "Pretendard", desc: "글꼴", tag: "무료" }] } ] } },
    { from: 5, to: 11, chapter: 1, caption: "링크 하나 주고\n*설치해줘* 하면 끝", panel: { kind: "terminal", prompt: "이 영상에 나온 프로그램 설치해줘", items: ["FFmpeg", "Whisper", "yt-dlp", "Remotion", "MediaPipe", "Pretendard"], doneLabel: "설치 완료 · 6개" } },
    { from: 11, to: 17, chapter: 2, caption: "설치 전후\n*이렇게* 달라져요", panel: { kind: "compare", left: "필수만", right: "추가까지", pick: "right" } },
  ],
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.16, 1, 0.3, 1);
const NAVY = "#0E1A33", LINE = "#2A3B63";

const Tag: React.FC<{ text: string; u: number }> = ({ text, u }) => (
  <span style={{ padding: `${2 * u}px ${8 * u}px`, borderRadius: 6 * u, fontSize: 15 * u, fontWeight: 800, color: text.includes("유료") ? "#FFB4B4" : "#B8F5C8", background: text.includes("유료") ? "#5A1F2A" : "#173A27" }}>{text}</span>
);

export const AppWalkthrough: React.FC<AppWalkthroughProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const t = frame / fps, u = W / 1080;
  const sc = p.scenes.find((s) => t >= s.from && t < s.to) ?? p.scenes[p.scenes.length - 1];
  const lt = t - sc.from, pin = spring({ frame: frame - Math.round(sc.from * fps), fps, config: { damping: 15, stiffness: 160 } });
  const bottom = p.panelArea === "bottom";
  const PX = 60 * u, PW = W - 120 * u, PH = (bottom ? 560 : 620) * u, PY = bottom ? H - PH - 300 * u : 270 * u;

  // ── 패널 ──
  let panel: React.ReactNode = null;
  const pv = sc.panel;
  if (pv.kind === "list") {
    const z = pv.zoomTo !== undefined ? interpolate(lt, [pv.zoomAt ?? 2, (pv.zoomAt ?? 2) + 0.6], [0, 1], { ...clamp, easing: ease }) : 0;
    const colW = (PW - 60 * u) / pv.groups.length;
    panel = (
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: 22 * u }}>
        <div style={{ position: "absolute", inset: 0, transformOrigin: `${pv.zoomTo === 1 ? 78 : 22}% 15%`, transform: `scale(${1 + 0.75 * z})` }}>
          <div style={{ padding: `${24 * u}px ${24 * u}px 0`, fontFamily: FONTS.ko, fontWeight: 900, fontSize: 30 * u, color: "#FFF" }}>{pv.title}</div>
          <div style={{ display: "flex", gap: 12 * u, padding: 18 * u }}>
            {pv.groups.map((g, gi) => (
              <div key={gi} style={{ width: colW, borderRadius: 14 * u, background: "#13234A", border: `${1.5 * u}px solid ${LINE}`, padding: 14 * u }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 * u, fontFamily: FONTS.ko, fontWeight: 800, fontSize: 24 * u, color: "#FFF", marginBottom: 12 * u }}>
                  <span style={{ width: 34 * u, height: 34 * u, borderRadius: 8 * u, background: gi ? "#18A058" : p.accent, display: "grid", placeItems: "center" }}>{g.no}</span>{g.title}</div>
                {g.items.map((it, ii) => { const k = interpolate(lt, [0.2 + (gi * 3 + ii) * 0.12, 0.45 + (gi * 3 + ii) * 0.12], [0, 1], { ...clamp, easing: ease });
                  return (
                    <div key={ii} style={{ display: "flex", alignItems: "center", gap: 10 * u, padding: `${10 * u}px ${8 * u}px`, borderBottom: `1px solid ${LINE}`, opacity: k, transform: `translateX(${(1 - k) * 20 * u}px)`, fontFamily: FONTS.ko }}>
                      <span style={{ width: 22 * u, height: 22 * u, borderRadius: 5 * u, background: "#2B4C8F" }} />
                      <span style={{ fontWeight: 800, fontSize: 20 * u, color: "#FFF", width: 130 * u }}>{it.name}</span>
                      <span style={{ flex: 1, fontSize: 16 * u, color: "#A9B6D3" }}>{it.desc}</span>{it.tag && <Tag text={it.tag} u={u} />}
                    </div>); })}
              </div>))}
          </div>
        </div>
      </div>);
  }
  if (pv.kind === "terminal") {
    const typed = [...pv.prompt].slice(0, Math.floor(interpolate(lt, [0.4, 0.4 + pv.prompt.length * 0.05], [0, pv.prompt.length], clamp))).join("");
    const run = 0.8 + pv.prompt.length * 0.05, per = 0.45;
    const done = pv.items.filter((_, i) => lt > run + 0.6 + i * per).length;
    const allDone = done === pv.items.length, pill = allDone ? spring({ frame: frame - Math.round((sc.from + run + 0.6 + pv.items.length * per) * fps), fps, config: { damping: 9, stiffness: 220 } }) : 0;
    panel = (
      <div style={{ position: "absolute", inset: 0, padding: 26 * u, fontFamily: FONTS.mono, color: "#E6EDF7" }}>
        <div style={{ display: "flex", gap: 8 * u, marginBottom: 16 * u }}>{["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: 14 * u, height: 14 * u, borderRadius: 7 * u, background: c }} />)}</div>
        {lt > run && <div style={{ fontSize: 22 * u, color: "#8FB4FF", marginBottom: 14 * u }}>● {pv.prompt}</div>}
        {pv.items.map((it, i) => { const show = lt > run + 0.3 + i * per * 0.5; if (!show) return null; const ok = i < done;
          return <div key={i} style={{ fontSize: 24 * u, lineHeight: 1.75, display: "flex", gap: 16 * u }}><span style={{ color: ok ? "#4ADE80" : "#6B7A99", width: 24 * u }}>{ok ? "✓" : "∴"}</span><span style={{ width: 240 * u }}>{it}</span><span style={{ color: "#6B7A99" }}>{ok ? "완료" : "설치 중…"}</span></div>; })}
        {pill > 0.01 && <div style={{ display: "inline-block", marginTop: 14 * u, padding: `${8 * u}px ${18 * u}px`, borderRadius: 999, background: "#166534", color: "#DCFCE7", fontFamily: FONTS.ko, fontWeight: 800, fontSize: 24 * u, transform: `scale(${pill})`, transformOrigin: "left center" }}>✓ {pv.doneLabel}</div>}
        <div style={{ position: "absolute", left: 26 * u, right: 26 * u, bottom: 26 * u, padding: `${16 * u}px ${18 * u}px`, borderRadius: 12 * u, border: `${1.5 * u}px solid ${LINE}`, fontSize: 22 * u, color: "#E6EDF7" }}>
          &gt; {lt <= run ? typed : ""}<span style={{ opacity: Math.floor(t * 3) % 2 ? 0 : 1 }}>▍</span>
          {lt > run - 0.3 && lt < run + 0.2 && <span style={{ float: "right", fontSize: 16 * u, color: "#8FA3C7" }}>↵ Enter</span>}
        </div>
      </div>);
  }
  if (pv.kind === "compare") {
    const sel = interpolate(lt, [1.4, 1.8], [0, 1], clamp);
    panel = (
      <div style={{ position: "absolute", inset: 0, display: "flex", gap: 10 * u, padding: 10 * u }}>
        {[pv.left, pv.right].map((lab, i) => { const k = spring({ frame: frame - Math.round((sc.from + 0.1 + i * 0.2) * fps), fps, config: { damping: 14, stiffness: 170 } });
          const picked = (pv.pick === "right" ? 1 : 0) === i;
          return (
            <div key={i} style={{ flex: 1, position: "relative", borderRadius: 14 * u, overflow: "hidden", transform: `translateY(${(1 - k) * 60 * u}px)`, opacity: k,
              outline: picked ? `${5 * u * sel}px solid #F5C542` : "none", boxShadow: picked ? `0 0 ${24 * u * sel}px #F5C54288` : "none" }}>
              <Loop durationInFrames={Math.round(p.clipSec * fps)}><OffthreadVideo src={staticFile(p.video)} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: i ? "saturate(1.25) contrast(1.08)" : "grayscale(0.6)" }} /></Loop>
              <div style={{ position: "absolute", left: 10 * u, top: 10 * u, right: 10 * u, display: "flex", alignItems: "center", gap: 8 * u, padding: `${6 * u}px ${10 * u}px`, borderRadius: 8 * u, background: "rgba(14,26,51,0.9)", fontFamily: FONTS.ko, fontWeight: 800, fontSize: 22 * u, color: "#FFF" }}>
                <span style={{ width: 28 * u, height: 28 * u, borderRadius: 6 * u, background: i ? "#18A058" : p.accent, display: "grid", placeItems: "center" }}>{i + 1}</span>{lab}</div>
              {i === 1 && <div style={{ position: "absolute", left: 14 * u, bottom: 16 * u, padding: `${4 * u}px ${12 * u}px`, borderRadius: 8 * u, background: "#FFF", color: "#C62828", fontFamily: FONTS.ko, fontWeight: 900, fontSize: 22 * u, opacity: sel }}>+ 자막·그래픽</div>}
            </div>); })}
      </div>);
  }

  const parts = sc.caption.split(/(\*[^*]+\*)/).filter(Boolean);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* 바탕: 내 촬영본 (아래쪽에서 사람이 보이게) */}
      <Loop durationInFrames={Math.round(p.clipSec * fps)}><OffthreadVideo src={staticFile(p.video)} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></Loop>
      <AbsoluteFill style={{ background: bottom ? "linear-gradient(180deg, rgba(8,10,20,0.75) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 40%, rgba(8,10,20,0.75) 62%)" : "linear-gradient(180deg, rgba(8,10,20,0.82) 0%, rgba(8,10,20,0.55) 45%, rgba(0,0,0,0) 62%)" }} />
      {/* 고정 제목 배지 */}
      <div style={{ position: "absolute", top: 40 * u, width: "100%", textAlign: "center", fontFamily: FONTS.ko }}>
        <div style={{ display: "inline-block", padding: `${3 * u}px ${12 * u}px`, borderRadius: 6 * u, background: p.accent, color: "#FFF", fontWeight: 700, fontSize: 18 * u }}>{p.kicker}</div>
        {p.title.map((l, i) => <div key={i} style={{ marginTop: 4 * u }}><span style={{ display: "inline-block", padding: `${2 * u}px ${16 * u}px`, borderRadius: 8 * u, background: "#FFFFFF", color: "#0E2A6B", fontWeight: 900, fontSize: 42 * u, boxShadow: `0 ${4 * u}px 0 ${p.accent}` }}>{l}</span></div>)}
      </div>
      {/* 챕터 진행 표시 */}
      <div style={{ position: "absolute", top: 200 * u, left: W * 0.18, right: W * 0.18, height: 50 * u }}>
        <div style={{ position: "absolute", left: 14 * u, right: 14 * u, top: 12 * u, height: 3 * u, background: "rgba(255,255,255,0.3)" }} />
        <div style={{ position: "absolute", left: 14 * u, top: 12 * u, height: 3 * u, width: `calc(${(sc.chapter / (p.chapters.length - 1)) * 100}% - ${28 * u * sc.chapter / (p.chapters.length - 1)}px)`, background: p.accent }} />
        {p.chapters.map((c, i) => <div key={i} style={{ position: "absolute", left: `${(i / (p.chapters.length - 1)) * 100}%`, transform: "translateX(-50%)", textAlign: "center", fontFamily: FONTS.ko, fontWeight: 700, fontSize: 15 * u, color: "#FFF" }}>
          <div style={{ width: 26 * u, height: 26 * u, borderRadius: 13 * u, margin: "0 auto 4px", background: i < sc.chapter ? "#FFF" : i === sc.chapter ? p.accent : "rgba(255,255,255,0.25)", border: `${2 * u}px solid #FFF`, display: "grid", placeItems: "center", color: p.accent, fontSize: 14 * u }}>{i < sc.chapter ? "✓" : ""}</div>{c}</div>)}
      </div>
      {/* UI 패널 */}
      <div style={{ position: "absolute", left: PX, top: PY, width: PW, height: PH, borderRadius: 22 * u, background: NAVY, border: `${2 * u}px solid ${LINE}`, boxShadow: "0 20px 50px rgba(0,0,0,0.5)", overflow: "hidden",
        transform: `translateY(${(1 - pin) * 40 * u}px) scale(${0.96 + 0.04 * pin})`, opacity: Math.min(1, pin * 1.5) }}>{panel}</div>
      {/* 2줄 자막 */}
      <div style={{ position: "absolute", top: bottom ? PY - 170 * u : H * 0.6, left: 40 * u, right: 150 * u, textAlign: "center", whiteSpace: "pre-line", fontFamily: FONTS.ko, fontWeight: 900, fontSize: 60 * u, lineHeight: 1.25, color: "#FFF",
        WebkitTextStroke: `${3 * u}px #000`, paintOrder: "stroke fill", textShadow: `0 ${4 * u}px ${12 * u}px rgba(0,0,0,0.6)` }}>
        {parts.map((x, i) => x.startsWith("*") ? <span key={i} style={{ color: "#FFE14D" }}>{x.slice(1, -1)}</span> : <span key={i}>{x}</span>)}
      </div>
    </AbsoluteFill>
  );
};
export const appWalkthroughDuration = (p: AppWalkthroughProps, fps = 30) => Math.round(Math.max(...p.scenes.map((s) => s.to)) * fps);
