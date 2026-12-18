import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { authApi } from '../Api.jsx';
import { useGameWebSocket } from '../hooks/useGameWebSocket.js';
import { useCamera, ZOOM_MIN, ZOOM_MAX, clamp } from '../hooks/useCamera.js';
import TokenTemplateModal from '../components/TokenTemplateModal.jsx';
import DiceTray from '../components/DiceTray.jsx';
import { DICE_COLORS } from '../components/diceUtils.js';
import '../styles/GameTable_style.css';

// ─── Constants ────────────────────────────────────────────────────────────────
const DICE_TYPES    = [4, 6, 8, 10, 12, 20, 100];
const rollDice      = (sides) => Math.floor(Math.random() * sides) + 1;
const MAX_POOL_DICE = 20;
const DICE_POPUP_MS = 3500;   // how long someone else's roll stays on screen after the dice settle
const poolLabel = (pool, mod) => {
    const parts = DICE_TYPES.filter((s) => pool[s]).map((s) => `${pool[s] > 1 ? pool[s] : ''}d${s}`);
    return parts.join('+') + (mod ? (mod > 0 ? `+${mod}` : `${mod}`) : '');
};
const TOKEN_STAT_KEYS = [['str', 'СИЛ'], ['dex', 'СПР'], ['con', 'ТІЛ'], ['int', 'ІНТ'], ['wis', 'МУД'], ['chr', 'ХАР']];

function extractVideoId(url) {
    const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
}

// Token/map image src is persisted in Scene.tokens JSON, so old records can still
// carry an absolute URL baked with a host that's no longer valid (server IP/domain
// changed since upload, e.g. after restoring a backup onto a different host). Media
// is always same-origin (nginx serves /media/ directly), so re-deriving a
// same-origin-relative path here self-heals both old and new records.
function resolveMediaSrc(src) {
    if (!src) return src;
    const idx = src.indexOf('/media/');
    return idx === -1 ? src : src.slice(idx);
}

async function fetchYouTubeTitle(videoId) {
    try {
        const res  = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
        const data = await res.json();
        return data.title || videoId;
    } catch { return videoId; }
}
const GRID_DEFAULTS     = { enabled: true, snap: false, size: 60, color: 'rgba(255,255,255,0.08)', type: 'square', background: '' };
const WALL_SNAP_PX      = 16;
const CALENDAR_DEFAULTS = { year: 1490, month: 3, day: 15, hour: 8 };
const PING_COLORS = ['#ffc400', '#64b5f6', '#81c784', '#ff8a65', '#ba68c8', '#4dd0e1', '#f06292', '#aed581'];

const MOON_PHASES = [
    { icon: '🌑', name: 'Новий місяць'  },
    { icon: '🌒', name: 'Молодик'       },
    { icon: '🌓', name: 'Перша чверть'  },
    { icon: '🌔', name: 'Прибуваючий'   },
    { icon: '🌕', name: 'Повний місяць' },
    { icon: '🌖', name: 'Спадаючий'     },
    { icon: '🌗', name: 'Остання чверть'},
    { icon: '🌘', name: 'Старий місяць' },
];
const MOON_CYCLE  = 29; // ~29.5 Earth days, fixed
const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES   = ['','Січень','Лютий','Березень','Квітень','Травень','Червень',
                          'Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];

function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

function getDaysInMonth(month, year) {
    return month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month];
}

function totalDaysBefore(year, month) {
    let d = (year - 1) * 365 + Math.floor((year - 1) / 4) - Math.floor((year - 1) / 100) + Math.floor((year - 1) / 400);
    for (let m = 1; m < month; m++) d += getDaysInMonth(m, year);
    return d;
}

function getMoonPhase(cal) {
    const total   = totalDaysBefore(cal.year, cal.month) + cal.day - 1;
    const moonDay = ((total % MOON_CYCLE) + MOON_CYCLE) % MOON_CYCLE;
    const phaseIdx = Math.floor(moonDay / MOON_CYCLE * 8);
    return { ...MOON_PHASES[phaseIdx], moonDay: moonDay + 1 };
}

// ─── 2D Visibility (shadow casting) — works with polyline walls ───────────────
function raySegmentIntersect(ox, oy, dx, dy, x1, y1, x2, y2) {
    const wx = x2 - x1, wy = y2 - y1;
    const denom = dx * wy - dy * wx;
    if (Math.abs(denom) < 1e-10) return null;
    const tx = x1 - ox, ty = y1 - oy;
    const t = (tx * wy - ty * wx) / denom;
    const s = (tx * dy - ty * dx) / denom;
    if (t < 0 || s < 0 || s > 1) return null;
    return t;
}

function wallToSegments(wall) {
    const result = [];
    for (let i = 0; i < wall.pts.length - 1; i++) {
        const a = wall.pts[i], b = wall.pts[i + 1];
        result.push([a.x, a.y, b.x, b.y]);
    }
    return result;
}

function computeVisibilityPolygon(ox, oy, radius, polyWalls) {
    const segs = polyWalls.flatMap(wallToSegments);
    const angles = [];
    polyWalls.forEach(w => {
        w.pts.forEach(({ x, y }) => {
            const a = Math.atan2(y - oy, x - ox);
            angles.push(a - 0.0001, a, a + 0.0001);
        });
    });
    for (let i = 0; i < 72; i++) angles.push((i / 72) * Math.PI * 2 - Math.PI);

    const points = [];
    angles.forEach(angle => {
        const dx = Math.cos(angle), dy = Math.sin(angle);
        let minT = radius;
        segs.forEach(([x1, y1, x2, y2]) => {
            const t = raySegmentIntersect(ox, oy, dx, dy, x1, y1, x2, y2);
            if (t !== null && t < minT) minT = t;
        });
        points.push({ x: ox + dx * minT, y: oy + dy * minT, angle });
    });
    points.sort((a, b) => a.angle - b.angle);
    return points;
}

// ─── Wall collision (segment vs AABB + point-in-polygon) ─────────────────────
function segmentCrossesRect(ax, ay, bx, by, rx, ry, rw, rh) {
    if (Math.max(ax, bx) < rx || Math.min(ax, bx) > rx + rw) return false;
    if (Math.max(ay, by) < ry || Math.min(ay, by) > ry + rh) return false;
    const inside = (px, py) => px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
    if (inside(ax, ay) || inside(bx, by)) return true;
    const dx = bx - ax, dy = by - ay;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-10) return false;
    const ndx = dx / len, ndy = dy / len;
    const edge = (ex1, ey1, ex2, ey2) => {
        const t = raySegmentIntersect(ax, ay, ndx, ndy, ex1, ey1, ex2, ey2);
        return t !== null && t <= len;
    };
    return edge(rx, ry, rx + rw, ry) || edge(rx + rw, ry, rx + rw, ry + rh) ||
           edge(rx + rw, ry + rh, rx, ry + rh) || edge(rx, ry + rh, rx, ry);
}

// Ray casting: true if point (px,py) is inside polygon defined by pts array
function pointInPolygon(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i].x, yi = pts[i].y;
        const xj = pts[j].x, yj = pts[j].y;
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) {
            inside = !inside;
        }
    }
    return inside;
}

// A wall is a closed polygon if its first and last points are the same (within 2px)
function isClosedWall(wall) {
    if (wall.pts.length < 3) return false;
    const first = wall.pts[0], last = wall.pts[wall.pts.length - 1];
    const dx = first.x - last.x, dy = first.y - last.y;
    return Math.sqrt(dx * dx + dy * dy) < 2;
}

function wallBlocksRect(wall, rx, ry, rw, rh) {
    // Existing check: any wall segment crosses the token AABB
    for (let i = 0; i < wall.pts.length - 1; i++) {
        const a = wall.pts[i], b = wall.pts[i + 1];
        if (segmentCrossesRect(a.x, a.y, b.x, b.y, rx, ry, rw, rh)) return true;
    }
    // For closed polygons: block if any corner or center of the token is inside
    if (isClosedWall(wall)) {
        const checks = [
            [rx,            ry           ],
            [rx + rw,       ry           ],
            [rx + rw,       ry + rh      ],
            [rx,            ry + rh      ],
            [rx + rw / 2,   ry + rh / 2  ],
        ];
        if (checks.some(([px, py]) => pointInPolygon(px, py, wall.pts))) return true;
    }
    return false;
}

// Convert legacy rect wall {x,y,w,h} to polyline format {id, pts}
function normalizeWall(w) {
    if (w.pts) return w;
    return {
        id: w.id || String(Math.random()),
        pts: [
            { x: w.x,       y: w.y       },
            { x: w.x + w.w, y: w.y       },
            { x: w.x + w.w, y: w.y + w.h },
            { x: w.x,       y: w.y + w.h },
            { x: w.x,       y: w.y       },
        ],
    };
}

// ─── Context menu item ────────────────────────────────────────────────────────
const CtxItem = ({ icon, label, onClick, disabled, danger, active }) => (
    <div
        onClick={disabled ? undefined : onClick}
        className={`gt-ctx-item ${disabled ? 'disabled' : danger ? 'danger' : active ? 'active' : ''}`}
    >
        <span>{icon}</span>
        <span>{label}</span>
    </div>
);

// ─── SplashScreen ─────────────────────────────────────────────────────────────
const SplashScreen = () => (
    <div className="gt-splash">
        <div className="gt-splash-inner">
            <div className="gt-splash-orb" />
            <p className="gt-splash-text">Майстер готує наступну сцену...</p>
            <div className="gt-splash-dots"><span /><span /><span /></div>
        </div>
    </div>
);

// ─── HUD: масштаб сцени під вікно (як у макеті дизайнера, 1920×880) ─────────
const DESIGN_W = 1920;
const MIN_H    = 880;
const calcScale = () => Math.min(window.innerWidth / DESIGN_W, window.innerHeight / MIN_H);
const useStageScale = () => {
    const [scale, setScale] = useState(calcScale);
    useEffect(() => {
        const onResize = () => setScale(calcScale());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return scale;
};

// ─── HUD icons ────────────────────────────────────────────────────────────────
const SVG_BIG = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: '#3b1608', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const SVG_SM  = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const DOCK_ICONS = {
    scenes:   <svg {...SVG_BIG}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="M3 17l5-4 4 3 3-2 6 4" /></svg>,
    map:      <svg {...SVG_BIG}><path d="M2 19l7-12 4 7 3-4 6 9z" fill="#3b1608" /></svg>,
    tokens:   <svg {...SVG_BIG}><circle cx="12" cy="8" r="3.5" /><path d="M5 21c0-4 3-7 7-7s7 3 7 7" /></svg>,
    grid:     <svg {...SVG_BIG}><rect x="3" y="3" width="18" height="18" /><path d="M9 3v18M15 3v18M3 9h18M3 15h18" /></svg>,
    calendar: <svg {...SVG_BIG}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
    dice:     <svg {...SVG_BIG}><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1.2" fill="#3b1608" /><circle cx="15" cy="15" r="1.2" fill="#3b1608" /><circle cx="12" cy="12" r="1.2" fill="#3b1608" /></svg>,
    music:    <svg {...SVG_BIG}><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>,
};
const UI_ICONS = {
    cursor: <svg {...SVG_SM}><path d="M5 3l14 8-6 2-2 6z" /></svg>,
    ruler:  <svg {...SVG_SM}><path d="M3 17L17 3l4 4L7 21z" /><path d="M8 12l2 2M11 9l2 2M14 6l2 2" /></svg>,
    cloud:  <svg {...SVG_SM}><path d="M7 15a4 4 0 010-8 5 5 0 019.5 1.5A3.5 3.5 0 0116 15z" /></svg>,
    wall:   <svg {...SVG_SM}><rect x="3" y="5" width="18" height="14" /><path d="M3 12h18M9 5v7M15 12v7" /></svg>,
    pencil: <svg {...SVG_SM}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>,
    plus:   <svg {...SVG_SM}><path d="M12 5v14M5 12h14" /></svg>,
    minus:  <svg {...SVG_SM}><path d="M5 12h14" /></svg>,
    fit:    <svg {...SVG_SM}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>,
    book:   <svg {...SVG_SM}><path d="M4 19V5a2 2 0 012-2h14v16H6a2 2 0 00-2 2z" /><path d="M4 19a2 2 0 002 2h14" /></svg>,
    eye:    <svg {...SVG_SM}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>,
    eyeOff: <svg {...SVG_SM}><path d="M3 3l18 18" /><path d="M10.6 5.1A9.6 9.6 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.9M6.3 6.6A17 17 0 002 12s4 7 10 7a9.7 9.7 0 004.1-.9" /></svg>,
};
const AddUserIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7a3a0a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="8" r="4" />
        <path d="M2 21c0-4 3.5-7 8-7" />
        <path d="M18 14v6M15 17h6" />
    </svg>
);
const DOCK_TOOLS = [
    { id: 'scenes',   label: 'Сцени',          dm: true },
    { id: 'map',      label: 'Мапи і токени',  dm: true },
    { id: 'tokens',   label: 'Мої токени',     dm: true },
    { id: 'grid',     label: 'Сітка і фон',    dm: true },
    { id: 'calendar', label: 'Календар',       dm: true },
    { id: 'dice',     label: 'Кубики' },
    { id: 'music',    label: 'Музика' },
];
const hpBarColor = (p) => (p > 0.5 ? '#6fbf73' : p > 0.25 ? '#f0a030' : '#e0343a');

// ─── Grid SVG ─────────────────────────────────────────────────────────────────
const GridOverlay = React.memo(function GridOverlay({ camera, grid, viewportRef, zIndex = 0 }) {
    const [size, setSize] = useState({ w: 0, h: 0 });

    useEffect(() => {
        const el = viewportRef.current;
        if (!el) return;
        const ro = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            setSize({ w: width, h: height });
        });
        ro.observe(el);
        setSize({ w: el.clientWidth, h: el.clientHeight });
        return () => ro.disconnect();
    }, [viewportRef]);

    if (!grid.enabled || size.w === 0) return null;

    const cellSize = grid.size * camera.zoom;
    const offsetX  = ((camera.x % cellSize) + cellSize) % cellSize;
    const offsetY  = ((camera.y % cellSize) + cellSize) % cellSize;

    if (grid.type === 'hex') {
        const hw = cellSize, hh = cellSize * 0.866;
        return (
            <svg style={{ ...gridSvgStyle, zIndex }} width={size.w} height={size.h}>
                <defs>
                    <pattern id="hex" x={offsetX} y={offsetY} width={hw * 1.5} height={hh * 2} patternUnits="userSpaceOnUse">
                        <polygon points={`${hw*.5},0 ${hw},${hh*.25} ${hw},${hh*.75} ${hw*.5},${hh} 0,${hh*.75} 0,${hh*.25}`}
                            fill="none" stroke={grid.color} strokeWidth="1" />
                        <polygon points={`${hw*1.5},${hh*.5} ${hw*2},${hh*.75} ${hw*2},${hh*1.25} ${hw*1.5},${hh*1.5} ${hw},${hh*1.25} ${hw},${hh*.75}`}
                            fill="none" stroke={grid.color} strokeWidth="1" />
                    </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#hex)" />
            </svg>
        );
    }

    return (
        <svg style={{ ...gridSvgStyle, zIndex }} width={size.w} height={size.h}>
            <defs>
                <pattern id="grid" x={offsetX} y={offsetY} width={cellSize} height={cellSize} patternUnits="userSpaceOnUse">
                    <path d={`M ${cellSize} 0 L 0 0 0 ${cellSize}`} fill="none" stroke={grid.color} strokeWidth="1" />
                </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
    );
});

const gridSvgStyle = { position: 'absolute', top: 0, left: 0, pointerEvents: 'none' };
const tokenLabelStyle   = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffb100', fontSize: '11px', textAlign: 'center', padding: '4px' };
const resizeHandleStyle = { position: 'absolute', right: 0, bottom: 0, width: '10px', height: '10px', backgroundColor: '#ffb100', cursor: 'nwse-resize', borderRadius: '2px 0 2px 0' };

// ─── Grid color helpers ────────────────────────────────────────────────────────
const parseGridColor = (c) => {
    const m = (c || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (m) {
        const hex = '#' + [m[1], m[2], m[3]].map(n => (+n).toString(16).padStart(2, '0')).join('');
        return { hex, alpha: m[4] !== undefined ? parseFloat(m[4]) : 1 };
    }
    return { hex: /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#ffffff', alpha: 1 };
};
const toRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
};

// ─── Grid settings panel ──────────────────────────────────────────────────────
const GridSettings = ({ grid, onChange }) => {
    const { hex, alpha } = parseGridColor(grid.color);
    return (
        <div className="gt-dock-strip">
            <label className="rm-check">
                <input type="checkbox" checked={grid.enabled} onChange={e => onChange({ ...grid, enabled: e.target.checked })} />
                Показати
            </label>
            <label className="rm-check">
                <input type="checkbox" checked={grid.snap} onChange={e => onChange({ ...grid, snap: e.target.checked })} />
                Прив'язка
            </label>
            <span className="gt-swatches">
                {['square', 'hex'].map(t => (
                    <button key={t} className={`rm-btn sq ${grid.type === t ? 'on' : ''}`} onClick={() => onChange({ ...grid, type: t })}
                        title={t === 'square' ? 'Квадратна' : 'Шестикутна'}>
                        {t === 'square' ? '⊞' : '⬡'}
                    </button>
                ))}
            </span>
            <label className="gt-inline-field">{grid.size}px
                <input type="range" min="20" max="120" value={grid.size} style={{ width: 110 }}
                    onChange={e => onChange({ ...grid, size: +e.target.value })} />
            </label>
            <span className="gt-swatches">
                {['rgba(255,255,255,0.08)', 'rgba(255,196,0,0.15)', 'rgba(100,180,255,0.15)', 'rgba(255,255,255,0.75)', 'rgba(0,0,0,0.75)'].map(c => (
                    <div key={c} className={`gt-swatch ${grid.color === c ? 'on' : ''}`} style={{ background: c }}
                        onClick={() => onChange({ ...grid, color: c })} />
                ))}
                <input type="color" className="gt-color-input" value={hex} title="Свій колір"
                    onChange={e => onChange({ ...grid, color: toRgba(e.target.value, alpha) })} />
            </span>
            <label className="gt-inline-field" title="Непрозорість">{Math.round(alpha * 100)}%
                <input type="range" min="0.05" max="1" step="0.05" value={alpha} style={{ width: 90 }}
                    onChange={e => onChange({ ...grid, color: toRgba(hex, +e.target.value) })} />
            </label>
        </div>
    );
};

// ─── Pencil colors ─────────────────────────────────────────────────────────
const PENCIL_COLORS = ['#ff6b35', '#ffc400', '#e74c3c', '#64b5f6', '#81c784', '#ffffff'];

// Distance from point (px,py) to segment (ax,ay)-(bx,by) — used for eraser hit-testing
function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// ─── Calendar strip (master-only, lives inside the bottom dock) ──────────────
// Moves the in-game date by day / month / year / hour with proper carry-over.
const shiftCalendar = (cal, { days = 0, hours = 0 }) => {
    let { year, month, day } = cal;
    let hour = cal.hour + hours;
    day += days + Math.floor(hour / 24);
    hour = ((hour % 24) + 24) % 24;
    while (day < 1) {
        month -= 1;
        if (month < 1) { month = 12; year = Math.max(1, year - 1); }
        day += getDaysInMonth(month, year);
    }
    while (day > getDaysInMonth(month, year)) {
        day -= getDaysInMonth(month, year);
        month += 1;
        if (month > 12) { month = 1; year += 1; }
    }
    return { ...cal, year, month, day, hour };
};

const Stepper = ({ label, children, onPrev, onNext }) => (
    <span className="gt-stepper" title={label}>
        <button className="rm-icon-btn" onClick={onPrev} aria-label={`${label}: назад`}>◀</button>
        <span className="gt-stepper-val">{children}</span>
        <button className="rm-icon-btn" onClick={onNext} aria-label={`${label}: вперед`}>▶</button>
    </span>
);

const CalendarStrip = ({ calendar, onChange }) => {
    const phase = getMoonPhase(calendar);

    const [yearInput, setYearInput] = React.useState(String(calendar.year));
    React.useEffect(() => { setYearInput(String(calendar.year)); }, [calendar.year]);

    const withMonth = (month, year) => ({ ...calendar, month, year, day: Math.min(calendar.day, getDaysInMonth(month, year)) });
    const spinMonth = (delta) => onChange(withMonth(((calendar.month - 1 + delta) % 12 + 12) % 12 + 1, calendar.year));
    const stepYear  = (d) => onChange(withMonth(calendar.month, Math.max(1, calendar.year + d)));
    const commitYear = () => {
        const v = parseInt(yearInput, 10);
        if (!isNaN(v) && v >= 1) onChange(withMonth(calendar.month, v));
        else setYearInput(String(calendar.year));
    };

    return (
        <div className="gt-dock-strip">
            <Stepper label="День" onPrev={() => onChange(shiftCalendar(calendar, { days: -1 }))} onNext={() => onChange(shiftCalendar(calendar, { days: 1 }))}>
                {calendar.day}
            </Stepper>
            <Stepper label="Місяць" onPrev={() => spinMonth(-1)} onNext={() => spinMonth(1)}>
                <span className="gt-cal-month">{MONTH_NAMES[calendar.month]}</span>
            </Stepper>
            <span className="gt-stepper" title="Рік">
                <button className="rm-icon-btn" onClick={() => stepYear(-1)} aria-label="Рік: назад">◀</button>
                <input
                    className="rm-input gt-year-input"
                    value={yearInput}
                    onChange={e => setYearInput(e.target.value)}
                    onBlur={commitYear}
                    onKeyDown={e => { if (e.key === 'Enter') { commitYear(); e.target.blur(); } }}
                />
                <button className="rm-icon-btn" onClick={() => stepYear(1)} aria-label="Рік: вперед">▶</button>
            </span>
            <Stepper label="Година" onPrev={() => onChange(shiftCalendar(calendar, { hours: -1 }))} onNext={() => onChange(shiftCalendar(calendar, { hours: 1 }))}>
                {String(calendar.hour).padStart(2, '0')}:00
            </Stepper>
            <span className="gt-moon" title={`День ${phase.moonDay} з ${MOON_CYCLE}`}>
                <span className="gt-moon-icon">{phase.icon}</span>{phase.name}
            </span>
        </div>
    );
};

const CONDITIONS = [
    { id: 'blinded',       icon: '🚫', label: 'Сліпий'          },
    { id: 'charmed',       icon: '💕', label: 'Зачарований'     },
    { id: 'deafened',      icon: '🔇', label: 'Глухий'          },
    { id: 'frightened',    icon: '😱', label: 'Переляканий'     },
    { id: 'grappled',      icon: '⛓️', label: 'Схоплений'       },
    { id: 'incapacitated', icon: '💤', label: 'Недієздатний'    },
    { id: 'invisible',     icon: '👻', label: 'Невидимий'       },
    { id: 'paralyzed',     icon: '⚡', label: 'Паралізований'   },
    { id: 'petrified',     icon: '🗿', label: 'Скам\'янілий'    },
    { id: 'poisoned',      icon: '☠️', label: 'Отруєний'        },
    { id: 'prone',         icon: '⬇️', label: 'Лежачий'         },
    { id: 'restrained',    icon: '🕸️', label: 'Обплутаний'      },
    { id: 'stunned',       icon: '⭐', label: 'Приголомшений'   },
    { id: 'unconscious',   icon: '💀', label: 'Без свідомості'  },
];

// ─── GameTable ────────────────────────────────────────────────────────────────
const GameTable = () => {
    const { code } = useParams();
    const navigate = useNavigate();
    const fileInputRef       = useRef(null);
    const canvasRef          = useRef(null);
    const viewportRef        = useRef(null);
    const tokenFileInputRef  = useRef(null);
    const lastDragSendRef    = useRef(0);    // timestamp of last drag broadcast (ms)
    const draggingRef        = useRef(null); // mirrors dragging state for WS handler closure
    const dragPosRef         = useRef(null); // { id, x, y } — always-current drag position
    const suppressMoveRef    = useRef(null); // { id, until } — ignore echoes after drop
    const undoStackRef       = useRef([]);   // [{ type: 'tokens'|'walls'|'fog', state }] — master-only global undo
    const redoStackRef       = useRef([]);
    const objectsRef         = useRef([]);   // mirrors `objects` state, read at undo/redo-snapshot time
    const dragUndoSnapshotRef = useRef(null); // objects array as it was before the current drag/resize gesture
    const fieldChangeDebounceRef = useRef(null); // timer for debounced token field (notes/HP) WS send
    const wallsRef           = useRef([]);   // mirrors `walls` state
    const fogZonesRef        = useRef([]);   // mirrors `fogZones` state
    const visPolygonsRef     = useRef([]); // cached per-token visibility polygons, recomputed only on objects/walls change

    // ── State ─────────────────────────────────────────────────────────────────
    const [session,       setSession]       = useState(null);
    const [isMaster,      setIsMaster]      = useState(false);
    const [scenes,        setScenes]        = useState([]);
    const [activeSceneId, setActiveSceneId] = useState(null);
    const [isVisible,     setIsVisible]     = useState(false);
    const [renamingId,    setRenamingId]    = useState(null);
    const [renameValue,   setRenameValue]   = useState('');
    const [objects,       setObjects]       = useState([]);
    const [selectedId,    setSelectedId]    = useState(null);
    const [dragging,      setDragging]      = useState(null);
    const [resizing,      setResizing]      = useState(null);
    const [diceLog,       setDiceLog]       = useState([]);
    const [dicePool,      setDicePool]      = useState({});   // { sides: count } picked in the dice drawer
    const [diceModifier,  setDiceModifier]  = useState(0);
    const [diceColor,     setDiceColor]     = useState(() => localStorage.getItem('diceColor') || DICE_COLORS[0]);
    const [diceSound,     setDiceSound]     = useState(() => localStorage.getItem('diceSound') !== 'off');
    const [diceRolling,   setDiceRolling]   = useState(false);
    const [lastRoll,      setLastRoll]      = useState(null); // own last roll, shown under the tray once the dice settle
    const [dicePopup,     setDicePopup]     = useState(null); // someone else's roll, shown in a small tray in the corner
    const [popupSettled,  setPopupSettled]  = useState(false);
    const diceTrayRef  = useRef(null);
    const [grid,          setGrid]          = useState(GRID_DEFAULTS);
    const [isUploading,    setIsUploading]   = useState(false);
    const [sessionPlayers, setSessionPlayers] = useState([]); // { user_id, username, character_id, character_name, character_avatar, hp_current, hp_max }

    const [tokenTemplates,    setTokenTemplates]    = useState([]);
    const [showTemplateModal, setShowTemplateModal] = useState(false);
    const [editingTemplate,   setEditingTemplate]   = useState(null);
    const [tokenStatsOpen,    setTokenStatsOpen]    = useState(false);
    const [rightPanelTab,     setRightPanelTab]     = useState('init'); // 'init' | 'log'
    const [drawer,            setDrawer]            = useState(null);   // id of open dock drawer
    const [playerPopId,       setPlayerPopId]       = useState(null);   // user_id of open player card
    const [codeCopied,        setCodeCopied]        = useState(false);
    const stageScale = useStageScale();

    const [fogZones,      setFogZones]      = useState([]);
    const [fogMode,       setFogMode]       = useState(false);
    const [fogDrawing,    setFogDrawing]    = useState(null);

    const [walls,       setWalls]       = useState([]);
    const [wallMode,    setWallMode]    = useState(false);
    const [wallPts,     setWallPts]     = useState([]);
    const [wallPreview, setWallPreview] = useState(null);

    const [drawings,        setDrawings]        = useState([]); // [{ id, pts, color, width }]
    const [pencilMode,      setPencilMode]      = useState(false);
    const [eraserMode,      setEraserMode]      = useState(false);
    const [pencilColor,     setPencilColor]     = useState(PENCIL_COLORS[0]);
    const [pencilWidth,     setPencilWidth]     = useState(4);
    const [currentStroke,   setCurrentStroke]   = useState(null); // { pts, color, width } — in-progress
    const drawingsRef       = useRef([]);        // mirrors `drawings` state
    const drawingsCanvasRef = useRef(null);

    const [rulerMode,   setRulerMode]   = useState(false);
    const [rulerStart,  setRulerStart]  = useState(null); // { x, y } canvas coords
    const [rulerEnd,    setRulerEnd]    = useState(null); // { x, y } canvas coords
    const [pings,       setPings]       = useState([]);

    const mouseWorldRef   = useRef({ x: 0, y: 0 });
    const tabDownRef      = useRef(null); // timestamp of Tab keydown
    const tabRulerRef     = useRef(false); // true if ruler activated via Tab hold

    const [condMenuId,  setCondMenuId]  = useState(null); // token id with open conditions submenu

    const [initiativeList,    setInitiativeList]    = useState([]);
    const [initiativeTurnId,  setInitiativeTurnId]  = useState(null);
    const [initiativeRound,   setInitiativeRound]   = useState(1);
    const [initiativeVisible, setInitiativeVisible] = useState(false);
    const [showInitForm,      setShowInitForm]      = useState(false);
    const [newEntryName,      setNewEntryName]      = useState('');
    const [newEntryInit,      setNewEntryInit]      = useState('');
    const [editingInitName,   setEditingInitName]   = useState(null); // { id, value }

    const [music,    setMusic]    = useState({ tracks: [], current_id: null, is_playing: false });
    const [musicUrl, setMusicUrl] = useState('');
    const [volume,   setVolume]   = useState(() => Number(localStorage.getItem('music_volume') ?? 70));
    const ytPlayerRef = useRef(null);
    const ytDivRef    = useRef(null);
    const ytReadyRef  = useRef(false);
    const pendingRef  = useRef(null); // { video_id, play } — queued while player loads

    const [contextMenu, setContextMenu] = useState(null);
    // { screenX, screenY, canvasX, canvasY, type: 'canvas'|'token'|'image', objectId }

    const [calendar, setCalendar] = useState(CALENDAR_DEFAULTS);

    const pendingDropPosRef = useRef(null); // canvas coords where next upload should be placed
    const bgFileInputRef    = useRef(null); // scene background image picker

    const sortedInitiative = useMemo(
        () => [...initiativeList].sort((a, b) => b.initiative - a.initiative),
        [initiativeList]
    );

    const fogCanvasRef   = useRef(null);
    const fogStartRef    = useRef(null);
    const activeSceneIdRef = useRef(activeSceneId);
    useEffect(() => { activeSceneIdRef.current = activeSceneId; }, [activeSceneId]);
    useEffect(() => { objectsRef.current = objects; }, [objects]);
    useEffect(() => { wallsRef.current = walls; }, [walls]);
    useEffect(() => { fogZonesRef.current = fogZones; }, [fogZones]);
    useEffect(() => { drawingsRef.current = drawings; }, [drawings]);

    // ── YouTube IFrame API setup ───────────────────────────────────────────────
    useEffect(() => {
        if (!session) return;
        let destroyed = false;

        const initPlayer = () => {
            if (destroyed || !ytDivRef.current) return;
            // Create an inner div for YouTube to replace with <iframe>.
            // The outer wrapper (ytDivRef) stays in the DOM so React can
            // unmount it cleanly without a removeChild error.
            const inner = document.createElement('div');
            ytDivRef.current.appendChild(inner);
            ytPlayerRef.current = new window.YT.Player(inner, {
                height: '1', width: '1',
                playerVars: { autoplay: 1, controls: 0 },
                events: {
                    onReady: (e) => {
                        if (destroyed) { e.target.destroy(); return; }
                        ytReadyRef.current = true;
                        e.target.setVolume(Number(localStorage.getItem('music_volume') ?? 70));
                        if (pendingRef.current) {
                            e.target.loadVideoById(pendingRef.current.video_id);
                            if (!pendingRef.current.play) e.target.pauseVideo();
                            pendingRef.current = null;
                        }
                    },
                    onStateChange: (e) => {
                        if (e.data === window.YT.PlayerState.ENDED) e.target.playVideo();
                    },
                },
            });
        };

        if (window.YT && window.YT.Player) { initPlayer(); }
        else {
            window.onYouTubeIframeAPIReady = initPlayer;
            if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
                const tag = document.createElement('script');
                tag.src = 'https://www.youtube.com/iframe_api';
                document.head.appendChild(tag);
            }
        }
        return () => {
            destroyed = true;
            ytPlayerRef.current?.destroy?.();
            ytPlayerRef.current = null;
            ytReadyRef.current  = false;
            // Prevent stale callback firing after unmount
            if (window.onYouTubeIframeAPIReady === initPlayer) {
                window.onYouTubeIframeAPIReady = null;
            }
        };
    }, [!!session]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── React to music state changes ──────────────────────────────────────────
    useEffect(() => {
        const track  = music.tracks.find(t => t.id === music.current_id);
        const player = ytPlayerRef.current;
        if (!track) { player?.stopVideo?.(); return; }
        if (!ytReadyRef.current) {
            pendingRef.current = { video_id: track.video_id, play: music.is_playing };
            return;
        }
        if (music.is_playing) {
            const current = player?.getVideoData?.()?.video_id;
            if (current !== track.video_id) player?.loadVideoById?.(track.video_id);
            else player?.playVideo?.();
        } else {
            player?.pauseVideo?.();
        }
    }, [music.current_id, music.is_playing]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Sync volume to YouTube player ─────────────────────────────────────────
    useEffect(() => {
        ytPlayerRef.current?.setVolume?.(volume);
        localStorage.setItem('music_volume', String(volume));
    }, [volume]);


    // ── WS handler ────────────────────────────────────────────────────────────
    const handleServerMessage = useCallback((data) => {
        switch (data.type) {
            case 'state':
                setScenes(data.payload.scenes || []);
                setActiveSceneId(data.payload.active_scene_id);
                setIsVisible(data.payload.is_visible);
                setObjects(data.payload.tokens || []);
                setSessionPlayers(data.payload.players || []);
                setFogZones(data.payload.fog_zones || []);
                setWalls((data.payload.walls || []).map(normalizeWall));
                setDrawings(data.payload.drawings || []);
                if (data.payload.grid) setGrid(data.payload.grid);
                if (data.payload.initiative) {
                    const init = data.payload.initiative;
                    setInitiativeList(init.list || []);
                    setInitiativeTurnId(init.turn_id ?? null);
                    setInitiativeRound(init.round ?? 1);
                    setInitiativeVisible(init.visible ?? false);
                }
                if (data.payload.music) setMusic(m => ({ ...m, ...data.payload.music, tracks: data.payload.music.tracks ?? m.tracks ?? [] }));
                if (data.payload.calendar && Object.keys(data.payload.calendar).length > 0)
                    setCalendar(c => ({ ...CALENDAR_DEFAULTS, ...c, ...data.payload.calendar }));
                break;
            case 'drag_preview':
                // Sent by others during drag — server never echoes this back to the sender,
                // so no need to filter by draggingRef here.
                setObjects((prev) => prev.map((o) =>
                    o.id === data.payload.id ? { ...o, x: data.payload.x, y: data.payload.y } : o
                ));
                break;
            case 'move_token':
                // Final position on drop — ignore if we're currently dragging this object.
                if (draggingRef.current?.id === data.payload.id) break;
                setObjects((prev) => prev.map((o) =>
                    o.id === data.payload.id ? { ...o, x: data.payload.x, y: data.payload.y } : o
                ));
                break;
            case 'add_image':
            case 'delete_image':
                setObjects(data.payload.tokens);
                break;
            case 'roll_dice':
                setDiceLog((prev) => [data.payload, ...prev].slice(0, 50));
                if (data.payload.pool?.length && data.payload.user_id !== currentUserIdRef.current) {
                    setPopupSettled(false);
                    setDicePopup({ ...data.payload, key: Date.now() });
                }
                break;
            case 'add_scene':
                setScenes((prev) => [...prev, data.payload]);
                break;
            case 'switch_scene':
                setActiveSceneId(data.payload.scene_id);
                setIsVisible(false);
                setFogZones(data.payload.fog_zones || []);
                setWalls((data.payload.walls || []).map(normalizeWall));
                setDrawings(data.payload.drawings || []);
                if (data.payload.grid) setGrid(data.payload.grid);
                setScenes((prev) => {
                    const scene = prev.find((s) => s.id === data.payload.scene_id);
                    setObjects(scene?.tokens || data.payload.tokens || []);
                    return prev;
                });
                break;
            case 'reveal_scene':
                setIsVisible(true);
                setObjects(data.payload.tokens || []);
                break;
            case 'delete_scene':
                setScenes((prev) => prev.filter((s) => s.id !== data.payload.scene_id));
                break;
            case 'rename_scene':
                setScenes((prev) => prev.map((s) =>
                    s.id === data.payload.scene_id ? { ...s, name: data.payload.name } : s
                ));
                break;
            case 'update_grid':
                setGrid(data.payload.grid);
                break;
            case 'update_fog':
                setFogZones(data.payload.fog_zones || []);
                break;
            case 'update_walls':
                setWalls((data.payload.walls || []).map(normalizeWall));
                break;
            case 'update_drawings':
                setDrawings(data.payload.drawings || []);
                break;
            case 'update_initiative':
                setInitiativeList(data.payload.list || []);
                setInitiativeTurnId(data.payload.turn_id ?? null);
                setInitiativeRound(data.payload.round ?? 1);
                setInitiativeVisible(data.payload.visible ?? false);
                break;
            case 'players_update':
                setSessionPlayers(data.payload);
                break;
            case 'player_kicked':
                if (data.payload.user_id === currentUserIdRef.current) {
                    alert('Тебе видалено з сесії майстром.');
                    navigate('/table');
                }
                break;
            case 'character_hp_changed':
                setObjects((prev) => prev.map((o) =>
                    o.character_id === data.payload.character_id
                        ? { ...o, hp_current: data.payload.hp_current, hp_max: data.payload.hp_max }
                        : o
                ));
                setSessionPlayers((prev) => prev.map((p) =>
                    p.character_id === data.payload.character_id
                        ? { ...p, hp_current: data.payload.hp_current, hp_max: data.payload.hp_max }
                        : p
                ));
                break;
            case 'music_update':
                setMusic(prev => ({ ...prev, ...data.payload, tracks: data.payload.tracks ?? prev.tracks ?? [] }));
                break;
            case 'update_calendar':
                setCalendar(prev => ({ ...prev, ...data.payload }));
                break;
            case 'ping_map': {
                const id = Date.now() + Math.random();
                const ping = { ...data.payload, id, fading: false };
                setPings(prev => [...prev, ping]);
                setTimeout(() => setPings(prev => prev.map(p => p.id === id ? { ...p, fading: true } : p)), 4000);
                setTimeout(() => setPings(prev => prev.filter(p => p.id !== id)), 5000);
                break;
            }
            default: break;
        }
    }, []);

    const showSplash = !isMaster && !isVisible;

    // ── Hooks ─────────────────────────────────────────────────────────────────
    const { isConnected, wsSend } = useGameWebSocket(code, handleServerMessage);

    const {
        camera, setCamera, cameraRef, isPanning,
        toCanvasCoords, onPanStart, onPanMove, onPanEnd, resetCamera,
    } = useCamera(viewportRef, !!session && !showSplash);

    // ── Fetch session ─────────────────────────────────────────────────────────
    const [currentUserId, setCurrentUserId] = useState(null);
    const currentUserIdRef = useRef(null);

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) { navigate('/'); return; }
        const userId = String(JSON.parse(atob(token.split('.')[1])).user_id);
        setCurrentUserId(Number(userId));
        currentUserIdRef.current = Number(userId);
        authApi.get(`/table/${code}/`)
            .then((res) => {
                setSession(res.data);
                const master = String(res.data.master) === userId;
                setIsMaster(master);
                if (res.data.active_scene?.grid_enabled !== undefined) {
                    setGrid({
                        enabled: res.data.active_scene.grid_enabled,
                        snap:    res.data.active_scene.grid_snap,
                        size:    res.data.active_scene.grid_size,
                        color:   res.data.active_scene.grid_color,
                        type:    res.data.active_scene.grid_type || 'square',
                    });
                }
                if (master) fetchTemplates();
            })
            .catch((err) => console.error('GET /table error:', err));
    }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Token templates ───────────────────────────────────────────────────────
    const fetchTemplates = useCallback(() => {
        authApi.get(`/table/${code}/templates/`)
            .then((res) => setTokenTemplates(res.data))
            .catch((err) => console.error('GET templates error:', err));
    }, [code]);

    const handleSaveTemplate = async (formData) => {
        const res = editingTemplate
            ? await authApi.patch(`/table/${code}/templates/${editingTemplate.id}/`, formData)
            : await authApi.post(`/table/${code}/templates/`, formData);
        setTokenTemplates((prev) => editingTemplate
            ? prev.map((t) => (t.id === res.data.id ? res.data : t))
            : [res.data, ...prev]);
        setShowTemplateModal(false);
        setEditingTemplate(null);
    };

    const handleDeleteTemplate = async (template) => {
        if (!confirm(`Видалити шаблон "${template.name}"?`)) return;
        try {
            await authApi.delete(`/table/${code}/templates/${template.id}/`);
            setTokenTemplates((prev) => prev.filter((t) => t.id !== template.id));
        } catch (err) {
            console.error('Delete template error:', err);
        }
    };

    const spawnTokenFromTemplate = (template, pos) => {
        const snapped = pos
            ? snapToGrid(pos.x - grid.size / 2, pos.y - grid.size / 2)
            : snapToGrid(200, 200);
        const newToken = {
            id: Date.now(), type: 'token', ...snapped, w: grid.size, h: grid.size,
            src: template.avatar || null, label: template.name, borderColor: template.border_color,
            template_id: template.id,
            hp_current: template.hp_max, hp_max: template.hp_max,
            str: template.str, dex: template.dex, con: template.con,
            int: template.int, wis: template.wis, chr: template.chr,
            str_save: template.str_save, dex_save: template.dex_save, con_save: template.con_save,
            int_save: template.int_save, wis_save: template.wis_save, chr_save: template.chr_save,
            ac: template.ac, speed: template.speed, prof: template.prof,
            attacks: template.attacks, notes: template.notes,
        };
        pushUndo('tokens', objectsRef.current);
        setObjects((prev) => {
            const u = [...prev, newToken];
            wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u });
            return u;
        });
    };

    const onTemplateDrop = (e) => {
        e.preventDefault();
        const templateId = e.dataTransfer.getData('application/x-token-template-id');
        if (!templateId) return;
        const template = tokenTemplates.find((t) => String(t.id) === templateId);
        if (!template) return;
        spawnTokenFromTemplate(template, toCanvasCoords(e.clientX, e.clientY));
    };

    // ── Helpers ───────────────────────────────────────────────────────────────
    const snapToGrid = useCallback((x, y) => {
        if (!grid.snap) return { x, y };
        const s = grid.size;
        return { x: Math.round(x / s) * s, y: Math.round(y / s) * s };
    }, [grid.snap, grid.size]);

    const compressImage = (file) => new Promise((resolve, reject) => {
        const MAX_DIM   = 4096;
        const TARGET_MB = 4;
        const isJpeg    = /jpe?g$/i.test(file.name);
        const outType   = isJpeg ? 'image/jpeg' : 'image/webp';
        const outExt    = isJpeg ? '.jpg' : '.webp';

        const img = new Image();
        const url = URL.createObjectURL(file);

        img.onload = () => {
            URL.revokeObjectURL(url);
            let w = img.naturalWidth, h = img.naturalHeight;
            if (w > MAX_DIM || h > MAX_DIM) {
                const scale = Math.min(MAX_DIM / w, MAX_DIM / h);
                w = Math.round(w * scale);
                h = Math.round(h * scale);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);

            const tryQuality = (q) => {
                canvas.toBlob(blob => {
                    if (!blob) { reject(new Error('Стиснення не вдалось')); return; }
                    if (blob.size <= TARGET_MB * 1024 * 1024 || q <= 0.3) {
                        const name = file.name.replace(/\.[^.]+$/, outExt);
                        resolve(new File([blob], name, { type: outType }));
                    } else {
                        tryQuality(+(q - 0.15).toFixed(2));
                    }
                }, outType, q);
            };
            tryQuality(0.85);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не вдалось прочитати зображення')); };
        img.src = url;
    });

    const uploadFile = async (file) => {
        const compressed = await compressImage(file);
        const fd = new FormData();
        fd.append('image', compressed);
        const res = await authApi.post('/table/upload/', fd);
        return res.data.url;
    };

    // ── Grid ──────────────────────────────────────────────────────────────────
    const handleGridChange = (newGrid) => {
        setGrid(newGrid);
        wsSend('update_grid', { grid: newGrid, scene_id: activeSceneIdRef.current });
    };

    // Scene background image (stored with the scene's grid settings, synced to everyone)
    const handleBackgroundUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';
        setIsUploading(true);
        try {
            const src = await uploadFile(file);
            handleGridChange({ ...grid, background: src });
        } catch (err) {
            alert(err.message || 'Помилка завантаження фону');
        } finally {
            setIsUploading(false);
        }
    };

    // ── Master-only global undo/redo (tokens + walls + fog, one shared stack) ──
    const pushUndo = (type, prevState) => {
        undoStackRef.current.push({ type, state: prevState });
        if (undoStackRef.current.length > 50) undoStackRef.current.shift();
        redoStackRef.current = [];
    };

    const applyHistoryEntry = useCallback(({ type, state }) => {
        if (type === 'tokens') {
            setObjects(state);
            wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: state });
        } else if (type === 'walls') {
            setWalls(state);
            wsSend('update_walls', { scene_id: activeSceneIdRef.current, walls: state });
        } else if (type === 'fog') {
            setFogZones(state);
            wsSend('update_fog', { scene_id: activeSceneIdRef.current, fog_zones: state });
        } else if (type === 'drawings') {
            setDrawings(state);
            wsSend('update_drawings', { scene_id: activeSceneIdRef.current, drawings: state });
        }
    }, [wsSend]);

    const currentStateFor = (type) =>
        type === 'tokens' ? objectsRef.current :
        type === 'walls'  ? wallsRef.current :
        type === 'drawings' ? drawingsRef.current :
        fogZonesRef.current;

    const undoLast = useCallback(() => {
        const entry = undoStackRef.current.pop();
        if (!entry) return;
        redoStackRef.current.push({ type: entry.type, state: currentStateFor(entry.type) });
        applyHistoryEntry(entry);
    }, [applyHistoryEntry]);

    const redoLast = useCallback(() => {
        const entry = redoStackRef.current.pop();
        if (!entry) return;
        undoStackRef.current.push({ type: entry.type, state: currentStateFor(entry.type) });
        applyHistoryEntry(entry);
    }, [applyHistoryEntry]);

    // ── Fog of War ────────────────────────────────────────────────────────────
    const handleUpdateFog = useCallback((zones) => {
        pushUndo('fog', fogZonesRef.current);
        setFogZones(zones);
        wsSend('update_fog', { scene_id: activeSceneIdRef.current, fog_zones: zones });
    }, [wsSend]);

    const handleClearFog = () => handleUpdateFog([]);

    // ── Walls ─────────────────────────────────────────────────────────────────
    const handleUpdateWalls = useCallback((updated) => {
        pushUndo('walls', wallsRef.current);
        setWalls(updated);
        wsSend('update_walls', { scene_id: activeSceneIdRef.current, walls: updated });
    }, [wsSend]);

    const handleClearWalls = () => handleUpdateWalls([]);

    // ── Pencil drawings ───────────────────────────────────────────────────────
    const handleUpdateDrawings = useCallback((updated) => {
        pushUndo('drawings', drawingsRef.current);
        setDrawings(updated);
        wsSend('update_drawings', { scene_id: activeSceneIdRef.current, drawings: updated });
    }, [wsSend]);

    const handleClearDrawings = () => handleUpdateDrawings([]);

    // Clear in-progress stroke / eraser sub-mode when exiting pencil mode
    useEffect(() => {
        if (!pencilMode) { setCurrentStroke(null); setEraserMode(false); }
    }, [pencilMode]);

    const onPencilMouseDown = (e) => {
        if (!pencilMode || eraserMode || e.button !== 0) return;
        e.stopPropagation();
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        setCurrentStroke({ pts: [{ x, y }], color: pencilColor, width: pencilWidth });
    };

    const onPencilMouseMove = (e) => {
        if (!pencilMode || eraserMode || !currentStroke) return;
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        setCurrentStroke((prev) => prev ? { ...prev, pts: [...prev.pts, { x, y }] } : prev);
    };

    const onPencilMouseUp = () => {
        if (!pencilMode) return;
        if (currentStroke && currentStroke.pts.length >= 2) {
            handleUpdateDrawings([...drawingsRef.current, { id: String(Date.now()), ...currentStroke }]);
        }
        setCurrentStroke(null);
    };

    const onPencilErase = (e) => {
        if (!pencilMode || !eraserMode || e.button !== 0) return;
        e.stopPropagation();
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        const threshold = 10 / camera.zoom;
        const hit = drawings.find((d) => {
            const half = (d.width || 4) / 2;
            if (d.pts.length === 1) return Math.hypot(x - d.pts[0].x, y - d.pts[0].y) <= threshold + half;
            for (let i = 0; i < d.pts.length - 1; i++) {
                const a = d.pts[i], b = d.pts[i + 1];
                if (distToSegment(x, y, a.x, a.y, b.x, b.y) <= threshold + half) return true;
            }
            return false;
        });
        if (hit) handleUpdateDrawings(drawings.filter((d) => d.id !== hit.id));
    };

    // ── Initiative tracker ────────────────────────────────────────────────────
    const sendInitiative = useCallback((list, turnId, round, visible) => {
        wsSend('update_initiative', { list, turn_id: turnId, round, visible });
    }, [wsSend]);

    const handleImportTokens = () => {
        const newList = [...initiativeList];
        objects.filter(o => o.type === 'token').forEach(o => {
            if (!newList.find(e => e.token_id === o.id)) {
                newList.push({
                    id: String(o.id),
                    name: o.label || 'Токен',
                    initiative: rollDice(20),
                    hp_current: o.hp_current ?? null,
                    hp_max: o.hp_max ?? null,
                    character_id: o.character_id ?? null,
                    token_id: o.id,
                });
            }
        });
        setInitiativeList(newList);
        sendInitiative(newList, initiativeTurnId, initiativeRound, initiativeVisible);
    };

    const handleAddInitEntry = () => {
        if (!newEntryName.trim()) return;
        const entry = {
            id: String(Date.now()),
            name: newEntryName.trim(),
            initiative: Number(newEntryInit) || 0,
            hp_current: null, hp_max: null,
            character_id: null, token_id: null,
        };
        const newList = [...initiativeList, entry].sort((a, b) => b.initiative - a.initiative);
        setInitiativeList(newList);
        sendInitiative(newList, initiativeTurnId, initiativeRound, initiativeVisible);
        setNewEntryName(''); setNewEntryInit(''); setShowInitForm(false);
    };

    const handleInitiativeChange = (id, value) => {
        const newList = initiativeList.map(e => e.id === id ? { ...e, initiative: Number(value) || 0 } : e);
        setInitiativeList(newList);
        sendInitiative(newList, initiativeTurnId, initiativeRound, initiativeVisible);
    };

    const handleDeleteInitEntry = (id) => {
        const newList = initiativeList.filter(e => e.id !== id);
        const newTurnId = initiativeTurnId === id ? null : initiativeTurnId;
        setInitiativeList(newList);
        if (initiativeTurnId === id) setInitiativeTurnId(null);
        sendInitiative(newList, newTurnId, initiativeRound, initiativeVisible);
    };

    const handleNextTurn = () => {
        if (initiativeList.length === 0) return;
        const sorted = sortedInitiative;
        const idx = sorted.findIndex(e => e.id === initiativeTurnId);
        let next = idx + 1, nextRound = initiativeRound;
        if (next >= sorted.length) { next = 0; nextRound += 1; }
        const nextId = sorted[next].id;
        setInitiativeTurnId(nextId);
        setInitiativeRound(nextRound);
        sendInitiative(initiativeList, nextId, nextRound, initiativeVisible);
    };

    const handleToggleInitVisible = () => {
        const v = !initiativeVisible;
        setInitiativeVisible(v);
        sendInitiative(initiativeList, initiativeTurnId, initiativeRound, v);
    };

    const handleClearInitiative = () => {
        setInitiativeList([]); setInitiativeTurnId(null); setInitiativeRound(1);
        sendInitiative([], null, 1, initiativeVisible);
    };

    const handleRenameInitEntry = (id, name) => {
        const newList = initiativeList.map(e => e.id === id ? { ...e, name } : e);
        setInitiativeList(newList);
        sendInitiative(newList, initiativeTurnId, initiativeRound, initiativeVisible);
        setEditingInitName(null);
    };

    // ── Calendar ──────────────────────────────────────────────────────────────
    const handleCalendarChange = useCallback((cal) => {
        setCalendar(cal);
        wsSend('update_calendar', cal);
    }, [wsSend]);

    // ── Music handlers ────────────────────────────────────────────────────────
    const sendMusic = useCallback((data) => {
        wsSend('update_music', data);
    }, [wsSend]);

    const handleAddTrack = async () => {
        const videoId = extractVideoId(musicUrl.trim());
        if (!videoId) return;
        setMusicUrl('');
        const title    = await fetchYouTubeTitle(videoId);
        const newTrack = { id: String(Date.now()), title, video_id: videoId };
        const updated  = { ...music, tracks: [...music.tracks, newTrack] };
        setMusic(updated);
        sendMusic(updated);
    };

    const handlePlayTrack = (trackId) => {
        const updated = { ...music, current_id: trackId, is_playing: true };
        setMusic(updated);
        sendMusic(updated);
    };

    const handleDeleteTrack = (trackId) => {
        const tracks     = music.tracks.filter(t => t.id !== trackId);
        const current_id = music.current_id === trackId ? null : music.current_id;
        const updated    = { ...music, tracks, current_id, is_playing: current_id ? music.is_playing : false };
        setMusic(updated);
        sendMusic(updated);
    };

    const handleTogglePlay = () => {
        if (!music.current_id) return;
        const updated = { ...music, is_playing: !music.is_playing };
        setMusic(updated);
        sendMusic(updated);
    };

    const handleStopMusic = () => {
        const updated = { ...music, current_id: null, is_playing: false };
        setMusic(updated);
        sendMusic(updated);
    };

    const snapWallPt = (rawX, rawY) => {
        if (!grid.snap) return { x: rawX, y: rawY };
        const s = grid.size || 60;
        return { x: Math.round(rawX / s) * s, y: Math.round(rawY / s) * s };
    };

    const onWallClick = (e) => {
        if (!wallMode || e.button !== 0) return;
        e.stopPropagation();
        const raw = toCanvasCoords(e.clientX, e.clientY);
        const { x, y } = snapWallPt(raw.x, raw.y);
        // Snap-to-close: clicking near the first point closes the polygon immediately
        if (wallPts.length >= 3) {
            const first = wallPts[0];
            const dist  = Math.hypot(raw.x - first.x, raw.y - first.y);
            if (dist <= WALL_SNAP_PX / camera.zoom) {
                const pts = [...wallPts, { ...first }];
                handleUpdateWalls([...walls, { id: String(Date.now()), pts }]);
                setWallPts([]);
                setWallPreview(null);
                return;
            }
        }
        setWallPts(prev => [...prev, { x, y }]);
    };

    const onWallRightClick = (e) => {
        if (!wallMode) return;
        e.preventDefault();
        e.stopPropagation();
        if (wallPts.length >= 2) {
            const pts = wallPts.length >= 3
                ? [...wallPts, { ...wallPts[0] }]
                : wallPts;
            handleUpdateWalls([...walls, { id: String(Date.now()), pts }]);
        }
        setWallPts([]);
        setWallPreview(null);
    };

    const onWallMouseMove = (e) => {
        if (!wallMode) return;
        const raw = toCanvasCoords(e.clientX, e.clientY);
        const { x, y } = snapWallPt(raw.x, raw.y);
        // Snap preview to first point when close enough to close the polygon
        if (wallPts.length >= 3) {
            const first = wallPts[0];
            const dist  = Math.hypot(raw.x - first.x, raw.y - first.y);
            if (dist <= WALL_SNAP_PX / camera.zoom) {
                setWallPreview({ x: first.x, y: first.y, snapping: true });
                return;
            }
        }
        setWallPreview({ x, y });
    };

    // Clear in-progress wall when exiting wall mode
    useEffect(() => {
        if (!wallMode) { setWallPts([]); setWallPreview(null); }
    }, [wallMode]);

    // Clear ruler when exiting ruler mode
    useEffect(() => {
        if (!rulerMode) { setRulerStart(null); setRulerEnd(null); }
    }, [rulerMode]);

    // Tab: tap → ping, hold → temporary ruler
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key !== 'Tab') return;
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            e.preventDefault();
            if (e.repeat) return;
            tabDownRef.current = Date.now();
            const pos = { ...mouseWorldRef.current };
            setRulerMode(true);
            setRulerStart(pos);
            setRulerEnd(pos);
            tabRulerRef.current = true;
        };
        const onKeyUp = (e) => {
            if (e.key !== 'Tab') return;
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            e.preventDefault();
            const holdTime = tabDownRef.current ? Date.now() - tabDownRef.current : Infinity;
            setRulerMode(false);
            setRulerStart(null);
            setRulerEnd(null);
            tabRulerRef.current = false;
            tabDownRef.current = null;
            if (holdTime < 200) {
                wsSend('ping_map', { x: mouseWorldRef.current.x, y: mouseWorldRef.current.y });
            }
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, [wsSend]);

    // Close context menu on outside click or Escape
    useEffect(() => {
        if (!contextMenu) return;
        const onDown = () => closeContextMenu();
        const onKey  = (e) => { if (e.key === 'Escape') closeContextMenu(); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
    }, [contextMenu]);


    // Escape = cancel, Backspace = undo last point (wall mode)
    useEffect(() => {
        if (!wallMode) return;
        const onKey = (e) => {
            if (e.key === 'Escape') { setWallPts([]); setWallPreview(null); }
            if ((e.key === 'Backspace' || e.key === 'Delete') && wallPts.length > 0)
                setWallPts(prev => prev.slice(0, -1));
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [wallMode, wallPts.length]);

    // Ctrl+Z / Ctrl+Y — global undo/redo (tokens + walls + fog), майстер-only
    useEffect(() => {
        if (!isMaster) return;
        const onKey = (e) => {
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            // e.code is the physical key position (KeyZ/KeyY), independent of the active
            // keyboard layout — e.key gives the produced character, which on non-Latin
            // layouts (uk/ru) is a different letter entirely, so Ctrl+Z silently failed.
            const isUndo = e.ctrlKey && !e.shiftKey && e.code === 'KeyZ';
            const isRedo = e.ctrlKey && (e.code === 'KeyY' || (e.shiftKey && e.code === 'KeyZ'));
            if (!isUndo && !isRedo) return;
            e.preventDefault();
            isUndo ? undoLast() : redoLast();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isMaster, undoLast, redoLast]);

    const handleUpdateTokenVision = (tokenId, vision) => {
        pushUndo('tokens', objectsRef.current);
        setObjects((prev) => {
            const updated = prev.map((o) => o.id === tokenId ? { ...o, vision } : o);
            wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: updated });
            return updated;
        });
    };

    // Fog drawing handlers (master only, when fogMode is active)
    const onFogMouseDown = (e) => {
        if (!fogMode || e.button !== 0) return;
        e.stopPropagation();
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        fogStartRef.current = { x, y };
        setFogDrawing({ x, y, w: 0, h: 0 });
    };

    const onFogMouseMove = (e) => {
        if (!fogMode || !fogStartRef.current) return;
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        const sx = fogStartRef.current.x, sy = fogStartRef.current.y;
        setFogDrawing({
            x: Math.min(sx, x), y: Math.min(sy, y),
            w: Math.abs(x - sx), h: Math.abs(y - sy),
        });
    };

    const onFogMouseUp = () => {
        if (!fogMode || !fogStartRef.current) return;
        fogStartRef.current = null;
        if (fogDrawing && fogDrawing.w > 5 && fogDrawing.h > 5) {
            handleUpdateFog([...fogZones, fogDrawing]);
        }
        setFogDrawing(null);
    };

    // Recompute visibility polygons only when tokens or walls change (not on camera move).
    // During a drag, `objects` gets a new array reference on every mousemove, but only the
    // dragged token's x/y actually changes — reuse cached polygons for every other token
    // instead of re-raycasting all of them each frame (computeVisibilityPolygon is O(walls)).
    const prevVisWallsRef = useRef(null);
    useEffect(() => {
        if (walls.length === 0) { visPolygonsRef.current = []; return; }
        const wallsChanged = prevVisWallsRef.current !== walls;
        prevVisWallsRef.current = walls;
        const prevById = new Map(visPolygonsRef.current.map(v => [v.id, v]));
        visPolygonsRef.current = objects
            .filter(o => o.vision)
            .map(o => {
                const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
                const cached = prevById.get(o.id);
                if (!wallsChanged && cached && cached.x === cx && cached.y === cy && cached.vision === o.vision) {
                    return cached;
                }
                return { id: o.id, x: cx, y: cy, vision: o.vision, pts: computeVisibilityPolygon(cx, cy, o.vision, walls) };
            });
    }, [objects, walls]);

    // Pencil drawings canvas render
    useLayoutEffect(() => {
        const canvas = drawingsCanvasRef.current;
        const viewport = viewportRef.current;
        if (!canvas || !viewport) return;

        const vw = viewport.clientWidth;
        const vh = viewport.clientHeight;
        if (canvas.width !== vw) canvas.width = vw;
        if (canvas.height !== vh) canvas.height = vh;

        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, vw, vh);

        const { zoom, x: camX, y: camY } = camera;
        const strokes = currentStroke ? [...drawings, currentStroke] : drawings;
        if (strokes.length === 0) return;

        ctx.lineCap  = 'round';
        ctx.lineJoin = 'round';
        strokes.forEach((s) => {
            if (s.pts.length < 2) return;
            ctx.beginPath();
            s.pts.forEach(({ x, y }, i) => {
                const sx = x * zoom + camX, sy = y * zoom + camY;
                i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
            });
            ctx.strokeStyle = s.color;
            ctx.lineWidth   = (s.width || 4) * zoom;
            ctx.stroke();
        });
    }, [drawings, currentStroke, camera, stageScale]);

    // Fog + walls canvas render
    useLayoutEffect(() => {
        const canvas = fogCanvasRef.current;
        const viewport = viewportRef.current;
        if (!canvas || !viewport) return;

        const vw = viewport.clientWidth;
        const vh = viewport.clientHeight;
        if (canvas.width !== vw) canvas.width = vw;
        if (canvas.height !== vh) canvas.height = vh;

        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, vw, vh);

        const { zoom, x: camX, y: camY } = camera;
        const allZones = fogDrawing ? [...fogZones, fogDrawing] : fogZones;
        const hasWalls = walls.length > 0 || wallPts.length > 0;

        if (allZones.length === 0 && !hasWalls) return;

        // Phase 1: draw fog zones
        if (allZones.length > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = isMaster ? 'rgba(20,10,0,0.28)' : 'rgba(0,0,0,0.92)';
            allZones.forEach(({ x, y, w: zw, h: zh }) => {
                ctx.fillRect(x * zoom + camX, y * zoom + camY, zw * zoom, zh * zoom);
            });
            ctx.restore();
        }

        // Phase 2: cut vision (destination-out), respecting walls
        if (allZones.length > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            objects.forEach((obj) => {
                if (!obj.vision) return;
                const wx = obj.x + obj.w / 2, wy = obj.y + obj.h / 2;
                const cx = wx * zoom + camX, cy = wy * zoom + camY;
                const r  = obj.vision * zoom;

                if (walls.length > 0) {
                    // Use cached visibility polygon (recomputed only when objects/walls change)
                    const cached = visPolygonsRef.current.find(v => v.id === obj.id);
                    const pts = cached?.pts ?? computeVisibilityPolygon(wx, wy, obj.vision, walls);
                    ctx.save();
                    ctx.beginPath();
                    pts.forEach(({ x, y }, i) => {
                        const sx = x * zoom + camX, sy = y * zoom + camY;
                        i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
                    });
                    ctx.closePath();
                    ctx.clip();
                    const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
                    g.addColorStop(0, 'rgba(0,0,0,1)');
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.beginPath();
                    ctx.arc(cx, cy, r, 0, Math.PI * 2);
                    ctx.fillStyle = g;
                    ctx.fill();
                    ctx.restore();
                } else {
                    // No walls — plain circle with soft edge
                    const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
                    g.addColorStop(0, 'rgba(0,0,0,1)');
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.beginPath();
                    ctx.arc(cx, cy, r, 0, Math.PI * 2);
                    ctx.fillStyle = g;
                    ctx.fill();
                }
            });
            ctx.restore();
        }

        // Phase 3: draw polyline walls for master (players see nothing)
        if (isMaster && hasWalls) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = 'rgba(220, 80, 40, 0.95)';
            ctx.lineWidth   = 3;
            ctx.lineCap     = 'round';
            ctx.lineJoin    = 'round';

            const drawPolyline = (pts, preview) => {
                if (pts.length === 0) return;
                ctx.beginPath();
                pts.forEach(({ x, y }, i) => {
                    const sx = x * zoom + camX, sy = y * zoom + camY;
                    i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
                });
                if (preview) ctx.lineTo(preview.x * zoom + camX, preview.y * zoom + camY);
                ctx.closePath();
                ctx.fillStyle = 'rgba(110, 25, 10, 0.50)';
                ctx.fill();
                ctx.stroke();
                // snap-to-close indicator: green circle on first point when snapping
                if (preview?.snapping && pts.length > 0) {
                    const fx = pts[0].x * zoom + camX, fy = pts[0].y * zoom + camY;
                    ctx.beginPath();
                    ctx.arc(fx, fy, 10, 0, Math.PI * 2);
                    ctx.strokeStyle = '#44ff88';
                    ctx.lineWidth   = 2.5;
                    ctx.stroke();
                    ctx.strokeStyle = 'rgba(220, 80, 40, 0.95)';
                    ctx.lineWidth   = 3;
                }
                // vertex dots
                ctx.fillStyle = 'rgba(220, 80, 40, 0.95)';
                pts.forEach(({ x, y }) => {
                    ctx.beginPath();
                    ctx.arc(x * zoom + camX, y * zoom + camY, 4, 0, Math.PI * 2);
                    ctx.fill();
                });
            };

            walls.forEach(w => drawPolyline(w.pts));
            if (wallPts.length > 0) drawPolyline(wallPts, wallPreview);
            ctx.restore();
        }
    }, [fogZones, fogDrawing, walls, wallPts, wallPreview, camera, objects, isMaster, stageScale]);

    // ── Scene actions ─────────────────────────────────────────────────────────
    const handleAddScene = () => wsSend('add_scene', { name: `Сцена ${scenes.length + 1}` });

    const handleSwitchScene = (sceneId) => {
        if (sceneId === activeSceneId) return;
        setScenes((prev) => prev.map((s) =>
            s.id === activeSceneIdRef.current ? { ...s, tokens: objects } : s
        ));
        wsSend('switch_scene', { scene_id: sceneId, current_scene_id: activeSceneIdRef.current, current_tokens: objects });
    };

    const handleRevealScene  = () => wsSend('reveal_scene', { scene_id: activeSceneId });

    const handleDeleteScene  = (sceneId) => {
        if (scenes.length <= 1) return;
        wsSend('delete_scene', { scene_id: sceneId });
        if (sceneId === activeSceneId) {
            const other = scenes.find((s) => s.id !== sceneId);
            if (other) handleSwitchScene(other.id);
        }
    };

    const handleRenameSubmit = (sceneId) => {
        if (renameValue.trim()) wsSend('rename_scene', { scene_id: sceneId, name: renameValue.trim() });
        setRenamingId(null);
        setRenameValue('');
    };

    const poolSize = Object.values(dicePool).reduce((a, b) => a + b, 0);

    const addToPool = (sides, delta) => setDicePool((prev) => {
        const size = Object.values(prev).reduce((a, b) => a + b, 0);
        if (delta > 0 && size >= MAX_POOL_DICE) return prev;
        const next = Math.max((prev[sides] || 0) + delta, 0);
        const copy = { ...prev };
        if (next) copy[sides] = next; else delete copy[sides];
        return copy;
    });

    const pickDiceColor = (c) => { setDiceColor(c); localStorage.setItem('diceColor', c); };
    const toggleDiceSound = () => setDiceSound((on) => { localStorage.setItem('diceSound', on ? 'off' : 'on'); return !on; });

    // Numbers are rolled here, as before; the 3D throw only animates them.
    const handleRoll = () => {
        if (!poolSize || diceRolling) return;
        const pool = DICE_TYPES.flatMap((sides) =>
            Array.from({ length: dicePool[sides] || 0 }, () => ({ sides, value: rollDice(sides) })));
        const rolls = pool.map((d) => d.value);
        const result = rolls.reduce((a, b) => a + b, 0) + diceModifier;
        const entry = {
            dice: poolLabel(dicePool, diceModifier), rolls, result, pool, color: diceColor,
            modifier: diceModifier, time: new Date().toLocaleTimeString(),
        };
        setDiceRolling(true);
        setLastRoll(null);
        wsSend('roll_dice', entry);
        const shown = diceTrayRef.current ? diceTrayRef.current.roll(pool) : Promise.resolve();
        shown.finally(() => { setDiceRolling(false); setLastRoll(entry); });
    };

    // Someone else's roll: throw it in the corner tray, then hide it after a pause.
    useEffect(() => {
        if (!popupSettled) return;
        const t = setTimeout(() => setDicePopup(null), DICE_POPUP_MS);
        return () => clearTimeout(t);
    }, [popupSettled, dicePopup?.key]);

    // ── Image/token upload ────────────────────────────────────────────────────
    const handleImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';
        setIsUploading(true);
        try {
            const src  = await uploadFile(file);
            const drop = pendingDropPosRef.current;
            pendingDropPosRef.current = null;
            const pos  = drop ? snapToGrid(drop.x - 100, drop.y - 75) : snapToGrid(200, 200);
            const newObj = { id: Date.now(), type: 'image', ...pos, w: 200, h: 150, src, label: file.name };
            pushUndo('tokens', objectsRef.current);
            setObjects((prev) => { const u = [...prev, newObj]; wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
        } catch (err) {
            alert(err.message || 'Помилка завантаження зображення');
        } finally {
            setIsUploading(false);
        }
    };

    const handleTokenImageSelect = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';
        setIsUploading(true);
        try {
            const src  = await uploadFile(file);
            const drop = pendingDropPosRef.current;
            pendingDropPosRef.current = null;
            const pos  = drop ? snapToGrid(drop.x - grid.size / 2, drop.y - grid.size / 2) : snapToGrid(200, 200);
            const newToken = { id: Date.now(), type: 'token', ...pos, w: grid.size, h: grid.size, src, label: file.name.replace(/\.[^.]+$/, '') };
            pushUndo('tokens', objectsRef.current);
            setObjects((prev) => { const u = [...prev, newToken]; wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
        } catch (err) {
            alert(err.message || 'Помилка завантаження токена');
        } finally {
            setIsUploading(false);
        }
    };

    const handleDelete = () => {
        if (!selectedId) return;
        pushUndo('tokens', objectsRef.current);
        setObjects((prev) => { const u = prev.filter((o) => o.id !== selectedId); wsSend('delete_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
        setSelectedId(null);
    };

    // ── Context menu ─────────────────────────────────────────────────────────
    const closeContextMenu = () => setContextMenu(null);

    const onContextMenu = (e) => {
        if (wallMode) return; // wall mode owns right-click
        e.preventDefault();
        if (!isMaster) return;
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        const obj = getObjectAt(x, y);
        setContextMenu({
            screenX: e.clientX, screenY: e.clientY,
            canvasX: x, canvasY: y,
            type: obj ? obj.type : 'canvas',
            objectId: obj?.id ?? null,
        });
    };

    const handleCtxAddMap = () => {
        pendingDropPosRef.current = { x: contextMenu.canvasX, y: contextMenu.canvasY };
        closeContextMenu();
        fileInputRef.current.click();
    };

    const handleCtxAddToken = () => {
        pendingDropPosRef.current = { x: contextMenu.canvasX, y: contextMenu.canvasY };
        closeContextMenu();
        tokenFileInputRef.current.click();
    };

    const handleCtxDelete = () => {
        const id = contextMenu.objectId;
        closeContextMenu();
        pushUndo('tokens', objectsRef.current);
        setObjects(prev => { const u = prev.filter(o => o.id !== id); wsSend('delete_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
        if (selectedId === id) setSelectedId(null);
    };

    const handleCtxToggleLock = () => {
        const id = contextMenu.objectId;
        closeContextMenu();
        pushUndo('tokens', objectsRef.current);
        setObjects(prev => { const u = prev.map(o => o.id === id ? { ...o, locked: !o.locked } : o); wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
    };

    const handleCtxToggleHide = () => {
        const id = contextMenu.objectId;
        closeContextMenu();
        pushUndo('tokens', objectsRef.current);
        setObjects(prev => { const u = prev.map(o => o.id === id ? { ...o, hidden: !o.hidden } : o); wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
    };

    const handleCtxCopy = () => {
        const id = contextMenu.objectId;
        closeContextMenu();
        const original = objects.find(o => o.id === id);
        if (!original) return;
        const copy = { ...original, id: Date.now(), x: original.x + 20, y: original.y + 20 };
        pushUndo('tokens', objectsRef.current);
        setObjects(prev => { const u = [...prev, copy]; wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u }); return u; });
    };

    const handleCtxAddToInitiative = () => {
        const obj = objects.find(o => o.id === contextMenu.objectId);
        closeContextMenu();
        if (!obj || obj.type !== 'token') return;
        if (initiativeList.find(e => e.token_id === obj.id)) return;
        const entry = {
            id: String(obj.id),
            name: obj.label || 'Токен',
            initiative: rollDice(20),
            hp_current: obj.hp_current ?? null,
            hp_max: obj.hp_max ?? null,
            character_id: obj.character_id ?? null,
            token_id: obj.id,
        };
        const newList = [...initiativeList, entry].sort((a, b) => b.initiative - a.initiative);
        setInitiativeList(newList);
        sendInitiative(newList, initiativeTurnId, initiativeRound, initiativeVisible);
    };

    const handleCtxToggleCondition = (conditionId) => {
        const id = contextMenu.objectId;
        pushUndo('tokens', objectsRef.current);
        setObjects(prev => {
            const u = prev.map(o => {
                if (o.id !== id) return o;
                const conds = o.conditions || [];
                const next = conds.includes(conditionId)
                    ? conds.filter(c => c !== conditionId)
                    : [...conds, conditionId];
                return { ...o, conditions: next };
            });
            wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u });
            return u;
        });
    };


    const handleTokenFieldChange = (id, field, value) => {
        setObjects(prev => {
            const u = prev.map(o => o.id === id
                ? { ...o, [field]: field === 'notes' ? value : (value === '' ? null : Number(value)) }
                : o
            );
            objectsRef.current = u;
            // Debounced: this fires on every keystroke, so we batch the WS send/DB write
            // instead of round-tripping (and risking a self-echo overwrite) per character.
            clearTimeout(fieldChangeDebounceRef.current);
            fieldChangeDebounceRef.current = setTimeout(() => {
                wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: objectsRef.current });
            }, 400);
            return u;
        });
    };

    const handleTokenAttacksChange = (id, updater) => {
        setObjects(prev => {
            const u = prev.map(o => o.id === id ? { ...o, attacks: updater(o.attacks || []) } : o);
            objectsRef.current = u;
            clearTimeout(fieldChangeDebounceRef.current);
            fieldChangeDebounceRef.current = setTimeout(() => {
                wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: objectsRef.current });
            }, 400);
            return u;
        });
    };
    const addTokenAttack    = (id) => handleTokenAttacksChange(id, (atks) => [...atks, { id: Date.now(), name: 'Атака', bonus: '+0', damage: '1d6' }]);
    const updateTokenAttack = (id, attackId, field, value) => handleTokenAttacksChange(id, (atks) => atks.map(a => a.id === attackId ? { ...a, [field]: value } : a));
    const removeTokenAttack = (id, attackId) => handleTokenAttacksChange(id, (atks) => atks.filter(a => a.id !== attackId));

    const handleGenerateToken = (player) => {
        const snapped = snapToGrid(200, 200);
        const newToken = {
            id:           Date.now(),
            type:         'token',
            ...snapped,
            w:            grid.size,
            h:            grid.size,
            src:          player.character_avatar || null,
            label:        player.character_name || player.username,
            character_id: player.character_id,
            hp_current:   player.hp_current,
            hp_max:       player.hp_max,
        };
        pushUndo('tokens', objectsRef.current);
        setObjects((prev) => {
            const u = [...prev, newToken];
            wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: u });
            return u;
        });
    };

    const handleKickPlayer = async (player) => {
        if (!confirm(`Видалити ${player.character_name || player.username} з сесії?`)) return;
        try {
            await authApi.delete(`/table/${code}/players/${player.user_id}/kick/`);
        } catch (error) {
            console.error('Kick player error:', error);
        }
    };

    // ── Viewport handlers (pan + drag/resize compose here) ───────────────────
    const onViewportMouseDown = (e) => {
        onPanStart(e);
        if (rulerMode) {
            if (e.button === 0) {
                const pos = toCanvasCoords(e.clientX, e.clientY);
                setRulerStart(pos);
                setRulerEnd(pos);
            }
            return;
        }
        if (wallMode) return;
        if (pencilMode) {
            eraserMode ? onPencilErase(e) : onPencilMouseDown(e);
            return;
        }
        if (fogMode) {
            if (e.button !== 1) {
                const { x, y } = toCanvasCoords(e.clientX, e.clientY);
                if (!getObjectAt(x, y)) onFogMouseDown(e);
            }
            return;
        }
        if (e.button === 0) {
            const { x, y } = toCanvasCoords(e.clientX, e.clientY);
            if (!getObjectAt(x, y)) setSelectedId(null);
        }
    };
    const onViewportMouseMove = (e) => {
        mouseWorldRef.current = toCanvasCoords(e.clientX, e.clientY);
        onPanMove(e);
        if (rulerMode) {
            if (rulerStart) setRulerEnd(toCanvasCoords(e.clientX, e.clientY));
            return;
        }
        if (wallMode) {
            onWallMouseMove(e);
            return;
        }
        if (pencilMode) {
            onPencilMouseMove(e);
            return;
        }
        if (fogMode) {
            if (dragging || resizing) { onMouseMove(e); } else { onFogMouseMove(e); }
            return;
        }
        onMouseMove(e);
    };
    const onViewportMouseUp = (e) => {
        onPanEnd(e);
        if (rulerMode) return; // ruler stays until mode is toggled off
        if (wallMode) return;
        if (pencilMode) {
            onPencilMouseUp();
            return;
        }
        if (fogMode) {
            if (dragging || resizing) { onMouseUp(); } else { onFogMouseUp(); }
            return;
        }
        onMouseUp();
    };

    // ── Drag / Resize ─────────────────────────────────────────────────────────
    const getObjectAt = (x, y) => {
        const hits = (o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
        // Tokens always take priority over background images regardless of array order.
        for (let i = objects.length - 1; i >= 0; i--) {
            if (objects[i].type === 'token' && hits(objects[i])) return objects[i];
        }
        for (let i = objects.length - 1; i >= 0; i--) {
            if (hits(objects[i])) return objects[i];
        }
        return null;
    };

    const isResizeHandle = (obj, x, y) => {
        const s = 12 / cameraRef.current.zoom;
        return x >= obj.x + obj.w - s && x <= obj.x + obj.w + s / 2
            && y >= obj.y + obj.h - s && y <= obj.y + obj.h + s / 2;
    };

    const onMouseDown = (e) => {
        if (e.button !== 0) return;
        if (contextMenu) { closeContextMenu(); return; }
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        const obj = getObjectAt(x, y);
        if (!obj) { setSelectedId(null); return; }
        setSelectedId(obj.id);
        if (obj.locked) return; // locked — nobody drags
        dragUndoSnapshotRef.current = objectsRef.current; // committed in onMouseUp only if it actually changed
        if (isMaster && isResizeHandle(obj, x, y)) {
            setResizing({ id: obj.id, startX: x, startY: y, startW: obj.w, startH: obj.h });
            return;
        }
        const drag = { id: obj.id, offsetX: x - obj.x, offsetY: y - obj.y };
        draggingRef.current = drag;
        setDragging(drag);
    };

    const onMouseMove = (e) => {
        // Use refs instead of state — state updates are async, so stale-closure mousemove
        // events fired after mouseup would still see the old dragging value and keep moving.
        const activeDrag = draggingRef.current;
        if (!activeDrag && !resizing) return;
        const { x, y } = toCanvasCoords(e.clientX, e.clientY);
        if (resizing) {
            const dx = x - resizing.startX, dy = y - resizing.startY;
            setObjects((prev) => prev.map((o) =>
                o.id === resizing.id ? { ...o, w: Math.max(30, resizing.startW + dx), h: Math.max(30, resizing.startH + dy) } : o
            ));
            return;
        }
        if (activeDrag) {
            const pos = snapToGrid(x - activeDrag.offsetX, y - activeDrag.offsetY);
            // Collision math runs against objectsRef (always current) BEFORE calling setObjects —
            // React 18+ does not run the setState updater synchronously inline, so mutating an
            // outer bx/by from inside the updater and reading it right after was reading stale values.
            const token = objectsRef.current.find(o => o.id === activeDrag.id);
            let fx = pos.x, fy = pos.y;
            if (token && token.type === 'token' && walls.length > 0) {
                const blocked = (nx, ny) => walls.some(w => wallBlocksRect(w, nx, ny, token.w, token.h));
                const dx = pos.x - token.x;
                const dy = pos.y - token.y;
                fx = token.x; fy = token.y;

                if (!blocked(pos.x, pos.y)) {
                    fx = pos.x; fy = pos.y;
                } else if (dx !== 0 || dy !== 0) {
                    let slid = false;
                    outer: for (const wall of walls) {
                        if (!wallBlocksRect(wall, pos.x, pos.y, token.w, token.h)) continue;
                        for (let i = 0; i < wall.pts.length - 1; i++) {
                            const a = wall.pts[i], b = wall.pts[i + 1];
                            const wx = b.x - a.x, wy = b.y - a.y;
                            const wLen = Math.sqrt(wx * wx + wy * wy);
                            if (wLen < 1e-10) continue;
                            const tx = wx / wLen, ty = wy / wLen;
                            const dot = dx * tx + dy * ty;
                            const sx = token.x + dot * tx;
                            const sy = token.y + dot * ty;
                            if (!blocked(sx, sy)) {
                                fx = sx; fy = sy;
                                slid = true;
                                break outer;
                            }
                        }
                    }
                    if (!slid) {
                        if (!blocked(pos.x, token.y)) fx = pos.x;
                        else if (!blocked(token.x, pos.y)) fy = pos.y;
                    }
                }
            }

            const bx = fx, by = fy;
            setObjects((prev) => prev.map(o => o.id === activeDrag.id ? { ...o, x: fx, y: fy } : o));

            dragPosRef.current = { id: activeDrag.id, x: bx, y: by };
            const now = Date.now();
            if (now - lastDragSendRef.current >= 16) {
                wsSend('drag_preview', { id: activeDrag.id, x: bx, y: by });
                lastDragSendRef.current = now;
            }
        }
    };

    const onMouseUp = () => {
        if (dragging) {
            const pos = dragPosRef.current;
            if (pos && pos.id === dragging.id) {
                wsSend('move_token', { id: pos.id, x: pos.x, y: pos.y });
            } else {
                const obj = objects.find((o) => o.id === dragging.id);
                if (obj) wsSend('move_token', { id: obj.id, x: obj.x, y: obj.y });
            }
            dragPosRef.current = null;
        }
        if (resizing) wsSend('add_image', { scene_id: activeSceneIdRef.current, tokens: objects });
        if (dragging || resizing) {
            if (dragUndoSnapshotRef.current && JSON.stringify(dragUndoSnapshotRef.current) !== JSON.stringify(objects)) {
                pushUndo('tokens', dragUndoSnapshotRef.current);
            }
            setScenes((prev) => prev.map((s) =>
                s.id === activeSceneIdRef.current ? { ...s, tokens: objects } : s
            ));
        }
        dragUndoSnapshotRef.current = null;
        draggingRef.current = null;
        setDragging(null);
        setResizing(null);
    };

    // ── Render ────────────────────────────────────────────────────────────────
    if (!session) return <div className="rm-page"><SplashScreen /></div>;

    const transformStyle = { position: 'absolute', width: '100%', height: '100%', transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`, transformOrigin: '0 0', userSelect: 'none' };

    // ── HUD helpers ──
    const activeMode = rulerMode ? 'ruler' : fogMode ? 'fog' : wallMode ? 'walls' : pencilMode ? 'pencil' : 'select';
    const setToolMode = (m) => {
        setRulerMode(m === 'ruler');
        setFogMode(m === 'fog');
        setWallMode(m === 'walls');
        setPencilMode(m === 'pencil');
        if (m !== 'pencil') setEraserMode(false);
        if (m !== 'walls') { setWallPts([]); setWallPreview(null); }
    };
    const toggleMode  = (m) => setToolMode(activeMode === m ? null : m);
    const toggleDrawer = (id) => setDrawer(prev => (prev === id ? null : id));
    const zoomBy = (f) => setCamera((c) => ({ ...c, zoom: clamp(c.zoom * f, ZOOM_MIN, ZOOM_MAX) }));

    const copyCode = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCodeCopied(true);
            setTimeout(() => setCodeCopied(false), 1500);
        } catch { /* clipboard unavailable */ }
    };

    // Upload a map/token into the middle of what the DM is currently looking at
    const uploadAtCenter = (inputRef) => {
        const vp = viewportRef.current;
        if (vp) {
            const r = vp.getBoundingClientRect();
            pendingDropPosRef.current = toCanvasCoords(r.left + r.width / 2, r.top + r.height / 2);
        }
        inputRef.current?.click();
    };

    const activeScene = scenes.find((s) => s.id === activeSceneId);
    const dockTools   = DOCK_TOOLS.filter((t) => isMaster || !t.dm);
    const currentTool = DOCK_TOOLS.find((t) => t.id === drawer);
    const showInit    = isMaster || initiativeVisible;
    const sideTab     = showInit ? rightPanelTab : 'log';
    const popPlayer   = sessionPlayers.find((p) => p.user_id === playerPopId);
    const statToken   = isMaster && selectedId
        ? objects.find((o) => o.id === selectedId && o.type === 'token' && !o.character_id)
        : null;

    return (
        <div className="rm-page">
            {/* ═══════════ Полотно (поза масштабованою сценою — координати 1:1) ═══════════ */}
            {showSplash ? <SplashScreen /> : (
                <div
                    ref={viewportRef}
                    className="gt-viewport"
                    style={grid.background ? { backgroundImage: `url(${resolveMediaSrc(grid.background)})` } : undefined}
                    onMouseDown={onViewportMouseDown}
                    onMouseMove={onViewportMouseMove}
                    onMouseUp={onViewportMouseUp}
                    onMouseLeave={() => { isPanning.current = false; onMouseUp(); if (wallMode) setWallPreview(null); if (pencilMode) onPencilMouseUp(); }}
                    onClick={wallMode ? onWallClick : undefined}
                    onContextMenu={wallMode ? onWallRightClick : onContextMenu}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={onTemplateDrop}
                >
                        {/* Layer 1 — background images */}
                        <div style={{ ...transformStyle, zIndex: 1, pointerEvents: 'none' }}>
                            {objects.filter(o => o.type === 'image' && (isMaster || !o.hidden)).map((obj) => (
                                <div key={obj.id} style={{
                                    position: 'absolute', left: obj.x, top: obj.y, width: obj.w, height: obj.h,
                                    border: '1px solid #3a2e1e',
                                    outline: selectedId === obj.id ? '2px solid #ffb100' : 'none',
                                    outlineOffset: '1px',
                                    borderRadius: '4px', overflow: 'hidden',
                                    opacity: obj.hidden ? 0.35 : 1,
                                }}>
                                    {obj.src && <img src={resolveMediaSrc(obj.src)} alt={obj.label} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />}
                                    {isMaster && selectedId === obj.id && <div style={resizeHandleStyle} />}
                                </div>
                            ))}
                        </div>

                        {/* Layer 2 — grid */}
                        <GridOverlay camera={camera} grid={grid} viewportRef={viewportRef} zIndex={2} />

                        {/* Layer 3 — tokens */}
                        <div ref={canvasRef} style={{ ...transformStyle, zIndex: 3, backgroundColor: 'transparent', cursor: wallMode ? 'crosshair' : pencilMode ? 'crosshair' : fogMode ? 'crosshair' : rulerMode ? 'crosshair' : (isPanning.current ? 'grabbing' : 'default') }} onMouseDown={(wallMode || pencilMode) ? undefined : onMouseDown}>
                            {objects
                                .filter(obj => isMaster || !obj.hidden)
                                .map((obj) => {
                                const hpPct = (obj.type === 'token' && obj.hp_max)
                                    ? Math.max(0, obj.hp_current / obj.hp_max) : null;
                                const hpColor = hpPct === null ? null : hpBarColor(hpPct);
                                const activeInitTokenId = initiativeList.find(e => e.id === initiativeTurnId)?.token_id ?? null;
                                const isActiveTurn = obj.type === 'token' && activeInitTokenId !== null && obj.id === activeInitTokenId;
                                return (
                                    <div key={obj.id} data-token="1" style={{
                                        position: 'absolute', left: obj.x, top: obj.y, width: obj.w, height: obj.h,
                                        overflow: 'visible',
                                        cursor: obj.locked ? 'not-allowed' : 'grab',
                                        opacity: obj.hidden ? 0.35 : 1,
                                        pointerEvents: obj.type === 'image' ? 'none' : 'auto',
                                        }}>
                                        {/* The visual circle / rect */}
                                        <div style={{
                                            width: '100%', height: '100%',
                                            border: selectedId === obj.id ? '2px solid #fff' : isActiveTurn ? '2px solid #00e5ff' : obj.borderColor ? `2px solid ${obj.borderColor}` : obj.type === 'token' ? '2px solid #f5a50f' : '2px solid transparent',
                                            borderRadius: obj.type === 'token' ? '50%' : '4px',
                                            overflow: 'hidden',
                                            backgroundColor: obj.type === 'token' ? '#2a1a10' : 'transparent',
                                            boxShadow: selectedId === obj.id ? '0 0 0 2px #ffb100, 0 0 14px 3px rgba(255,177,0,0.6)' : isActiveTurn ? '0 0 10px 3px rgba(0,229,255,0.55)' : obj.type === 'token' ? '0 4px 10px rgba(0,0,0,0.6)' : undefined,
                                        }}>
                                            {obj.type === 'token' && obj.src && (
                                                <img src={resolveMediaSrc(obj.src)} alt={obj.label} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
                                            )}
                                            {obj.type === 'token' && !obj.src && <div style={tokenLabelStyle}>{obj.label}</div>}
                                        </div>
                                        {/* HP bar below circle */}
                                        {hpPct !== null && (
                                            <div style={{ position: 'absolute', top: '105%', left: '5%', width: '90%', height: 5, backgroundColor: '#222', borderRadius: 3 }}>
                                                <div style={{ width: `${hpPct * 100}%`, height: '100%', backgroundColor: hpColor, borderRadius: 3, transition: 'width 0.3s' }} />
                                            </div>
                                        )}
                                        {/* HP numbers */}
                                        {hpPct !== null && (
                                            <div style={{ position: 'absolute', top: 'calc(105% + 7px)', left: 0, width: '100%', textAlign: 'center', fontSize: 9, color: '#aaa', pointerEvents: 'none' }}>
                                                {obj.hp_current}/{obj.hp_max}
                                            </div>
                                        )}
                                        {/* Condition badges */}
                                        {obj.type === 'token' && (obj.conditions || []).length > 0 && (
                                            <div style={{ position: 'absolute', bottom: '105%', left: '50%', transform: 'translateX(-50%)', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, pointerEvents: 'none', width: 'max-content', maxWidth: 150 }}>
                                                {(obj.conditions || []).map(cid => {
                                                    const c = CONDITIONS.find(c => c.id === cid);
                                                    return c ? (
                                                        <span key={cid} style={{ fontSize: 9, lineHeight: 1, background: 'rgba(20,8,0,0.88)', border: '1px solid #c8a030', color: '#ffc400', borderRadius: 3, padding: '2px 4px', whiteSpace: 'nowrap', fontWeight: 600, letterSpacing: 0.3 }}>{c.label}</span>
                                                    ) : null;
                                                })}
                                            </div>
                                        )}
                                        {/* Status badges */}
                                        {obj.locked && (
                                            <div style={{ position: 'absolute', top: -8, right: -8, fontSize: 11, background: '#1a1208', border: '1px solid #5e3a03', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>🔒</div>
                                        )}
                                        {obj.hidden && isMaster && (
                                            <div style={{ position: 'absolute', top: -8, left: -8, fontSize: 11, background: '#1a1208', border: '1px solid #5e3a03', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>👁️</div>
                                        )}
                                        {/* Resize handle */}
                                        {isMaster && selectedId === obj.id && obj.type === 'token' && <div style={resizeHandleStyle} />}
                                    </div>
                                );
                            })}
                        </div>

                        {/* Layer 3.5 — pencil drawings (below fog, so fog hides them outside vision) */}
                        <canvas
                            ref={drawingsCanvasRef}
                            style={{
                                position: 'absolute', top: 0, left: 0,
                                width: '100%', height: '100%', zIndex: 4,
                                pointerEvents: 'none',
                            }}
                        />

                        {/* Layer 4 — fog canvas (above tokens so fog hides them; vision circles cut through) */}
                        <canvas
                            ref={fogCanvasRef}
                            style={{
                                position: 'absolute', top: 0, left: 0,
                                width: '100%', height: '100%', zIndex: 5,
                                pointerEvents: 'none',
                                cursor: fogMode ? 'crosshair' : 'default',
                            }}
                        />

                        {/* Layer 5 — click targets for images */}
                        <div style={{ ...transformStyle, zIndex: 6, pointerEvents: 'none' }}>
                            {objects.filter(o => o.type === 'image').map((obj) => (
                                <div key={obj.id} onMouseDown={(wallMode || pencilMode) ? undefined : onMouseDown} style={{ position: 'absolute', left: obj.x, top: obj.y, width: obj.w, height: obj.h, cursor: wallMode ? 'crosshair' : 'grab', pointerEvents: 'auto' }}>
                                    {isMaster && selectedId === obj.id && <div style={resizeHandleStyle} />}
                                </div>
                            ))}
                        </div>

                        {/* Layer 6 — ruler overlay */}
                        {rulerMode && rulerStart && rulerEnd && (() => {
                            const sx = rulerStart.x * camera.zoom + camera.x;
                            const sy = rulerStart.y * camera.zoom + camera.y;
                            const ex = rulerEnd.x * camera.zoom + camera.x;
                            const ey = rulerEnd.y * camera.zoom + camera.y;
                            const cellSize = grid.size || 60;
                            const dCellX = Math.round(Math.abs(rulerEnd.x - rulerStart.x) / cellSize);
                            const dCellY = Math.round(Math.abs(rulerEnd.y - rulerStart.y) / cellSize);
                            const cells = Math.max(dCellX, dCellY);
                            const ft = cells * 5;
                            const mx = (sx + ex) / 2;
                            const my = (sy + ey) / 2;
                            return (
                                <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 7, pointerEvents: 'none', overflow: 'visible' }}>
                                    <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="#ffb100" strokeWidth={3} strokeLinecap="round" strokeDasharray="8 4" />
                                    <circle cx={sx} cy={sy} r={5} fill="#ffb100" />
                                    <circle cx={ex} cy={ey} r={5} fill="#ffb100" />
                                    <text x={mx} y={my - 10} textAnchor="middle" fontSize={18}
                                        stroke="#000" strokeWidth={4} paintOrder="stroke" fill="#fff" fontFamily="Jaini, system-ui">
                                        {cells} кл · {ft} ft
                                    </text>
                                </svg>
                            );
                        })()}

                        {/* Layer 7 — ping overlay */}
                        {pings.length > 0 && (() => {
                            const vw = viewportRef.current?.clientWidth  ?? 800;
                            const vh = viewportRef.current?.clientHeight ?? 600;
                            const cellSize = grid.size || 60;
                            const margin = 44;
                            return (
                                <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 8, pointerEvents: 'none', overflow: 'hidden' }}>
                                    {pings.map(ping => {
                                        const sx = ping.x * camera.zoom + camera.x;
                                        const sy = ping.y * camera.zoom + camera.y;
                                        const color = PING_COLORS[Array.from(String(ping.username)).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % PING_COLORS.length, 0)];
                                        const onScreen = sx >= -10 && sx <= vw + 10 && sy >= -10 && sy <= vh + 10;
                                        const fadeStyle = { opacity: ping.fading ? 0 : 1, transition: 'opacity 1s' };

                                        if (onScreen) {
                                            return (
                                                <g key={ping.id} style={fadeStyle}>
                                                    <circle cx={sx} cy={sy} r="8" fill="none" stroke={color} strokeWidth="2">
                                                        <animate attributeName="r" from="8" to="44" dur="1.4s" repeatCount="indefinite" />
                                                        <animate attributeName="opacity" from="0.7" to="0" dur="1.4s" repeatCount="indefinite" />
                                                    </circle>
                                                    <circle cx={sx} cy={sy} r="8" fill="none" stroke={color} strokeWidth="2">
                                                        <animate attributeName="r" from="8" to="44" dur="1.4s" begin="0.5s" repeatCount="indefinite" />
                                                        <animate attributeName="opacity" from="0.7" to="0" dur="1.4s" begin="0.5s" repeatCount="indefinite" />
                                                    </circle>
                                                    <circle cx={sx} cy={sy} r="5" fill={color} opacity="0.95" />
                                                    <text x={sx} y={sy - 14} textAnchor="middle" fontSize="12" fontWeight="bold"
                                                        stroke="#000" strokeWidth="3" paintOrder="stroke" fill={color}>
                                                        {ping.username}
                                                    </text>
                                                </g>
                                            );
                                        } else {
                                            // Off-screen: edge arrow
                                            const cx = vw / 2, cy = vh / 2;
                                            const dx = sx - cx, dy = sy - cy;
                                            const absDx = Math.abs(dx), absDy = Math.abs(dy);
                                            const availW = cx - margin, availH = cy - margin;
                                            let ex, ey;
                                            if (absDx < 1 && absDy < 1) { ex = cx; ey = cy; }
                                            else if (absDx * availH > absDy * availW) {
                                                const s = availW / absDx;
                                                ex = cx + dx * s; ey = cy + dy * s;
                                            } else {
                                                const s = availH / absDy;
                                                ex = cx + dx * s; ey = cy + dy * s;
                                            }
                                            const angle = Math.atan2(dy, dx) * 180 / Math.PI;
                                            const wCx = (cx - camera.x) / camera.zoom;
                                            const wCy = (cy - camera.y) / camera.zoom;
                                            const distFt = Math.max(
                                                Math.round(Math.abs(ping.x - wCx) / cellSize),
                                                Math.round(Math.abs(ping.y - wCy) / cellSize)
                                            ) * 5;
                                            return (
                                                <g key={ping.id} style={fadeStyle}>
                                                    <circle cx={ex} cy={ey} r="20" fill="rgba(0,0,0,0.72)" />
                                                    <g transform={`translate(${ex},${ey}) rotate(${angle})`}>
                                                        <polygon points="20,0 -10,-9 -10,9" fill={color} />
                                                    </g>
                                                    <text x={ex} y={ey + 32} textAnchor="middle" fontSize="10" fontWeight="bold"
                                                        stroke="#000" strokeWidth="3" paintOrder="stroke" fill={color}>
                                                        {ping.username}
                                                    </text>
                                                    <text x={ex} y={ey + 43} textAnchor="middle" fontSize="9"
                                                        stroke="#000" strokeWidth="2" paintOrder="stroke" fill="#aaa">
                                                        ~{distFt} ft
                                                    </text>
                                                </g>
                                            );
                                        }
                                    })}
                                </svg>
                            );
                        })()}
                </div>
            )}

            {/* Hidden file inputs — triggered from the map drawer and the context menu */}
            {isMaster && (<>
                <input type="file" accept="image/*" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImageUpload} />
                <input type="file" accept="image/*" ref={tokenFileInputRef} style={{ display: 'none' }} onChange={handleTokenImageSelect} />
                <input type="file" accept="image/*" ref={bgFileInputRef} style={{ display: 'none' }} onChange={handleBackgroundUpload} />
            </>)}

            {/* ═══════════ HUD (сцена 1920×880, масштабується під вікно) ═══════════ */}
            <div className="rm-stage gt-hud" style={{ '--s': stageScale }}>

                {/* ── Return To Site ── */}
                <div className="rm-sign-wrap">
                    <a href="/table" className="rm-sign" onClick={(e) => { e.preventDefault(); navigate('/table'); }}>
                        Покинути стіл
                    </a>
                </div>

                {/* ── Верхня панель: сесія, режими, масштаб ── */}
                <div className="rm-modebar" role="toolbar" aria-label="Інструменти полотна">
                    <span className="gt-session" title={session.name}>{session.name}</span>
                    <span className="gt-code" onClick={copyCode} title="Код кімнати — клікни, щоб скопіювати">{code}</span>
                    <span className={`gt-conn ${isConnected ? 'ok' : 'bad'}`} title={isConnected ? 'Підключено' : 'Перепідключення...'} />
                    {isMaster && <span className="gt-dm">DM</span>}
                    <span className="rm-sep" />
                    <button className={`rm-mode ${activeMode === 'select' ? 'on' : ''}`} onClick={() => setToolMode(null)} title="Вибір і переміщення">{UI_ICONS.cursor}</button>
                    <button className={`rm-mode ${activeMode === 'ruler' ? 'on' : ''}`} onClick={() => toggleMode('ruler')} title="Лінійка (або утримуй Tab)">{UI_ICONS.ruler}</button>
                    {isMaster && (<>
                        <button className={`rm-mode ${activeMode === 'fog' ? 'on' : ''}`} onClick={() => toggleMode('fog')} title="Туман війни (клік + тягни)">{UI_ICONS.cloud}</button>
                        <button className={`rm-mode ${activeMode === 'walls' ? 'on' : ''}`} onClick={() => toggleMode('walls')} title="Стіни">{UI_ICONS.wall}</button>
                        <button className={`rm-mode ${activeMode === 'pencil' ? 'on' : ''}`} onClick={() => toggleMode('pencil')} title="Олівець">{UI_ICONS.pencil}</button>
                    </>)}
                    <span className="rm-sep" />
                    <button className="rm-mode" onClick={() => zoomBy(0.8)} title="Віддалити">{UI_ICONS.minus}</button>
                    <span className="rm-zoom">{Math.round(camera.zoom * 100)}%</span>
                    <button className="rm-mode" onClick={() => zoomBy(1.2)} title="Наблизити">{UI_ICONS.plus}</button>
                    <button className="rm-mode" onClick={resetCamera} title="Скинути камеру">{UI_ICONS.fit}</button>
                    {session.has_wiki && (<>
                        <span className="rm-sep" />
                        <button className="rm-mode wide" onClick={() => window.open(`/wiki/${session.id}`, '_blank')}>{UI_ICONS.book} Wiki</button>
                    </>)}
                </div>

                {/* ── Опції активного режиму ── */}
                {isMaster && activeMode === 'fog' && (
                    <div className="gt-modeopts">
                        <span>Клік і тягни — накрити туманом</span>
                        {fogZones.length > 0 && <button className="rm-btn danger" onClick={handleClearFog}>Очистити туман</button>}
                    </div>
                )}
                {isMaster && activeMode === 'walls' && (
                    <div className="gt-modeopts">
                        <span>ЛКМ — точка · ПКМ — завершити · Esc — скасувати · Backspace — відмінити</span>
                        {wallPts.length > 0 && <span style={{ color: 'var(--gold)' }}>{wallPts.length} т.</span>}
                        {walls.length > 0 && <button className="rm-btn danger" onClick={handleClearWalls}>Очистити стіни</button>}
                    </div>
                )}
                {isMaster && activeMode === 'pencil' && (
                    <div className="gt-modeopts">
                        {!eraserMode && (<>
                            <div className="gt-swatches">
                                {PENCIL_COLORS.map(c => (
                                    <div key={c} className={`gt-swatch ${pencilColor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setPencilColor(c)} />
                                ))}
                                <input type="color" className="gt-color-input" value={pencilColor} onChange={e => setPencilColor(e.target.value)} title="Свій колір" />
                            </div>
                            <span>{pencilWidth}px</span>
                            <input type="range" min="1" max="20" value={pencilWidth} onChange={e => setPencilWidth(+e.target.value)} />
                        </>)}
                        <button className={`rm-btn ${eraserMode ? 'on' : ''}`} onClick={() => setEraserMode(p => !p)} title="Клік по мазку видаляє його">Гумка</button>
                        {drawings.length > 0 && <button className="rm-btn danger" onClick={handleClearDrawings}>Очистити малюнки</button>}
                    </div>
                )}

                {isUploading && <div className="rm-toast" role="status">Завантаження...</div>}

                {/* ── Картка гравця ── */}
                {popPlayer && (() => {
                    const p = popPlayer;
                    const isMe = p.user_id === currentUserId;
                    const hpPct = p.hp_max ? clamp(p.hp_current / p.hp_max, 0, 1) : null;
                    const linkedToken = isMaster && p.character_id ? objects.find((o) => o.character_id === p.character_id) : null;
                    return (
                        <div className="rm-editor" role="dialog" aria-label={p.character_name || p.username}>
                            <div className="rm-editor-head">
                                <span className="rm-mini" style={{ width: 40, height: 40, backgroundImage: p.character_avatar ? `url(${p.character_avatar})` : undefined }}>
                                    {!p.character_avatar && '🧙'}
                                </span>
                                <div className="rm-actor-name">
                                    <span>{p.character_name || p.username}{isMe ? ' ★' : ''}</span>
                                    {p.character_name && <small>{p.username}</small>}
                                </div>
                                <button className="rm-x" onClick={() => setPlayerPopId(null)} aria-label="Закрити">×</button>
                            </div>
                            <div className="rm-editor-body">
                                {hpPct !== null ? (
                                    <div className="rm-sec">
                                        <h5>Здоров'я</h5>
                                        <div className="rm-hp-line">
                                            <span>{p.hp_current}/{p.hp_max}</span>
                                            <div className="rm-hp-bar"><i style={{ width: `${hpPct * 100}%`, background: hpBarColor(hpPct) }} /></div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rm-sec"><p className="rm-hint">{p.character_id ? 'HP не вказано' : 'Гравець ще не обрав персонажа'}</p></div>
                                )}
                                {linkedToken && (
                                    <div className="rm-sec">
                                        <h5>Зір токена</h5>
                                        <div className="rm-row" style={{ alignItems: 'center' }}>
                                            <input
                                                type="number" min="0" max="600" step="5" className="rm-input sm"
                                                value={Math.round((linkedToken.vision || 0) / (grid.size || 60) * 5)}
                                                onChange={(e) => handleUpdateTokenVision(linkedToken.id, Math.round(Number(e.target.value) / 5 * (grid.size || 60)))}
                                            />
                                            <span className="rm-muted">ft</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                            {isMaster && (
                                <div className="rm-editor-foot">
                                    {p.character_id && (<>
                                        <button className="rm-btn" onClick={() => window.open(`/table/${code}/character/${p.character_id}`, '_blank')}>Лист персонажа</button>
                                        <button className="rm-btn primary" onClick={() => handleGenerateToken(p)}>Токен на мапу</button>
                                    </>)}
                                    {!isMe && <button className="rm-btn danger" onClick={() => { setPlayerPopId(null); handleKickPlayer(p); }}>Вигнати</button>}
                                </div>
                            )}
                        </div>
                    );
                })()}

                {/* ── Статистика токена (DM, токен без персонажа) ── */}
                {statToken && (() => {
                    const obj = statToken;
                    const hpPct = obj.hp_max ? clamp(obj.hp_current / obj.hp_max, 0, 1) : null;
                    return (
                        <div className="rm-editor gt-token-editor" role="dialog" aria-label={obj.label || 'Токен'}>
                            <div className="rm-editor-head">
                                <span className="rm-mini" style={{ width: 40, height: 40, borderColor: obj.borderColor || undefined, backgroundImage: obj.src ? `url(${resolveMediaSrc(obj.src)})` : undefined }} />
                                <div className="rm-actor-name"><span>{obj.label || 'Токен'}</span></div>
                                <button className="rm-x" onClick={() => setSelectedId(null)} aria-label="Закрити">×</button>
                            </div>
                            <div className="rm-editor-body">
                                <div className="rm-sec">
                                    <h5>Здоров'я</h5>
                                    <div className="rm-row" style={{ alignItems: 'center' }}>
                                        <input type="number" className="rm-input sm" value={obj.hp_current ?? ''} placeholder="–"
                                            onChange={e => handleTokenFieldChange(obj.id, 'hp_current', e.target.value)} />
                                        <span className="rm-muted">/</span>
                                        <input type="number" className="rm-input sm" value={obj.hp_max ?? ''} placeholder="–"
                                            onChange={e => handleTokenFieldChange(obj.id, 'hp_max', e.target.value)} />
                                    </div>
                                    {hpPct !== null && <div className="rm-hp-bar"><i style={{ width: `${hpPct * 100}%`, background: hpBarColor(hpPct) }} /></div>}
                                </div>

                                <div className="rm-sec">
                                    <div className="rm-row between" style={{ marginBottom: 0, cursor: 'pointer' }} onClick={() => setTokenStatsOpen(p => !p)}>
                                        <h5>Характеристики</h5>
                                        <span className="rm-muted">{tokenStatsOpen ? '▲' : '▼'}</span>
                                    </div>
                                    {tokenStatsOpen && (<>
                                        <div className="gt-stat-grid">
                                            {TOKEN_STAT_KEYS.map(([key, label]) => (
                                                <div key={key} className="gt-stat">
                                                    <span>{label}</span>
                                                    <input type="number" className="rm-input" value={obj[key] ?? ''} placeholder="10"
                                                        onChange={e => handleTokenFieldChange(obj.id, key, e.target.value)} />
                                                    <input type="number" className="rm-input save" value={obj[`${key}_save`] ?? ''} placeholder="0"
                                                        title="Бонус рятівного кидка"
                                                        onChange={e => handleTokenFieldChange(obj.id, `${key}_save`, e.target.value)} />
                                                </div>
                                            ))}
                                        </div>
                                        <div className="gt-stat-grid three">
                                            {[['ac', 'КБ'], ['speed', 'Швидкість'], ['prof', 'Майстерність']].map(([key, label]) => (
                                                <div key={key} className="gt-stat">
                                                    <span>{label}</span>
                                                    <input type="number" className="rm-input" value={obj[key] ?? ''} placeholder="–"
                                                        onChange={e => handleTokenFieldChange(obj.id, key, e.target.value)} />
                                                </div>
                                            ))}
                                        </div>
                                        <div className="rm-row between" style={{ margin: '4px 0 0' }}>
                                            <h5>Атаки</h5>
                                            <button className="rm-btn" onClick={() => addTokenAttack(obj.id)}>+ Додати</button>
                                        </div>
                                        {(obj.attacks || []).map(a => (
                                            <div key={a.id} className="gt-attack">
                                                <input className="rm-input" value={a.name} placeholder="Назва" onChange={e => updateTokenAttack(obj.id, a.id, 'name', e.target.value)} />
                                                <input className="rm-input" value={a.bonus} placeholder="+0" onChange={e => updateTokenAttack(obj.id, a.id, 'bonus', e.target.value)} />
                                                <input className="rm-input" value={a.damage} placeholder="1d6" onChange={e => updateTokenAttack(obj.id, a.id, 'damage', e.target.value)} />
                                                <button className="rm-icon-btn danger" onClick={() => removeTokenAttack(obj.id, a.id)} aria-label="Прибрати атаку">×</button>
                                            </div>
                                        ))}
                                    </>)}
                                </div>

                                <div className="rm-sec">
                                    <h5>Нотатки</h5>
                                    <textarea className="rm-input rm-textarea sm" value={obj.notes ?? ''} placeholder="Пасивне сприйняття, риси..."
                                        onChange={e => handleTokenFieldChange(obj.id, 'notes', e.target.value)} />
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* ── Ліва панель: гравці (Texture2) ── */}
                <aside className="rm-players" aria-label="Гравці">
                    <div className="rm-players-body">
                        <h2 className="rm-players-title">Гравці</h2>
                        <div className="rm-players-list">
                            {sessionPlayers.length === 0 && <p className="gt-pl-empty">Ще немає гравців</p>}
                            {sessionPlayers.map((p) => {
                                const hpPct = p.hp_max ? clamp(p.hp_current / p.hp_max, 0, 1) : null;
                                const name = `${p.character_name || p.username}${p.user_id === currentUserId ? ' ★' : ''}`;
                                return (
                                    <div key={p.user_id} className="rm-player">
                                        <button
                                            type="button"
                                            className={`rm-avatar ${playerPopId === p.user_id ? 'on' : ''}`}
                                            aria-label={name}
                                            onClick={() => setPlayerPopId(playerPopId === p.user_id ? null : p.user_id)}
                                        >
                                            {p.character_avatar ? <img src={p.character_avatar} alt="" /> : <span className="rm-avatar-icon">🧙</span>}
                                            <span className="rm-avatar-name">{name}</span>
                                        </button>
                                        {hpPct !== null && <div className="rm-pl-hp"><i style={{ width: `${hpPct * 100}%`, background: hpBarColor(hpPct) }} /></div>}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="rm-players-tabs">
                        <button type="button" className="rm-tab rm-tab-add" onClick={copyCode} title="Скопіювати код кімнати для запрошення" aria-label="Запросити гравця">
                            <AddUserIcon />
                            {codeCopied && <span className="rm-copied">Код скопійовано</span>}
                        </button>
                    </div>
                </aside>

                {/* ── Права панель: ініціатива / журнал кидків (Texture3) ── */}
                <aside className="rm-side-right">
                    <div className="rm-side-body">
                        <div className="rm-init">
                            {showInit && (
                                <div className="gt-side-tabs">
                                    <button className={`gt-side-tab ${sideTab === 'init' ? 'on' : ''}`} onClick={() => setRightPanelTab('init')}>Ініціатива</button>
                                    <button className={`gt-side-tab ${sideTab === 'log' ? 'on' : ''}`} onClick={() => setRightPanelTab('log')}>Кидки</button>
                                </div>
                            )}

                            {sideTab === 'init' && (<>
                                <div className="rm-init-top">
                                    <h3>Ініціатива</h3>
                                    {initiativeList.length > 0 && <span className="rm-round">Раунд {initiativeRound}</span>}
                                </div>
                                <div className="rm-init-list">
                                    {initiativeList.length === 0 && <div className="rm-empty">Список порожній</div>}
                                    {sortedInitiative.map((entry) => {
                                        const isActive = entry.id === initiativeTurnId;
                                        return (
                                            <div key={entry.id} className={`rm-init-row ${isActive ? 'turn' : ''}`}>
                                                {isMaster ? (
                                                    <input type="number" className="rm-init-val" value={entry.initiative}
                                                        onChange={e => handleInitiativeChange(entry.id, e.target.value)} />
                                                ) : (
                                                    <span className="rm-init-val" style={{ lineHeight: '26px' }}>{entry.initiative}</span>
                                                )}
                                                {isMaster && editingInitName?.id === entry.id ? (
                                                    <input
                                                        autoFocus
                                                        className="rm-input gt-init-name-input"
                                                        value={editingInitName.value}
                                                        onChange={e => setEditingInitName({ id: entry.id, value: e.target.value })}
                                                        onBlur={() => handleRenameInitEntry(entry.id, editingInitName.value)}
                                                        onKeyDown={e => {
                                                            if (e.key === 'Enter') handleRenameInitEntry(entry.id, editingInitName.value);
                                                            if (e.key === 'Escape') setEditingInitName(null);
                                                        }}
                                                    />
                                                ) : (
                                                    <span
                                                        className={`gt-init-name ${isMaster ? 'edit' : ''}`}
                                                        onClick={() => isMaster && setEditingInitName({ id: entry.id, value: entry.name })}
                                                        title={isMaster ? 'Клікни для редагування' : entry.name}
                                                    >{entry.name}</span>
                                                )}
                                                {isMaster && (
                                                    <button className="rm-icon-btn danger" onClick={() => handleDeleteInitEntry(entry.id)} aria-label="Прибрати">×</button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {isMaster && (<>
                                    {showInitForm && (
                                        <div className="gt-init-form">
                                            <input className="rm-input" placeholder="Ім'я" value={newEntryName}
                                                onChange={e => setNewEntryName(e.target.value)}
                                                onKeyDown={e => e.key === 'Enter' && handleAddInitEntry()} />
                                            <div className="rm-row">
                                                <input className="rm-input" placeholder="Init" type="number" value={newEntryInit}
                                                    onChange={e => setNewEntryInit(e.target.value)}
                                                    onKeyDown={e => e.key === 'Enter' && handleAddInitEntry()} />
                                                <button className="rm-btn sq" onClick={() => setNewEntryInit(String(rollDice(20)))} title="Кинути d20">🎲</button>
                                                <button className="rm-btn primary" onClick={handleAddInitEntry}>OK</button>
                                            </div>
                                        </div>
                                    )}
                                    <div className="rm-init-ctl">
                                        <button className="rm-btn" onClick={handleImportTokens} title="Додати всі токени з мапи">+ Токени</button>
                                        <button className={`rm-btn ${showInitForm ? 'on' : ''}`} onClick={() => setShowInitForm(p => !p)}>+ Вручну</button>
                                    </div>
                                    {initiativeList.length > 0 && (
                                        <div className="rm-init-ctl">
                                            <button className="rm-btn primary" onClick={handleNextTurn}>Наступний хід</button>
                                            <button className={`rm-btn sq ${initiativeVisible ? 'on' : ''}`} onClick={handleToggleInitVisible}
                                                title={initiativeVisible ? 'Гравці бачать ініціативу' : 'Показати ініціативу гравцям'}>
                                                {initiativeVisible ? UI_ICONS.eye : UI_ICONS.eyeOff}
                                            </button>
                                            <button className="rm-btn sq danger" onClick={handleClearInitiative} title="Очистити список">×</button>
                                        </div>
                                    )}
                                </>)}
                            </>)}

                            {sideTab === 'log' && (<>
                                <div className="rm-init-top"><h3>Кидки</h3></div>
                                <div className="rm-init-list">
                                    {diceLog.length === 0 && <div className="rm-empty">Ще не було кидків</div>}
                                    {diceLog.map((entry, i) => (
                                        <div key={i} className="gt-log-entry">
                                            <div className="gt-log-head"><span>{entry.user}</span><small>{entry.time}</small></div>
                                            <span className="gt-log-res">{entry.dice} → {entry.result}</span>
                                            {entry.rolls && entry.rolls.length > 1 && <span className="gt-log-rolls">[{entry.rolls.join(', ')}]</span>}
                                        </div>
                                    ))}
                                </div>
                            </>)}
                        </div>
                    </div>
                </aside>

                {/* ── Нижня панель (Texture1): вміст вибраної вкладки живе прямо в ній ── */}
                <div className="rm-dock">
                    <div className="rm-dock-body">
                        {!currentTool || (currentTool.dm && !isMaster) ? (
                            <div className="gt-dock-info">
                                <h3 className="rm-dock-title">
                                    {activeScene?.name || session.name}
                                    {isMaster && activeScene && <small>{isVisible ? 'видно гравцям' : 'приховано від гравців'}</small>}
                                </h3>
                                <span className="gt-dock-sub">
                                    📅 {String(calendar.day).padStart(2, '0')}.{String(calendar.month).padStart(2, '0')}.{calendar.year} · {String(calendar.hour).padStart(2, '0')}:00
                                </span>
                            </div>
                        ) : (
                            <div className="gt-dock-panel">

                                {drawer === 'scenes' && (<>
                                    <div className="gt-dock-head">
                                        <h3>Сцени</h3>
                                        <div className="gt-dock-actions">
                                            <button className="rm-btn" onClick={handleAddScene}>+ Нова сцена</button>
                                            {activeSceneId && (
                                                <button className={`rm-btn ${isVisible ? 'good' : 'primary'}`} onClick={handleRevealScene}>
                                                    {isVisible ? 'Гравці бачать сцену' : 'Показати гравцям'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <div className="gt-dock-strip">
                                        {scenes.length === 0 && <span className="rm-hint">Сцен ще немає</span>}
                                        {scenes.map((scene) => (
                                            <div key={scene.id} className={`gt-chip ${scene.id === activeSceneId ? 'on' : ''}`}>
                                                {renamingId === scene.id ? (
                                                    <input autoFocus className="rm-input gt-chip-input" value={renameValue}
                                                        onChange={(e) => setRenameValue(e.target.value)}
                                                        onBlur={() => handleRenameSubmit(scene.id)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') handleRenameSubmit(scene.id);
                                                            if (e.key === 'Escape') { setRenamingId(null); setRenameValue(''); }
                                                        }}
                                                    />
                                                ) : (
                                                    <span className="gt-chip-name"
                                                        onClick={() => handleSwitchScene(scene.id)}
                                                        onDoubleClick={() => { setRenamingId(scene.id); setRenameValue(scene.name); }}
                                                        title="Клік — перейти, подвійний клік — перейменувати"
                                                    >{scene.name}</span>
                                                )}
                                                <button className="gt-chip-x" onClick={() => handleDeleteScene(scene.id)} aria-label="Видалити сцену">×</button>
                                            </div>
                                        ))}
                                    </div>
                                </>)}

                                {drawer === 'map' && (<>
                                    <div className="gt-dock-head"><h3>Мапи і токени</h3></div>
                                    <div className="gt-dock-strip">
                                        <button className="rm-btn primary" onClick={() => uploadAtCenter(fileInputRef)} disabled={isUploading}>Завантажити мапу</button>
                                        <button className="rm-btn" onClick={() => uploadAtCenter(tokenFileInputRef)} disabled={isUploading}>Завантажити токен</button>                                    </div>
                                </>)}

                                {drawer === 'tokens' && (<>
                                    <div className="gt-dock-head">
                                        <h3>Мої токени <small>перетягни на мапу або клікни</small></h3>
                                        <div className="gt-dock-actions">
                                            <button className="rm-btn primary" onClick={() => { setEditingTemplate(null); setShowTemplateModal(true); }}>+ Створити токен</button>
                                        </div>
                                    </div>
                                    <div className="gt-dock-strip">
                                        {tokenTemplates.length === 0 && <span className="rm-hint">Ще немає шаблонів</span>}
                                        {tokenTemplates.map((t) => (
                                            <div key={t.id} className="gt-tpl" draggable
                                                onDragStart={(e) => e.dataTransfer.setData('application/x-token-template-id', String(t.id))}
                                                title={`${t.name} · HP ${t.hp_max} · КБ ${t.ac}`}>
                                                <button className="gt-tpl-avatar" onClick={() => spawnTokenFromTemplate(t)} aria-label={`Додати ${t.name} на карту`}
                                                    style={{ borderColor: t.border_color, backgroundImage: t.avatar ? `url(${t.avatar})` : undefined }}>
                                                    {!t.avatar && '🪪'}
                                                </button>
                                                <span className="gt-tpl-name">{t.name}</span>
                                                <div className="gt-tpl-tools">
                                                    <button onClick={() => { setEditingTemplate(t); setShowTemplateModal(true); }} title="Редагувати">✎</button>
                                                    <button className="danger" onClick={() => handleDeleteTemplate(t)} title="Видалити шаблон">×</button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </>)}

                                {drawer === 'grid' && (<>
                                    <div className="gt-dock-head">
                                        <h3>Сітка і фон</h3>
                                        <div className="gt-dock-actions">
                                            <span className="rm-muted">Фон сцени</span>
                                            {grid.background && (
                                                <span className="gt-bg-thumb" style={{ backgroundImage: `url(${resolveMediaSrc(grid.background)})` }} />
                                            )}
                                            <button className="rm-btn" onClick={() => bgFileInputRef.current?.click()} disabled={isUploading}>
                                                {grid.background ? 'Змінити фото' : 'Завантажити фото'}
                                            </button>
                                            {grid.background && (
                                                <button className="rm-btn danger" onClick={() => handleGridChange({ ...grid, background: '' })}>Прибрати</button>
                                            )}
                                        </div>
                                    </div>
                                    <GridSettings grid={grid} onChange={handleGridChange} />
                                </>)}

                                {drawer === 'calendar' && (<>
                                    <div className="gt-dock-head"><h3>Календар</h3></div>
                                    <CalendarStrip calendar={calendar} onChange={handleCalendarChange} />
                                </>)}

                                {drawer === 'dice' && (<>
                                    <div className="gt-dock-head">
                                        <h3>Кубики {isMaster && <small>твої кидки бачиш тільки ти</small>}</h3>
                                        <div className="gt-dock-actions">
                                            <button type="button" className={`rm-btn sq ${diceSound ? '' : 'on'}`} onClick={toggleDiceSound}
                                                aria-pressed={!diceSound} title={diceSound ? 'Вимкнути звук кубиків' : 'Увімкнути звук кубиків'}>
                                                {diceSound ? '🔊' : '🔇'}
                                            </button>
                                            <div className="gt-swatches" role="radiogroup" aria-label="Колір кубиків">
                                                {DICE_COLORS.map((c) => (
                                                    <button key={c} type="button" role="radio" aria-checked={diceColor === c}
                                                        className={`gt-swatch ${diceColor === c ? 'on' : ''}`} style={{ background: c }}
                                                        onClick={() => pickDiceColor(c)} title="Колір твоїх кубиків" />
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="gt-dice-room">
                                        <div className="gt-dice-pick">
                                            <div className="gt-dice-grid">
                                                {DICE_TYPES.map((sides) => (
                                                    <button key={sides} type="button" className={`rm-btn ${dicePool[sides] ? 'on' : ''}`}
                                                        onClick={() => addToPool(sides, 1)}
                                                        onContextMenu={(e) => { e.preventDefault(); addToPool(sides, -1); }}
                                                        title="Клік — додати, правий клік — прибрати">
                                                        d{sides}
                                                        {dicePool[sides] > 0 && <span className="gt-dice-count">{dicePool[sides]}</span>}
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="gt-dice-pool">
                                                {poolSize ? poolLabel(dicePool, diceModifier) : <span className="rm-muted">Обери кубики</span>}
                                            </div>
                                            <div className="gt-dice-controls">
                                                <label className="gt-inline-field">Мод.
                                                    <input type="number" className="rm-input sm" value={diceModifier}
                                                        onChange={(e) => setDiceModifier(parseInt(e.target.value) || 0)} />
                                                </label>
                                                <button type="button" className="rm-btn" onClick={() => setDicePool({})} disabled={!poolSize}>Очистити</button>
                                            </div>
                                            <button type="button" className="rm-btn primary gt-dice-throw" onClick={handleRoll}
                                                disabled={!poolSize || diceRolling}>
                                                {diceRolling ? 'Котяться…' : '🎲 Кинути'}
                                            </button>
                                        </div>
                                        <div className="gt-dice-tray-wrap">
                                            <DiceTray ref={diceTrayRef} color={diceColor} sound={diceSound} className="gt-dice-tray" />
                                            {lastRoll && (
                                                <div className="gt-dice-result">
                                                    <span>{lastRoll.dice}</span>
                                                    <span className="gt-dice-rolls">[{lastRoll.rolls.join(', ')}]{lastRoll.modifier ? ` ${lastRoll.modifier > 0 ? '+' : '−'} ${Math.abs(lastRoll.modifier)}` : ''}</span>
                                                    <b>= {lastRoll.result}</b>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </>)}

                                {drawer === 'music' && (<>
                                    <div className="gt-dock-head">
                                        <h3>Музика</h3>
                                        <div className="gt-dock-actions">
                                            {isMaster && music.tracks.length > 0 && (<>
                                                <button className="rm-btn sq primary" onClick={handleTogglePlay} title={music.is_playing ? 'Пауза' : 'Грати'}>{music.is_playing ? '⏸' : '▶'}</button>
                                                <button className="rm-btn sq" onClick={handleStopMusic} title="Зупинити">⏹</button>
                                            </>)}
                                            <span className="rm-muted">🔈 {volume}%</span>
                                            <input type="range" min="0" max="100" value={volume} style={{ width: 140 }}
                                                onChange={e => setVolume(Number(e.target.value))} />
                                        </div>
                                    </div>
                                    {isMaster ? (
                                        <div className="gt-dock-strip">
                                            <input className="rm-input gt-music-url" placeholder="Посилання на YouTube..." value={musicUrl}
                                                onChange={e => setMusicUrl(e.target.value)}
                                                onKeyDown={e => e.key === 'Enter' && handleAddTrack()} />
                                            <button className="rm-btn sq" onClick={handleAddTrack} title="Додати трек">+</button>
                                            {music.tracks.length === 0 && <span className="rm-hint">Додай перший трек</span>}
                                            {music.tracks.map(track => {
                                                const isActive = track.id === music.current_id;
                                                return (
                                                    <div key={track.id} className={`gt-chip ${isActive ? 'on' : ''}`}>
                                                        <span className="gt-chip-name" onClick={() => handlePlayTrack(track.id)} title={track.title}>
                                                            {isActive ? (music.is_playing ? '▶ ' : '⏸ ') : ''}{track.title}
                                                        </span>
                                                        <button className="gt-chip-x" onClick={() => handleDeleteTrack(track.id)} aria-label="Видалити трек">×</button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <p className="rm-hint">Музику вмикає майстер. Тут можна змінити гучність для себе.</p>
                                    )}
                                </>)}
                            </div>
                        )}
                    </div>
                    <div className="rm-toolbar" role="toolbar">
                        {dockTools.map((tool) => (
                            <button
                                key={tool.id}
                                type="button"
                                className={`rm-tool ${drawer === tool.id ? 'active' : ''}`}
                                aria-pressed={drawer === tool.id}
                                aria-label={tool.label}
                                onClick={() => toggleDrawer(tool.id)}
                            >
                                {DOCK_ICONS[tool.id]}
                                <span className="rm-tip">{tool.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Someone else's roll — a small tray in the corner, hidden after the dice settle */}
            {dicePopup && (
                <div className="gt-dice-popup" key={dicePopup.key} role="status" aria-live="polite">
                    <div className="gt-dice-popup-head">
                        <span className="gt-dice-popup-name">🎲 {dicePopup.user}</span>
                        <span className="rm-muted">{dicePopup.dice}</span>
                    </div>
                    <DiceTray autoRoll={dicePopup.pool} onSettled={() => setPopupSettled(true)} scale={60} sound={diceSound}
                        color={dicePopup.color || DICE_COLORS[0]} className="gt-dice-popup-tray" />
                    <div className={`gt-dice-popup-result ${popupSettled ? 'on' : ''}`}>= {dicePopup.result}</div>
                </div>
            )}

            {/* Hidden YouTube player — renders after session loads */}
            <div ref={ytDivRef} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none', overflow: 'hidden', bottom: 0, left: 0 }} />

            {/* Token template creation/edit modal */}
            {showTemplateModal && (
                <TokenTemplateModal
                    initialTemplate={editingTemplate}
                    onSave={handleSaveTemplate}
                    onClose={() => { setShowTemplateModal(false); setEditingTemplate(null); }}
                />
            )}

            {/* Context menu */}
            {contextMenu && isMaster && (
                <div
                    className="gt-ctx"
                    onMouseDown={e => e.stopPropagation()}
                    style={{
                        top: Math.max(8, Math.min(contextMenu.screenY, window.innerHeight - (contextMenu.type === 'canvas' ? 150 : 360))),
                        left: Math.min(contextMenu.screenX, window.innerWidth - 220),
                    }}
                >
                    {contextMenu.type === 'canvas' ? (
                        <>
                            <CtxItem icon="🖼️" label="Додати карту" onClick={handleCtxAddMap} disabled={isUploading} />
                            <CtxItem icon="👤" label="Додати токен" onClick={handleCtxAddToken} disabled={isUploading} />
                            <div className="gt-ctx-sep" />
                            <CtxItem icon="🌫" label={fogMode ? 'Вийти з туману' : 'Туман війни'} active={fogMode}
                                onClick={() => { toggleMode('fog'); closeContextMenu(); }} />
                            <CtxItem icon="🧱" label={wallMode ? 'Вийти зі стін' : 'Стіни'} active={wallMode}
                                onClick={() => { toggleMode('walls'); closeContextMenu(); }} />
                        </>
                    ) : (() => {
                        const obj = objects.find(o => o.id === contextMenu.objectId);
                        const objConds = obj?.conditions || [];
                        return (
                            <>
                                <CtxItem icon="🗑️" label="Видалити" onClick={handleCtxDelete} danger />
                                <div className="gt-ctx-sep" />
                                <CtxItem
                                    icon={obj?.locked ? '🔓' : '🔒'}
                                    label={obj?.locked ? 'Розблокувати' : 'Закріпити'}
                                    onClick={handleCtxToggleLock}
                                />
                                <CtxItem
                                    icon={obj?.hidden ? '👁️' : '🙈'}
                                    label={obj?.hidden ? 'Показати' : 'Сховати'}
                                    onClick={handleCtxToggleHide}
                                />
                                <div className="gt-ctx-sep" />
                                <CtxItem icon="📋" label="Копіювати" onClick={handleCtxCopy} />
                                {obj?.type === 'token' && (
                                    <>
                                        <div className="gt-ctx-sep" />
                                        <CtxItem
                                            icon="⚔"
                                            label={initiativeList.find(e => e.token_id === obj?.id) ? 'В ініціативі' : 'Додати до ініціативи'}
                                            onClick={handleCtxAddToInitiative}
                                            disabled={!!initiativeList.find(e => e.token_id === obj?.id)}
                                        />
                                        <div className="gt-ctx-sep" />
                                        <div className="gt-ctx-label">СТАНИ</div>
                                        <div className="gt-ctx-conds">
                                            {CONDITIONS.map(c => (
                                                <button key={c.id} className={`rm-chip ${objConds.includes(c.id) ? 'on' : ''}`}
                                                    onClick={() => handleCtxToggleCondition(c.id)}>
                                                    {c.icon} {c.label}
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </>
                        );
                    })()}
                </div>
            )}
        </div>
    );
};

export default GameTable;
