import React, { useState, useRef, useMemo, useCallback, useLayoutEffect, useEffect } from "react";
import {
  Menu,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Check,
  Type,
  Sun,
  Cloud,
  CloudRain,
  Target,
  ShoppingBag,
  ListChecks,
  PenLine,
  CalendarClock,
  GripVertical,
  User,
  LogOut,
} from "lucide-react";
import {
  fetchRangeAsDataMap,
  insertSchedule,
  updateScheduleRow,
  deleteScheduleRow,
  insertTodo,
  updateTodoRow,
  deleteTodoRow,
  fetchMemo,
  saveMemoSection,
} from "./lib/api";

/* ------------------------------------------------------------------ */
/* Design tokens                                                       */
/* ------------------------------------------------------------------ */
const COLOR = {
  bg: "#FFFFFF",
  ink: "#111111",
  sub: "#8F8F8F",
  line: "#EEEEEE",
  lineStrong: "#DEDEDE",
  chip: "#F4F4F4",
  chipBorder: "#E6E6E6",
  red: "#D8302A",
  redSoft: "#FBEAE9",
};

const START_HOUR = 5;
const END_HOUR = 24;
const HOUR_H = 32; // px per hour — 한 줄 정도로 촘촘하게
const TIME_COL_W = 32; // px
const HOLIDAYS_MD = ["08-15", "01-01", "12-25"];
const WEEKDAY_KO = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const EASE = "cubic-bezier(0.22, 0.61, 0.36, 1)";

const FONTS = {
  base: {
    label: "기본",
    preview: "Aa",
    stack:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans KR', sans-serif",
  },
  hand: {
    label: "손글씨",
    preview: "Aa",
    stack: "'Gaegu', 'Noto Sans KR', sans-serif",
  },
  serif: {
    label: "명조",
    preview: "Aa",
    stack: "'Nanum Myeongjo', 'Noto Serif KR', serif",
  },
};

/* ------------------------------------------------------------------ */
/* Date helpers                                                        */
/* ------------------------------------------------------------------ */
const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => {
  const nd = new Date(d);
  nd.setDate(nd.getDate() + n);
  nd.setHours(0, 0, 0, 0);
  return nd;
};
const formatMD = (d) => `${d.getMonth() + 1}.${d.getDate()}`;
const isHoliday = (d) => d.getDay() === 0 || HOLIDAYS_MD.includes(`${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
const timeToDecimal = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h + m / 60;
};
const decimalToTime = (dec) => {
  let h = Math.floor(dec);
  let m = Math.round((dec - h) * 60);
  if (m === 60) {
    m = 0;
    h += 1;
  }
  return `${pad(h)}:${pad(m)}`;
};
const LONG_PRESS_MS = 450;
const CANCEL_MOVE_PX = 22; // finger drift tolerated while holding before long-press fires
const DRAG_ACTIVATE_PX = 4; // movement after long-press fires → becomes a reposition drag
const SNAP_PX = HOUR_H / 4; // snap schedule drag to 15-minute grid
const WEATHER_ICONS = [Sun, Cloud, CloudRain];
const weatherIconForDate = (d) => WEATHER_ICONS[d.getDate() % WEATHER_ICONS.length];

/* Simple monochrome bear doodle — used sparingly, matches "귀여움은 아주 조금만" */
function BearDoodle({ size = 22, color = "#111111" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="6" cy="6" r="2.4" stroke={color} strokeWidth="1.4" />
      <circle cx="18" cy="6" r="2.4" stroke={color} strokeWidth="1.4" />
      <circle cx="12" cy="13" r="7.2" stroke={color} strokeWidth="1.4" />
      <circle cx="9" cy="12" r="0.9" fill={color} />
      <circle cx="15" cy="12" r="0.9" fill={color} />
      <path d="M10.3 15.6c0.6 0.6 2.8 0.6 3.4 0" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Data now comes from Supabase (see src/lib/api.js) — no more mock data */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Global style (fonts, scrollbar, tap feedback)                       */
/* ------------------------------------------------------------------ */
function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Gaegu:wght@400;700&family=Nanum+Myeongjo:wght@400;700;800&display=swap');
      .no-scrollbar::-webkit-scrollbar{display:none}
      .no-scrollbar{-ms-overflow-style:none;scrollbar-width:none}
      .tap{transition:transform .15s ${EASE}, opacity .15s ${EASE};}
      .tap:active{transform:scale(0.93);opacity:0.75}
      .fade-slide-enter{animation:fadeSlideIn .32s ${EASE} both}
      @keyframes fadeSlideIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
    `}</style>
  );
}

/* ------------------------------------------------------------------ */
/* Drag-swipe hook — natural 1:1 finger-follow with eased settle        */
/* ------------------------------------------------------------------ */
function useDragSwipe({ onCommitDir }) {
  const containerRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(360);
  const [dragX, setDragX] = useState(0);
  const [phase, setPhase] = useState("idle"); // idle | dragging | settling
  const touchRef = useRef({ startX: 0, startY: 0, lockDir: null });
  const pendingDirRef = useRef(0);

  useLayoutEffect(() => {
    const measure = () => {
      if (containerRef.current) setContainerWidth(containerRef.current.offsetWidth || 360);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const onTouchStart = useCallback(
    (e) => {
      if (phase === "settling") return;
      const t = e.touches[0];
      touchRef.current = { startX: t.clientX, startY: t.clientY, lockDir: null };
    },
    [phase]
  );

  const onTouchMove = useCallback(
    (e) => {
      if (phase === "settling") return;
      const t = e.touches[0];
      const dx = t.clientX - touchRef.current.startX;
      const dy = t.clientY - touchRef.current.startY;
      if (touchRef.current.lockDir === null) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          touchRef.current.lockDir = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
          if (touchRef.current.lockDir === "x") setPhase("dragging");
        }
      }
      if (touchRef.current.lockDir === "x") {
        if (e.cancelable) e.preventDefault();
        setDragX(dx);
      }
    },
    [phase]
  );

  const onTouchEnd = useCallback(() => {
    if (touchRef.current.lockDir !== "x") {
      touchRef.current.lockDir = null;
      if (phase === "dragging") setPhase("idle");
      return;
    }
    const dx = dragX;
    const threshold = Math.max(46, containerWidth * 0.18);
    if (Math.abs(dx) > threshold) {
      const dir = dx < 0 ? 1 : -1;
      pendingDirRef.current = dir;
      setPhase("settling");
      setDragX(dir === 1 ? -containerWidth : containerWidth);
    } else {
      pendingDirRef.current = 0;
      setPhase("settling");
      setDragX(0);
    }
    touchRef.current.lockDir = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragX, containerWidth, phase]);

  const onTransitionEnd = useCallback(() => {
    if (phase !== "settling") return;
    if (pendingDirRef.current !== 0) onCommitDir(pendingDirRef.current);
    pendingDirRef.current = 0;
    setPhase("idle");
    setDragX(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, onCommitDir]);

  const trackStyle = {
    display: "flex",
    width: "300%",
    transform: `translateX(calc(-33.3333% + ${dragX}px))`,
    transition: phase === "settling" ? `transform 320ms ${EASE}` : "none",
    willChange: "transform",
  };

  return {
    containerRef,
    dragX,
    phase,
    trackStyle,
    onTransitionEnd,
    handlers: { onTouchStart, onTouchMove, onTouchEnd },
  };
}

/* ------------------------------------------------------------------ */
/* Tracks the actual visible viewport height. On mobile, opening the    */
/* keyboard shrinks window.visualViewport.height (but not 100vh/100dvh  */
/* in every browser) — bottom sheets use this instead of inset:0 so     */
/* they stay above the keyboard instead of being covered by it.         */
/* ------------------------------------------------------------------ */
function useViewportHeight() {
  const [height, setHeight] = useState(() => (typeof window !== "undefined" ? window.innerHeight : 800));
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => setHeight(vv ? vv.height : window.innerHeight);
    update();
    if (vv) {
      vv.addEventListener("resize", update);
      vv.addEventListener("scroll", update);
      return () => {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      };
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return height;
}

/* Scrolls a just-focused input above the keyboard once it finishes animating in. */
const keepFocusedInputVisible = (e) => {
  const el = e.target;
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
};
function HolidayDot() {
  return (
    <span
      style={{
        display: "inline-block",
        width: 5,
        height: 5,
        borderRadius: 999,
        background: COLOR.red,
        marginLeft: 3,
        verticalAlign: "middle",
      }}
    />
  );
}

const iconBtnStyle = {
  width: 38,
  height: 38,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "transparent",
  border: "none",
  borderRadius: 999,
};

/* ------------------------------------------------------------------ */
/* Font switcher                                                       */
/* ------------------------------------------------------------------ */
function FontSwitcher({ fontMode, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <button className="tap" onClick={() => setOpen((v) => !v)} style={iconBtnStyle} aria-label="글꼴 선택">
        <Type size={18} color={COLOR.ink} />
      </button>
      {open && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 39 }} onClick={() => setOpen(false)} />
          <div
            className="fade-slide-enter"
            style={{
              position: "absolute",
              top: 42,
              right: 0,
              background: COLOR.bg,
              border: `1px solid ${COLOR.lineStrong}`,
              borderRadius: 12,
              boxShadow: "0 6px 20px rgba(0,0,0,0.10)",
              padding: 6,
              zIndex: 40,
              width: 132,
            }}
          >
            {Object.entries(FONTS).map(([key, f]) => {
              const active = fontMode === key;
              return (
                <button
                  key={key}
                  className="tap"
                  onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "9px 10px",
                    background: active ? COLOR.chip : "transparent",
                    border: "none",
                    borderRadius: 8,
                    textAlign: "left",
                  }}
                >
                  <span style={{ fontFamily: f.stack, fontSize: 15, color: COLOR.ink }}>
                    {f.preview} <span style={{ fontSize: 11, fontFamily: FONTS.base.stack }}>{f.label}</span>
                  </span>
                  {active && <Check size={13} color={COLOR.ink} strokeWidth={3} />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Header                                                               */
/* ------------------------------------------------------------------ */
function WeeklyHeader({ windowStart, fontMode, onFontChange }) {
  const rangeEnd = addDays(windowStart, 2);
  return (
    <div style={{ padding: "14px 14px 6px", flexShrink: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button className="tap" style={iconBtnStyle} aria-label="메뉴">
          <Menu size={20} color={COLOR.ink} />
        </button>
        <div
          key={dateKey(windowStart)}
          className="fade-slide-enter"
          style={{ fontSize: 15, fontWeight: 700, letterSpacing: 0.2, color: COLOR.ink, fontFamily: "var(--font-display)" }}
        >
          {formatMD(windowStart)} – {formatMD(rangeEnd)}
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          <FontSwitcher fontMode={fontMode} onChange={onFontChange} />
          <button className="tap" style={iconBtnStyle} aria-label="달력">
            <Calendar size={18} color={COLOR.ink} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 7-day strip with sliding pill indicator                              */
/* ------------------------------------------------------------------ */
function DateNavigator({ weekDates, selectedDate, onSelectDate, windowStart }) {
  const containerRef = useRef(null);
  const itemRefs = useRef({});
  const [indicator, setIndicator] = useState({ x: 0, y: 0, ready: false });
  const windowKeys = new Set([0, 1, 2].map((i) => dateKey(addDays(windowStart, i))));

  useLayoutEffect(() => {
    const key = dateKey(selectedDate);
    const el = itemRefs.current[key];
    const cont = containerRef.current;
    if (el && cont) {
      const cr = cont.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      setIndicator({ x: er.left - cr.left, y: er.top - cr.top, ready: true });
    }
  }, [selectedDate, weekDates]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        display: "flex",
        justifyContent: "space-between",
        padding: "2px 10px 10px",
        flexShrink: 0,
        borderBottom: `1px solid ${COLOR.line}`,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 25,
          height: 25,
          borderRadius: 999,
          background: COLOR.ink,
          transform: `translate(${indicator.x}px, ${indicator.y}px)`,
          transition: indicator.ready ? `transform 340ms ${EASE}` : "none",
          opacity: indicator.ready ? 1 : 0,
          zIndex: 0,
          pointerEvents: "none",
        }}
      />
      {weekDates.map((d) => {
        const key = dateKey(d);
        const selected = key === dateKey(selectedDate);
        const inWindow = windowKeys.has(key);
        const holiday = isHoliday(d);
        return (
          <button
            key={key}
            className="tap"
            onClick={() => onSelectDate(d)}
            style={{
              background: "transparent",
              border: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 3,
              padding: "4px 5px",
              minWidth: 34,
              opacity: inWindow ? 1 : 0.32,
            }}
          >
            <span style={{ fontSize: 9, fontWeight: 600, color: holiday ? COLOR.red : COLOR.sub, letterSpacing: 0.5 }}>
              {WEEKDAY_KO[d.getDay()]}
            </span>
            <span
              ref={(el) => (itemRefs.current[key] = el)}
              style={{
                width: 25,
                height: 25,
                borderRadius: 999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 13,
                fontWeight: 700,
                color: selected ? "#fff" : holiday ? COLOR.red : COLOR.ink,
                position: "relative",
                zIndex: 1,
                transition: `color 200ms ${EASE}`,
              }}
            >
              {d.getDate()}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Time column                                                         */
/* ------------------------------------------------------------------ */
function TimeColumn() {
  const hours = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);
  return (
    <div style={{ width: TIME_COL_W, flexShrink: 0, position: "relative" }}>
      {hours.map((h, i) => (
        <div
          key={h}
          style={{
            position: "absolute",
            top: i * HOUR_H - 5,
            left: 0,
            width: "100%",
            textAlign: "right",
            paddingRight: 4,
            fontSize: 9,
            fontFamily: FONTS.base.stack,
            fontVariantNumeric: "tabular-nums",
            color: COLOR.sub,
          }}
        >
          {pad(h === 24 ? 24 : h)}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Day header labels (weekday + date)                                   */
/* ------------------------------------------------------------------ */
function DayLabelRow({ days }) {
  return (
    <div style={{ display: "flex" }}>
      <div style={{ width: TIME_COL_W, flexShrink: 0 }} />
      {days.map((d) => {
        const holiday = isHoliday(d);
        const WeatherIcon = weatherIconForDate(d);
        return (
          <div
            key={dateKey(d)}
            style={{ flex: 1, textAlign: "center", padding: "6px 0", borderLeft: `1px solid ${COLOR.line}` }}
          >
            <div style={{ fontSize: 9.5, fontWeight: 700, color: holiday ? COLOR.red : COLOR.sub, letterSpacing: 0.5 }}>
              {WEEKDAY_KO[d.getDay()]}
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: holiday ? COLOR.red : COLOR.ink,
                display: "inline-flex",
                alignItems: "center",
                fontFamily: "var(--font-display)",
              }}
            >
              {d.getDate()}
              {holiday && <HolidayDot />}
            </div>
            <WeatherIcon size={11} color={COLOR.sub} style={{ marginTop: 2 }} strokeWidth={1.6} />
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Collision-free layout: schedules keep their real time position;      */
/* todos are nudged down past any schedule (or earlier todo) they'd     */
/* otherwise overlap, so nothing ever visually collides.                */
/* ------------------------------------------------------------------ */
const TODO_ROW_H = 17;
const GAP = 2;

function layoutTodos(schedules, todos) {
  const occupied = schedules.map((s) => {
    const top = (timeToDecimal(s.start) - START_HOUR) * HOUR_H;
    const rawH = (timeToDecimal(s.end) - timeToDecimal(s.start)) * HOUR_H;
    return { top, bottom: top + Math.max(rawH, 20) };
  });
  const sorted = [...todos].sort((a, b) => a.hour - b.hour);
  const positions = {};
  sorted.forEach((td) => {
    let top = (td.hour - START_HOUR) * HOUR_H;
    let moved = true;
    while (moved) {
      moved = false;
      for (const block of occupied) {
        if (top < block.bottom && top + TODO_ROW_H > block.top) {
          top = block.bottom + GAP;
          moved = true;
        }
      }
    }
    positions[td.id] = top;
    occupied.push({ top, bottom: top + TODO_ROW_H });
  });
  return positions;
}

/* ------------------------------------------------------------------ */
/* Schedule block — long-press opens edit/delete; long-press + drag     */
/* lets the block be picked up and moved to a new time (15-min snap).   */
/* ------------------------------------------------------------------ */
function ScheduleBlock({ schedule, holiday, top, height, totalHeight, onOpenEdit, onMoveCommit }) {
  const [visualTop, setVisualTop] = useState(top);
  const [pressed, setPressed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const st = useRef({ timer: null, startY: 0, lastY: 0, activateY: 0, baseTop: top, longPressed: false, dragStarted: false });
  const duration = timeToDecimal(schedule.end) - timeToDecimal(schedule.start);

  useEffect(() => {
    if (!dragging) setVisualTop(top);
  }, [top, dragging]);

  const clearTimer = () => {
    if (st.current.timer) {
      clearTimeout(st.current.timer);
      st.current.timer = null;
    }
  };

  const onTouchStart = (e) => {
    const t = e.touches[0];
    st.current = {
      timer: null,
      startY: t.clientY,
      lastY: t.clientY,
      activateY: t.clientY,
      baseTop: top,
      longPressed: false,
      dragStarted: false,
    };
    st.current.timer = setTimeout(() => {
      st.current.longPressed = true;
      st.current.activateY = st.current.lastY; // anchor drag to *current* finger position, not the touch-down point
      setPressed(true);
      if (navigator.vibrate) navigator.vibrate(8);
    }, LONG_PRESS_MS);
  };

  const onTouchMove = (e) => {
    const t = e.touches[0];

    if (!st.current.longPressed) {
      // touch-action is "none" on this block (see below) so the browser won't
      // auto-scroll for touches that start here — forward the movement to the
      // nearest scroll container ourselves so it still feels like normal scrolling
      // right up until the long-press activates.
      const scrollEl = e.currentTarget.closest(".no-scrollbar");
      if (scrollEl) scrollEl.scrollTop -= t.clientY - st.current.lastY;
      st.current.lastY = t.clientY;
      // Only cancel the pending long-press for a clearly intentional scroll —
      // small natural finger drift while holding still shouldn't kill it.
      if (Math.abs(t.clientY - st.current.startY) > CANCEL_MOVE_PX) clearTimer();
      return;
    }

    st.current.lastY = t.clientY;
    const dy = t.clientY - st.current.activateY;
    if (!st.current.dragStarted && Math.abs(dy) > DRAG_ACTIVATE_PX) {
      st.current.dragStarted = true;
      setDragging(true);
    }
    if (st.current.dragStarted) {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      let raw = st.current.baseTop + dy;
      raw = Math.max(0, Math.min(raw, totalHeight - height));
      setVisualTop(Math.round(raw / SNAP_PX) * SNAP_PX);
    }
  };

  const onTouchEnd = (e) => {
    clearTimer();
    if (st.current.dragStarted) {
      e.stopPropagation();
      let newStartDec = START_HOUR + visualTop / HOUR_H;
      newStartDec = Math.min(newStartDec, END_HOUR - duration);
      onMoveCommit(schedule.id, decimalToTime(newStartDec), decimalToTime(newStartDec + duration));
    } else if (st.current.longPressed) {
      onOpenEdit(schedule);
    }
    setPressed(false);
    setDragging(false);
  };

  const onTouchCancel = () => {
    clearTimer();
    setPressed(false);
    setDragging(false);
    setVisualTop(top);
  };

  const liveStartDec = START_HOUR + visualTop / HOUR_H;

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        top: visualTop + 1,
        left: 3,
        right: 3,
        height: height - 2,
        background: holiday ? COLOR.redSoft : COLOR.chip,
        borderLeft: `3px solid ${holiday ? COLOR.red : COLOR.ink}`,
        borderRadius: 3,
        padding: "2px 5px",
        overflow: "hidden",
        boxSizing: "border-box",
        transform: pressed || dragging ? "scale(1.03)" : "scale(1)",
        boxShadow: dragging ? "0 6px 16px rgba(0,0,0,0.20)" : "none",
        zIndex: dragging ? 6 : 1,
        transition: dragging ? "none" : `transform 150ms ${EASE}, box-shadow 150ms ${EASE}, top 150ms ${EASE}`,
        // "none" (not "pan-y"): touch-action is decided once at touchstart and can't
        // change mid-gesture, so if this were pan-y the browser could commit to a
        // native scroll before our JS ever gets to preventDefault() the drag. We
        // take full manual control instead (see onTouchMove above).
        touchAction: "none",
        // Without these, a long-press is grabbed by the OS as "select text / copy"
        // (the callout menu you see when selecting text) instead of reaching our
        // long-press handler, which also cancels the drag before it can start.
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTouchCallout: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 600,
          color: COLOR.ink,
          lineHeight: 1.2,
          wordBreak: "break-word",
          fontFamily: "var(--font-display)",
        }}
      >
        {schedule.title}
      </div>
      {height > 30 && (
        <div style={{ fontSize: 8, color: COLOR.sub, marginTop: 1, fontFamily: FONTS.base.stack }}>
          {dragging ? `${decimalToTime(liveStartDec)}–${decimalToTime(liveStartDec + duration)}` : `${schedule.start}–${schedule.end}`}
        </div>
      )}
      {height > 40 && !dragging && (
        <GripVertical size={10} color={COLOR.chipBorder} style={{ position: "absolute", bottom: 2, right: 2 }} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Todo row — tap toggles done; long-press opens edit/delete sheet.     */
/* layout="absolute" (default) is used inside the time grid; layout="flow" */
/* renders as a normal full-width row for the standalone checklist.     */
/* ------------------------------------------------------------------ */
function TodoRow({ todo, top, onToggle, onOpenEdit, layout = "absolute" }) {
  const [pressed, setPressed] = useState(false);
  const st = useRef({ timer: null, startY: 0, longPressed: false, moved: false });

  const clearTimer = () => {
    if (st.current.timer) {
      clearTimeout(st.current.timer);
      st.current.timer = null;
    }
  };

  const onTouchStart = (e) => {
    const t = e.touches[0];
    st.current = { timer: null, startY: t.clientY, longPressed: false, moved: false };
    st.current.timer = setTimeout(() => {
      st.current.longPressed = true;
      setPressed(true);
      if (navigator.vibrate) navigator.vibrate(8);
      onOpenEdit(todo);
    }, LONG_PRESS_MS);
  };

  const onTouchMove = (e) => {
    const t = e.touches[0];
    const dy = t.clientY - st.current.startY;
    if (Math.abs(dy) > CANCEL_MOVE_PX) {
      st.current.moved = true;
      clearTimer();
    }
  };

  const onTouchEnd = () => {
    clearTimer();
    setPressed(false);
    if (!st.current.longPressed && !st.current.moved) onToggle();
  };

  const onTouchCancel = () => {
    clearTimer();
    setPressed(false);
  };

  const isFlow = layout === "flow";

  return (
    <div
      role="button"
      tabIndex={0}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
      onClick={(e) => e.stopPropagation()}
      className="tap"
      style={{
        ...(isFlow
          ? { position: "relative", width: "100%" }
          : { position: "absolute", top, height: TODO_ROW_H, left: 3, right: 3 }),
        display: "flex",
        alignItems: "center",
        gap: isFlow ? 8 : 4,
        padding: isFlow ? "9px 6px" : "2px 2px",
        borderRadius: isFlow ? 8 : 4,
        background: pressed ? COLOR.chip : "transparent",
        touchAction: "pan-y",
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTouchCallout: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        style={{
          width: isFlow ? 16 : 12,
          height: isFlow ? 16 : 12,
          borderRadius: 999,
          border: `1.5px solid ${todo.done ? COLOR.sub : COLOR.ink}`,
          background: todo.done ? COLOR.ink : "transparent",
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {todo.done && <Check size={isFlow ? 10 : 8} color="#fff" strokeWidth={3} />}
      </span>
      <span
        style={{
          fontSize: isFlow ? 13 : 10.5,
          color: todo.done ? COLOR.sub : COLOR.ink,
          opacity: todo.done ? 0.6 : 1,
          lineHeight: 1.3,
          fontFamily: "var(--font-display)",
        }}
      >
        {todo.title}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Day column                                                          */
/* ------------------------------------------------------------------ */
function DayColumn({ holiday, data, onToggleTodo, onOpenEdit, onMoveSchedule, onQuickAdd }) {
  const totalHeight = (END_HOUR - START_HOUR) * HOUR_H;
  const hourLines = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hourLines.push(h);
  const todoTops = useMemo(() => layoutTodos(data.schedules, data.todos), [data.schedules, data.todos]);
  // Only center a *lone todo* — it has no real duration, so nudging it doesn't
  // misrepresent anything. A schedule block's position must always match its
  // actual start/end against the time axis, or it looks like the time got
  // scrambled even though the stored start/end is correct.
  const soloTodo = data.schedules.length === 0 && data.todos.length === 1;

  const handleColumnTap = (e) => {
    if (!onQuickAdd) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relativeY = e.clientY - rect.top;
    const rawHour = START_HOUR + relativeY / HOUR_H;
    const snappedHour = Math.min(Math.round(rawHour * 2) / 2, END_HOUR - 1);
    onQuickAdd(snappedHour);
  };

  return (
    <div
      onClick={handleColumnTap}
      style={{ flex: 1, position: "relative", borderLeft: `1px solid ${COLOR.line}`, height: totalHeight }}
    >
      {hourLines.map((h, i) => (
        <div key={h} style={{ position: "absolute", top: i * HOUR_H, left: 0, right: 0, borderTop: `1px solid ${COLOR.line}` }} />
      ))}

      {data.schedules.map((s) => {
        const top = (timeToDecimal(s.start) - START_HOUR) * HOUR_H;
        const rawH = (timeToDecimal(s.end) - timeToDecimal(s.start)) * HOUR_H;
        const height = Math.max(rawH, 20);
        return (
          <ScheduleBlock
            key={s.id}
            schedule={s}
            holiday={holiday}
            top={top}
            height={height}
            totalHeight={totalHeight}
            onOpenEdit={(record) => onOpenEdit("schedule", record)}
            onMoveCommit={(id, start, end) => onMoveSchedule(id, start, end)}
          />
        );
      })}

      {data.todos.map((td) => {
        const rawTop = todoTops[td.id];
        const top = soloTodo ? (totalHeight - TODO_ROW_H) / 2 : rawTop;
        return (
          <TodoRow
            key={td.id}
            todo={td}
            top={top}
            onToggle={() => onToggleTodo(td.id)}
            onOpenEdit={(record) => onOpenEdit("todo", record)}
          />
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Three-day planner — synced drag-swipe header + grid                  */
/* ------------------------------------------------------------------ */
function ThreeDayPlanner({ windowStart, dataMap, onToggleTodo, onWindowChange, onOpenEdit, onMoveSchedule, onQuickAdd }) {
  const onCommitDir = useCallback((dir) => onWindowChange(addDays(windowStart, dir * 3)), [windowStart, onWindowChange]);
  const { containerRef, dragX, phase, trackStyle, onTransitionEnd, handlers } = useDragSwipe({ onCommitDir });

  const prevDays = [0, 1, 2].map((i) => addDays(addDays(windowStart, -3), i));
  const currDays = [0, 1, 2].map((i) => addDays(windowStart, i));
  const nextDays = [0, 1, 2].map((i) => addDays(addDays(windowStart, 3), i));

  const headerTrackStyle = {
    display: "flex",
    width: "300%",
    transform: `translateX(calc(-33.3333% + ${dragX}px))`,
    transition: phase === "settling" ? `transform 320ms ${EASE}` : "none",
  };

  const renderGridPanel = (days) => (
    <div key={dateKey(days[0])} style={{ width: "33.3333%", flexShrink: 0, display: "flex" }}>
      <TimeColumn />
      {days.map((d) => {
        const key = dateKey(d);
        return (
          <DayColumn
            key={key}
            holiday={isHoliday(d)}
            data={dataMap[key] || { schedules: [], todos: [] }}
            onToggleTodo={(todoId) => onToggleTodo(key, todoId)}
            onOpenEdit={(kind, record) => onOpenEdit(key, kind, record)}
            onMoveSchedule={(id, start, end) => onMoveSchedule(key, id, start, end)}
            onQuickAdd={(hour) => onQuickAdd(key, hour)}
          />
        );
      })}
    </div>
  );

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div style={{ overflow: "hidden", flexShrink: 0, borderBottom: `1px solid ${COLOR.lineStrong}` }}>
        <div style={headerTrackStyle}>
          <div style={{ width: "33.3333%", flexShrink: 0 }}>
            <DayLabelRow days={prevDays} />
          </div>
          <div style={{ width: "33.3333%", flexShrink: 0 }}>
            <DayLabelRow days={currDays} />
          </div>
          <div style={{ width: "33.3333%", flexShrink: 0 }}>
            <DayLabelRow days={nextDays} />
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        className="no-scrollbar"
        {...handlers}
        style={{ flex: 1, overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", touchAction: "pan-y" }}
      >
        <div onTransitionEnd={onTransitionEnd} style={trackStyle}>
          {renderGridPanel(prevDays)}
          {renderGridPanel(currDays)}
          {renderGridPanel(nextDays)}
        </div>
        <div style={{ height: 110 }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Plan (daily detail) screen                                          */
/* ------------------------------------------------------------------ */
function DailyPlanner({ date, data, onToggleTodo, onOpenEdit, onMoveSchedule, onQuickAdd }) {
  const holiday = isHoliday(date);
  const key = dateKey(date);
  return (
    <div className="no-scrollbar" style={{ flex: 1, overflowY: "auto" }}>
      <div key={dateKey(date)} className="fade-slide-enter" style={{ padding: "16px 16px 8px" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: holiday ? COLOR.red : COLOR.sub, letterSpacing: 0.5 }}>
          {WEEKDAY_KO[date.getDay()]}
        </div>
        <div
          style={{
            fontSize: 24,
            fontWeight: 800,
            color: holiday ? COLOR.red : COLOR.ink,
            display: "flex",
            alignItems: "center",
            fontFamily: "var(--font-display)",
          }}
        >
          {formatMD(date)}
          {holiday && <HolidayDot />}
        </div>
      </div>
      <div style={{ display: "flex", padding: "0 16px 110px" }}>
        <TimeColumn />
        <DayColumn
          holiday={holiday}
          data={data}
          onToggleTodo={(id) => onToggleTodo(key, id)}
          onOpenEdit={(kind, record) => onOpenEdit(key, kind, record)}
          onMoveSchedule={(id, start, end) => onMoveSchedule(key, id, start, end)}
          onQuickAdd={(hour) => onQuickAdd(key, hour)}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Memo screen                                                         */
/* ------------------------------------------------------------------ */
function WeekChecklist({ weekDates, dataMap, onToggleTodo, onOpenEdit }) {
  const days = weekDates
    .map((d) => {
      const key = dateKey(d);
      const todos = (dataMap[key]?.todos || []).slice().sort((a, b) => a.hour - b.hour);
      return { date: d, key, todos };
    })
    .filter((d) => d.todos.length > 0);

  const total = days.reduce((sum, d) => sum + d.todos.length, 0);
  const done = days.reduce((sum, d) => sum + d.todos.filter((t) => t.done).length, 0);

  return (
    <div style={{ marginBottom: 22 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 13,
          fontWeight: 700,
          color: COLOR.ink,
          marginBottom: 10,
          fontFamily: "var(--font-display)",
        }}
      >
        <ListChecks size={14} color={COLOR.ink} strokeWidth={1.8} />
        이번 주 체크리스트
        {total > 0 && (
          <span style={{ fontSize: 11, color: COLOR.sub, fontWeight: 400 }}>
            {done}/{total} 완료
          </span>
        )}
      </div>

      {days.length === 0 ? (
        <div style={{ fontSize: 12, color: COLOR.sub, padding: "4px 2px" }}>이번 주에 등록된 할 일이 없어요.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {days.map(({ date, key, todos }) => {
            const holiday = isHoliday(date);
            return (
              <div key={key}>
                <div
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: holiday ? COLOR.red : COLOR.sub,
                    letterSpacing: 0.4,
                    marginBottom: 2,
                  }}
                >
                  {WEEKDAY_KO[date.getDay()]} {formatMD(date)}
                </div>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {todos.map((td) => (
                    <TodoRow
                      key={td.id}
                      todo={td}
                      layout="flow"
                      onToggle={() => onToggleTodo(key, td.id)}
                      onOpenEdit={(record) => onOpenEdit(key, "todo", record)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WeeklyMemo({ weekStart, weekDates, dataMap, onToggleTodo, onOpenEdit }) {
  const weekKey = dateKey(weekStart);
  const sections = [
    { key: "goal", label: "이번 주 목표", Icon: Target },
    { key: "must", label: "꼭 해야 할 일", Icon: ListChecks },
    { key: "buy", label: "사고 싶은 것", Icon: ShoppingBag },
    { key: "note", label: "메모", Icon: PenLine },
    { key: "next", label: "다음 주에 할 일", Icon: CalendarClock },
  ];
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(null); // section key currently saving

  useEffect(() => {
    let cancelled = false;
    fetchMemo(weekKey)
      .then((data) => {
        if (!cancelled) setValues(data);
      })
      .catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, [weekKey]);

  const handleBlur = (key) => {
    setSaving(key);
    saveMemoSection(weekKey, key, values[key] || "")
      .catch((err) => console.error(err))
      .finally(() => setSaving(null));
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 110px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: COLOR.sub, letterSpacing: 1 }}>THIS WEEK</div>
        <BearDoodle size={20} color={COLOR.ink} />
      </div>

      <WeekChecklist weekDates={weekDates} dataMap={dataMap} onToggleTodo={onToggleTodo} onOpenEdit={onOpenEdit} />

      {sections.map((s) => (
        <div key={s.key} style={{ marginBottom: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              fontWeight: 700,
              color: COLOR.ink,
              marginBottom: 6,
              fontFamily: "var(--font-display)",
            }}
          >
            <s.Icon size={14} color={COLOR.ink} strokeWidth={1.8} />
            {s.label}
            {saving === s.key && <span style={{ fontSize: 10, color: COLOR.sub, fontWeight: 400 }}>저장 중…</span>}
          </div>
          <textarea
            value={values[s.key] || ""}
            onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))}
            onBlur={() => handleBlur(s.key)}
            placeholder="자유롭게 적어보세요"
            rows={3}
            style={{
              width: "100%",
              boxSizing: "border-box",
              border: `1px solid ${COLOR.line}`,
              borderRadius: 6,
              padding: "10px 12px",
              fontSize: 13,
              color: COLOR.ink,
              resize: "none",
              fontFamily: "var(--font-display)",
            }}
          />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Add sheet                                                            */
/* ------------------------------------------------------------------ */
function AddSheet({ onClose, onAddTodo, onAddSchedule, context }) {
  const { dateKey: defaultDateKey, mode: initialMode = null, start: initialStart, end: initialEnd } = context;
  const [mode, setMode] = useState(initialMode);
  const [title, setTitle] = useState("");
  const [hour, setHour] = useState(9);
  const [start, setStart] = useState(initialStart || "09:00");
  const [end, setEnd] = useState(initialEnd || "10:00");
  const [show, setShow] = useState(false);
  const vh = useViewportHeight();

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShow(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const close = () => {
    setShow(false);
    setTimeout(onClose, 180);
  };

  const submit = () => {
    if (!title.trim()) return;
    if (mode === "todo") onAddTodo(defaultDateKey, { title, hour: Number(hour), done: false });
    if (mode === "schedule") onAddSchedule(defaultDateKey, { title, start, end });
    close();
  };

  // Keep the block's duration stable when the start time changes, so an old
  // leftover end time can't silently create a much longer range than intended.
  const handleStartChange = (newStart) => {
    const duration = timeToDecimal(end) - timeToDecimal(start);
    setStart(newStart);
    setEnd(decimalToTime(Math.min(timeToDecimal(newStart) + (duration > 0 ? duration : 1), END_HOUR)));
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: vh,
        background: "rgba(0,0,0,0.35)",
        opacity: show ? 1 : 0,
        transition: `opacity 200ms ${EASE}`,
        zIndex: 50,
        display: "flex",
        alignItems: "flex-end",
      }}
      onClick={close}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxHeight: "88%",
          overflowY: "auto",
          background: COLOR.bg,
          borderRadius: "16px 16px 0 0",
          padding: "16px 18px 28px",
          boxSizing: "border-box",
          transform: show ? "translateY(0)" : "translateY(100%)",
          transition: `transform 260ms ${EASE}`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: COLOR.ink, fontFamily: "var(--font-display)" }}>
            {mode === "todo" ? "할 일 추가" : mode === "schedule" ? "일정 추가" : "추가하기"}
          </span>
          <button className="tap" onClick={close} style={{ background: "transparent", border: "none" }}>
            <X size={20} color={COLOR.ink} />
          </button>
        </div>

        {!mode && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[
              ["schedule", "일정 추가"],
              ["todo", "할 일 추가"],
            ].map(([m, label]) => (
              <button
                key={m}
                className="tap"
                onClick={() => setMode(m)}
                style={{
                  padding: "14px 16px",
                  borderRadius: 10,
                  border: `1px solid ${COLOR.line}`,
                  background: COLOR.chip,
                  fontSize: 14,
                  fontWeight: 600,
                  color: COLOR.ink,
                  textAlign: "left",
                  fontFamily: "var(--font-display)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {mode && (
          <div className="fade-slide-enter" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onFocus={keepFocusedInputVisible} placeholder="제목" style={inputStyle} />
            {mode === "todo" ? (
              <label style={{ fontSize: 12, color: COLOR.sub }}>
                시간대
                <select value={hour} onChange={(e) => setHour(e.target.value)} style={{ ...inputStyle, marginTop: 4 }}>
                  {Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i).map((h) => (
                    <option key={h} value={h}>
                      {pad(h)}:00
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div style={{ display: "flex", gap: 10 }}>
                <label style={{ fontSize: 12, color: COLOR.sub, flex: 1 }}>
                  시작
                  <input type="time" value={start} onChange={(e) => handleStartChange(e.target.value)} style={{ ...inputStyle, marginTop: 4 }} />
                </label>
                <label style={{ fontSize: 12, color: COLOR.sub, flex: 1 }}>
                  종료
                  <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} style={{ ...inputStyle, marginTop: 4 }} />
                </label>
              </div>
            )}
            <button
              className="tap"
              onClick={submit}
              style={{
                marginTop: 4,
                background: COLOR.ink,
                color: "#fff",
                border: "none",
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              저장
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  border: `1px solid ${COLOR.line}`,
  borderRadius: 8,
  padding: "10px 12px",
  fontSize: 14,
  color: COLOR.ink,
  fontFamily: "var(--font-display)",
};

/* ------------------------------------------------------------------ */
/* Record edit / delete sheet — opened by long-pressing a todo or a     */
/* schedule block.                                                      */
/* ------------------------------------------------------------------ */
function RecordEditSheet({ kind, record, onClose, onSave, onDelete }) {
  const [title, setTitle] = useState(record.title);
  const [hour, setHour] = useState(record.hour ?? 9);
  const [start, setStart] = useState(record.start ?? "09:00");
  const [end, setEnd] = useState(record.end ?? "10:00");
  const [show, setShow] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const vh = useViewportHeight();

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShow(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const close = () => {
    setShow(false);
    setTimeout(onClose, 180);
  };

  const save = () => {
    if (!title.trim()) return;
    if (kind === "todo") onSave({ title, hour: Number(hour) });
    else onSave({ title, start, end });
  };

  const handleStartChange = (newStart) => {
    const duration = timeToDecimal(end) - timeToDecimal(start);
    setStart(newStart);
    setEnd(decimalToTime(Math.min(timeToDecimal(newStart) + (duration > 0 ? duration : 1), END_HOUR)));
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: vh,
        background: "rgba(0,0,0,0.35)",
        opacity: show ? 1 : 0,
        transition: `opacity 200ms ${EASE}`,
        zIndex: 55,
        display: "flex",
        alignItems: "flex-end",
      }}
      onClick={close}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxHeight: "88%",
          overflowY: "auto",
          background: COLOR.bg,
          borderRadius: "16px 16px 0 0",
          padding: "16px 18px 28px",
          boxSizing: "border-box",
          transform: show ? "translateY(0)" : "translateY(100%)",
          transition: `transform 260ms ${EASE}`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: COLOR.ink, fontFamily: "var(--font-display)" }}>
            {kind === "todo" ? "할 일 수정" : "일정 수정"}
          </span>
          <button className="tap" onClick={close} style={{ background: "transparent", border: "none" }}>
            <X size={20} color={COLOR.ink} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onFocus={keepFocusedInputVisible} placeholder="제목" style={inputStyle} />
          {kind === "todo" ? (
            <label style={{ fontSize: 12, color: COLOR.sub }}>
              시간대
              <select value={hour} onChange={(e) => setHour(e.target.value)} style={{ ...inputStyle, marginTop: 4 }}>
                {Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i).map((h) => (
                  <option key={h} value={h}>
                    {pad(h)}:00
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div style={{ display: "flex", gap: 10 }}>
              <label style={{ fontSize: 12, color: COLOR.sub, flex: 1 }}>
                시작
                <input type="time" value={start} onChange={(e) => handleStartChange(e.target.value)} style={{ ...inputStyle, marginTop: 4 }} />
              </label>
              <label style={{ fontSize: 12, color: COLOR.sub, flex: 1 }}>
                종료
                <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} style={{ ...inputStyle, marginTop: 4 }} />
              </label>
            </div>
          )}

          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button
              className="tap"
              onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
              style={{
                flex: 1,
                background: confirmDelete ? COLOR.red : "#fff",
                color: confirmDelete ? "#fff" : COLOR.red,
                border: `1px solid ${COLOR.red}`,
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              {confirmDelete ? "삭제 확정" : "삭제"}
            </button>
            <button
              className="tap"
              onClick={save}
              style={{
                flex: 1.4,
                background: COLOR.ink,
                color: "#fff",
                border: "none",
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              저장
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom navigation                                                    */
/* ------------------------------------------------------------------ */
function BottomNavigation({ active, onChange }) {
  const tabs = [
    { key: "week", label: "Week", Icon: Calendar },
    { key: "plan", label: "Plan", Icon: ListChecks },
    { key: "memo", label: "Memo", Icon: PenLine },
    { key: "me", label: "Me", Icon: User },
  ];
  const containerRef = useRef(null);
  const itemRefs = useRef({});
  const [indicator, setIndicator] = useState({ x: 0, w: 0, ready: false });

  useLayoutEffect(() => {
    const el = itemRefs.current[active];
    const cont = containerRef.current;
    if (el && cont) {
      const cr = cont.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      setIndicator({ x: er.left - cr.left, w: er.width, ready: true });
    }
  }, [active]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        display: "flex",
        borderTop: `1px solid ${COLOR.line}`,
        background: COLOR.bg,
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        zIndex: 20,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          height: 2,
          width: indicator.w,
          background: COLOR.ink,
          transform: `translateX(${indicator.x}px)`,
          transition: indicator.ready ? `transform 280ms ${EASE}, width 280ms ${EASE}` : "none",
          pointerEvents: "none",
        }}
      />
      {tabs.map((t) => (
        <button
          key={t.key}
          ref={(el) => (itemRefs.current[t.key] = el)}
          className="tap"
          onClick={() => onChange(t.key)}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            background: "transparent",
            border: "none",
            padding: "16px 0 14px",
            fontSize: 11,
            fontWeight: 700,
            color: active === t.key ? COLOR.ink : COLOR.sub,
            letterSpacing: 0.3,
          }}
        >
          <t.Icon size={20} strokeWidth={active === t.key ? 2.1 : 1.7} color={active === t.key ? COLOR.ink : COLOR.sub} />
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App root                                                             */
/* ------------------------------------------------------------------ */
export default function Planner({ user, onSignOut }) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [dataMap, setDataMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(today);
  const [windowStart, setWindowStart] = useState(() => addDays(today, -(today.getDay() === 0 ? 6 : today.getDay() - 1)));
  const [tab, setTab] = useState("week");
  const [addContext, setAddContext] = useState(null); // null | { dateKey, mode?, start?, end? }
  const [fontMode, setFontMode] = useState("base");
  const [editTarget, setEditTarget] = useState(null); // { dayKey, kind: 'todo'|'schedule', record }

  // Load a generous window of real data once on mount. For a personal planner
  // this is small enough to just keep in memory; widen the range here if needed.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRangeAsDataMap(dateKey(addDays(today, -30)), dateKey(addDays(today, 60)))
      .then((map) => {
        if (!cancelled) setDataMap(map);
      })
      .catch((err) => console.error("[planner] 데이터 불러오기 실패:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [today]);

  const weekDates = useMemo(() => {
    const monday = addDays(windowStart, -(windowStart.getDay() === 0 ? 6 : windowStart.getDay() - 1));
    return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  }, [windowStart]);

  const toggleTodo = useCallback((key, todoId) => {
    let newDone;
    setDataMap((prev) => {
      const day = prev[key];
      if (!day) return prev;
      return {
        ...prev,
        [key]: {
          ...day,
          todos: day.todos.map((t) => {
            if (t.id !== todoId) return t;
            newDone = !t.done;
            return { ...t, done: newDone };
          }),
        },
      };
    });
    updateTodoRow(todoId, { done: newDone }).catch((err) => console.error(err));
  }, []);

  const addTodo = useCallback(async (key, todo) => {
    try {
      const saved = await insertTodo(key, todo);
      setDataMap((prev) => {
        const day = prev[key] || { schedules: [], todos: [] };
        return { ...prev, [key]: { ...day, todos: [...day.todos, saved] } };
      });
    } catch (err) {
      console.error(err);
      alert("할 일 추가에 실패했어요: " + err.message);
    }
  }, []);

  const addSchedule = useCallback(async (key, schedule) => {
    try {
      const saved = await insertSchedule(key, schedule);
      setDataMap((prev) => {
        const day = prev[key] || { schedules: [], todos: [] };
        return { ...prev, [key]: { ...day, schedules: [...day.schedules, saved] } };
      });
    } catch (err) {
      console.error(err);
      alert("일정 추가에 실패했어요: " + err.message);
    }
  }, []);

  const updateTodo = useCallback((key, todoId, patch) => {
    setDataMap((prev) => {
      const day = prev[key];
      if (!day) return prev;
      return { ...prev, [key]: { ...day, todos: day.todos.map((t) => (t.id === todoId ? { ...t, ...patch } : t)) } };
    });
    updateTodoRow(todoId, patch).catch((err) => console.error(err));
  }, []);

  const deleteTodo = useCallback((key, todoId) => {
    setDataMap((prev) => {
      const day = prev[key];
      if (!day) return prev;
      return { ...prev, [key]: { ...day, todos: day.todos.filter((t) => t.id !== todoId) } };
    });
    deleteTodoRow(todoId).catch((err) => console.error(err));
  }, []);

  const updateSchedule = useCallback((key, scheduleId, patch) => {
    setDataMap((prev) => {
      const day = prev[key];
      if (!day) return prev;
      return { ...prev, [key]: { ...day, schedules: day.schedules.map((s) => (s.id === scheduleId ? { ...s, ...patch } : s)) } };
    });
    updateScheduleRow(scheduleId, patch).catch((err) => console.error(err));
  }, []);

  const deleteSchedule = useCallback((key, scheduleId) => {
    setDataMap((prev) => {
      const day = prev[key];
      if (!day) return prev;
      return { ...prev, [key]: { ...day, schedules: day.schedules.filter((s) => s.id !== scheduleId) } };
    });
    deleteScheduleRow(scheduleId).catch((err) => console.error(err));
  }, []);

  const moveSchedule = useCallback((key, scheduleId, start, end) => updateSchedule(key, scheduleId, { start, end }), [updateSchedule]);

  const openEdit = useCallback((key, kind, record) => setEditTarget({ dayKey: key, kind, record }), []);
  const closeEdit = useCallback(() => setEditTarget(null), []);

  const selectDate = useCallback((d) => {
    setSelectedDate(d);
    setWindowStart(d);
  }, []);

  // Any change to the 3-day window (swipe, arrows, etc.) must also move the
  // selected-date indicator so the black circle always matches what's shown.
  const changeWindow = useCallback((newStart) => {
    setWindowStart(newStart);
    setSelectedDate(newStart);
  }, []);

  const openQuickAdd = useCallback((key, hourDecimal) => {
    const dayDate = new Date(`${key}T00:00:00`);
    setSelectedDate(dayDate);
    const endDecimal = Math.min(hourDecimal + 1, END_HOUR);
    setAddContext({
      dateKey: key,
      mode: "schedule",
      start: decimalToTime(hourDecimal),
      end: decimalToTime(endDecimal),
    });
  }, []);

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 430,
        margin: "0 auto",
        height: "100dvh",
        background: COLOR.bg,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: FONTS.base.stack,
        position: "relative",
        "--font-display": FONTS[fontMode].stack,
      }}
    >
      <GlobalStyle />

      {tab === "week" && (
        <>
          <WeeklyHeader windowStart={windowStart} fontMode={fontMode} onFontChange={setFontMode} />
          <DateNavigator weekDates={weekDates} selectedDate={selectedDate} windowStart={windowStart} onSelectDate={selectDate} />
          <ThreeDayPlanner
            windowStart={windowStart}
            dataMap={dataMap}
            onToggleTodo={toggleTodo}
            onWindowChange={changeWindow}
            onOpenEdit={openEdit}
            onMoveSchedule={moveSchedule}
            onQuickAdd={openQuickAdd}
          />
        </>
      )}

      {tab === "plan" && (
        <DailyPlanner
          date={selectedDate}
          data={dataMap[dateKey(selectedDate)] || { schedules: [], todos: [] }}
          onToggleTodo={toggleTodo}
          onOpenEdit={openEdit}
          onMoveSchedule={moveSchedule}
          onQuickAdd={openQuickAdd}
        />
      )}

      {tab === "memo" && (
        <WeeklyMemo
          weekStart={weekDates[0]}
          weekDates={weekDates}
          dataMap={dataMap}
          onToggleTodo={toggleTodo}
          onOpenEdit={openEdit}
        />
      )}

      {tab === "me" && (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: 24,
          }}
        >
          <BearDoodle size={30} color={COLOR.sub} />
          <span style={{ fontSize: 13, color: COLOR.sub, fontFamily: "var(--font-display)" }}>{user?.email}</span>
          <button
            className="tap"
            onClick={onSignOut}
            style={{
              marginTop: 8,
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: "transparent",
              border: `1px solid ${COLOR.line}`,
              borderRadius: 10,
              padding: "10px 18px",
              fontSize: 13,
              fontWeight: 700,
              color: COLOR.ink,
            }}
          >
            <LogOut size={14} />
            로그아웃
          </button>
        </div>
      )}

      {(tab === "week" || tab === "plan") && (
        <button
          className="tap"
          onClick={() => setAddContext({ dateKey: dateKey(selectedDate) })}
          style={{
            position: "fixed",
            right: 18,
            bottom: 92,
            width: 52,
            height: 52,
            borderRadius: 999,
            background: COLOR.ink,
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 2px 10px rgba(0,0,0,0.18)",
            zIndex: 25,
          }}
          aria-label="추가"
        >
          <Plus size={22} color="#fff" />
        </button>
      )}

      {addContext && (
        <AddSheet onClose={() => setAddContext(null)} onAddTodo={addTodo} onAddSchedule={addSchedule} context={addContext} />
      )}

      {editTarget && (
        <RecordEditSheet
          kind={editTarget.kind}
          record={editTarget.record}
          onClose={closeEdit}
          onSave={(patch) => {
            if (editTarget.kind === "todo") updateTodo(editTarget.dayKey, editTarget.record.id, patch);
            else updateSchedule(editTarget.dayKey, editTarget.record.id, patch);
            closeEdit();
          }}
          onDelete={() => {
            if (editTarget.kind === "todo") deleteTodo(editTarget.dayKey, editTarget.record.id);
            else deleteSchedule(editTarget.dayKey, editTarget.record.id);
            closeEdit();
          }}
        />
      )}

      <BottomNavigation active={tab} onChange={setTab} />
    </div>
  );
}
