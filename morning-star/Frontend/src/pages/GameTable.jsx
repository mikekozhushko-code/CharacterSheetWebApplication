import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { authApi } from '../Api.jsx';
import { useGameWebSocket } from '../hooks/useGameWebSocket.js';
import { useCamera, ZOOM_MIN, ZOOM_MAX, clamp } from '../hooks/useCamera.js';
import TokenTemplateModal from '../components/TokenTemplateModal.jsx';

// ─── Constants ────────────────────────────────────────────────────────────────
const DICE_TYPES    = [4, 6, 8, 10, 12, 20, 100];
const rollDice      = (sides) => Math.floor(Math.random() * sides) + 1;
const rollMultiple  = (count, sides) => Array.from({ length: count }, () => rollDice(sides));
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
const GRID_DEFAULTS     = { enabled: true, snap: false, size: 60, color: 'rgba(255,255,255,0.08)', type: 'square' };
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
const MOON_MARKS  = { 0: '🌑', 2: '🌓', 4: '🌕', 6: '🌗' };
const MOON_CYCLE  = 29; // ~29.5 Earth days, fixed
const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES   = ['','Січень','Лютий','Березень','Квітень','Травень','Червень',
                          'Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
const WEEK_SHORT    = ['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];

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
        onMouseEnter={e => { if (!disabled) e.currentTarget.style.background = '#2a1f00'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
        style={{
            padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8,
            fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer',
            color: disabled ? '#555' : danger ? '#e57373' : active ? '#ffc400' : '#e0d6c8',
        }}
    >
        <span style={{ width: 16, textAlign: 'center' }}>{icon}</span>
        <span>{label}</span>
    </div>
);

// ─── SplashScreen ─────────────────────────────────────────────────────────────
const SplashScreen = () => (
    <div style={splashStyle}>
        <div style={splashInnerStyle}>
            <div style={splashOrbStyle} />
            <p style={splashTitleStyle}>⚔️</p>
            <p style={splashTextStyle}>Майстер готує наступну сцену...</p>
            <div style={splashDotsStyle}>
                <span style={dotStyle(0)} /><span style={dotStyle(1)} /><span style={dotStyle(2)} />
            </div>
        </div>
    </div>
);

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
const GridSettings = ({ grid, onChange, onClose }) => (
    <div style={gridPanelStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ color: '#ffc400', fontSize: 13, fontWeight: 'bold', letterSpacing: 1 }}>⊞ GRID</span>
            <button style={{ background: 'none', border: 'none', color: '#666', cursor: 'pointer', fontSize: 16 }} onClick={onClose}>✕</button>
        </div>
        <label style={gridRowStyle}>
            <span style={gridLabelStyle}>Показати</span>
            <input type="checkbox" checked={grid.enabled} onChange={e => onChange({ ...grid, enabled: e.target.checked })} />
        </label>
        <label style={gridRowStyle}>
            <span style={gridLabelStyle}>Прив'язка</span>
            <input type="checkbox" checked={grid.snap} onChange={e => onChange({ ...grid, snap: e.target.checked })} />
        </label>
        <div style={gridRowStyle}>
            <span style={gridLabelStyle}>Тип</span>
            <div style={{ display: 'flex', gap: 4 }}>
                {['square', 'hex'].map(t => (
                    <button key={t} onClick={() => onChange({ ...grid, type: t })} style={{
                        background: grid.type === t ? '#835F0A' : 'transparent',
                        border: '1px solid #5e3a03', borderRadius: 4,
                        color: '#e0d6c8', padding: '2px 8px', fontSize: 11, cursor: 'pointer',
                    }}>{t === 'square' ? '⊞' : '⬡'}</button>
                ))}
            </div>
        </div>
        <div style={gridRowStyle}>
            <span style={gridLabelStyle}>Розмір: {grid.size}px</span>
            <input type="range" min="20" max="120" value={grid.size}
                onChange={e => onChange({ ...grid, size: +e.target.value })}
                style={{ width: 80, accentColor: '#ffc400' }} />
        </div>
        <div style={gridRowStyle}>
            <span style={gridLabelStyle}>Колір</span>
            <div style={{ display: 'flex', gap: 4 }}>
                {['rgba(255,255,255,0.08)', 'rgba(255,196,0,0.15)', 'rgba(100,180,255,0.15)', 'rgba(255,255,255,0.75)', 'rgba(0,0,0,0.75)'].map(c => (
                    <div key={c} onClick={() => onChange({ ...grid, color: c })} style={{
                        width: 18, height: 18, borderRadius: 3, cursor: 'pointer', background: c,
                        border: grid.color === c ? '2px solid #ffc400' : '1px solid #555',
                    }} />
                ))}
            </div>
        </div>
        {(() => {
            const { hex, alpha } = parseGridColor(grid.color);
            return (
                <>
                    <div style={gridRowStyle}>
                        <span style={gridLabelStyle}>Свій колір</span>
                        <input
                            type="color" value={hex}
                            onChange={e => onChange({ ...grid, color: toRgba(e.target.value, alpha) })}
                            style={{ width: 28, height: 22, padding: 0, border: '1px solid #555', borderRadius: 4, background: 'none', cursor: 'pointer' }}
                        />
                    </div>
                    <div style={gridRowStyle}>
                        <span style={gridLabelStyle}>Непрозорість: {Math.round(alpha * 100)}%</span>
                        <input
                            type="range" min="0.05" max="1" step="0.05" value={alpha}
                            onChange={e => onChange({ ...grid, color: toRgba(hex, +e.target.value) })}
                            style={{ width: 80, accentColor: '#ffc400' }}
                        />
                    </div>
                </>
            );
        })()}
    </div>
);

const gridPanelStyle  = { position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, background: '#1a1510', border: '1px solid #5e3a03', borderRadius: 8, padding: '12px 14px', zIndex: 10, minWidth: 230, boxShadow: '0 4px 20px rgba(0,0,0,0.6)' };
const gridRowStyle    = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 };
const gridLabelStyle  = { fontSize: 12, color: '#aaa' };

// ─── Pencil settings panel ─────────────────────────────────────────────────
const PENCIL_COLORS = ['#ff6b35', '#ffc400', '#e74c3c', '#64b5f6', '#81c784', '#ffffff'];

const PencilSettings = ({ color, width, onColorChange, onWidthChange, onClose }) => (
    <div style={gridPanelStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ color: '#ffc400', fontSize: 13, fontWeight: 'bold', letterSpacing: 1 }}>✏️ PENCIL</span>
            <button style={{ background: 'none', border: 'none', color: '#666', cursor: 'pointer', fontSize: 16 }} onClick={onClose}>✕</button>
        </div>
        <div style={gridRowStyle}>
            <span style={gridLabelStyle}>Колір</span>
            <div style={{ display: 'flex', gap: 4 }}>
                {PENCIL_COLORS.map(c => (
                    <div key={c} onClick={() => onColorChange(c)} style={{
                        width: 18, height: 18, borderRadius: 3, cursor: 'pointer', background: c,
                        border: color === c ? '2px solid #ffc400' : '1px solid #555',
                    }} />
                ))}
            </div>
        </div>
        <div style={gridRowStyle}>
            <span style={gridLabelStyle}>Свій колір</span>
            <input
                type="color" value={color}
                onChange={e => onColorChange(e.target.value)}
                style={{ width: 28, height: 22, padding: 0, border: '1px solid #555', borderRadius: 4, background: 'none', cursor: 'pointer' }}
            />
        </div>
        <div style={gridRowStyle}>
            <span style={gridLabelStyle}>Товщина: {width}px</span>
            <input
                type="range" min="1" max="20" value={width}
                onChange={e => onWidthChange(+e.target.value)}
                style={{ width: 80, accentColor: '#ffc400' }}
            />
        </div>
    </div>
);

// Distance from point (px,py) to segment (ax,ay)-(bx,by) — used for eraser hit-testing
function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// ─── Calendar panel (popup, master-only) ─────────────────────────────────────
const calStepBtnStyle    = { background: 'transparent', border: '1px solid #3a2e1e', borderRadius: 3, color: '#aaa', cursor: 'pointer', fontSize: 10, padding: '2px 6px', lineHeight: 1.4, transition: 'all 0.1s' };
const calendarPopupStyle = { position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, background: '#110e09', border: '1px solid #5e3a03', borderRadius: 8, padding: '12px 14px', zIndex: 10, width: 272, boxShadow: '0 6px 28px rgba(0,0,0,0.75)' };

const CalendarPanel = ({ calendar, onChange, onClose }) => {
    const phase = getMoonPhase(calendar);
    const daysInMonth  = getDaysInMonth(calendar.month, calendar.year);
    const startWeekDay = totalDaysBefore(calendar.year, calendar.month) % 7; // 0=Пн … 6=Нд

    const [yearInput, setYearInput] = React.useState(String(calendar.year));
    React.useEffect(() => { setYearInput(String(calendar.year)); }, [calendar.year]);

    const spinMonth = (delta) => {
        const newMonth = ((calendar.month - 1 + delta) % 12 + 12) % 12 + 1;
        const maxDay   = getDaysInMonth(newMonth, calendar.year);
        onChange({ ...calendar, month: newMonth, day: Math.min(calendar.day, maxDay) });
    };
    const spinHour  = (d) => {
        const newVal = ((calendar.hour + d) % 24 + 24) % 24;
        onChange({ ...calendar, hour: newVal });
    };
    const stepYear  = (d) => onChange({ ...calendar, year: Math.max(1, calendar.year + d) });
    const commitYear = () => {
        const v = parseInt(yearInput, 10);
        if (!isNaN(v) && v >= 1) onChange({ ...calendar, year: v });
        else setYearInput(String(calendar.year));
    };

    const dayMark = (day) => {
        const base  = totalDaysBefore(calendar.year, calendar.month);
        const mDay  = ((base + day - 1) % MOON_CYCLE + MOON_CYCLE) % MOON_CYCLE;
        const prev  = ((mDay - 1) + MOON_CYCLE) % MOON_CYCLE;
        const phIdx = Math.floor(mDay  / MOON_CYCLE * 8);
        const prevP = Math.floor(prev  / MOON_CYCLE * 8);
        return phIdx !== prevP ? (MOON_MARKS[phIdx] || null) : null;
    };

    const Btn = ({ label, onClick }) => (
        <button style={calStepBtnStyle} onClick={onClick}>{label}</button>
    );

    return (
        <div style={calendarPopupStyle}>
            {/* ── Header ── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ color: '#ffc400', fontSize: 11, fontWeight: 'bold', letterSpacing: 1 }}>📅 КАЛЕНДАР</span>
                <button style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 14, lineHeight: 1 }} onClick={onClose}>✕</button>
            </div>

            {/* ── Month + Year nav ── */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 10 }}>
                <Btn label="◀" onClick={() => spinMonth(-1)} />
                <span style={{ color: '#e0d6c8', fontSize: 12, minWidth: 72, textAlign: 'center' }}>
                    {MONTH_NAMES[calendar.month]}
                </span>
                <Btn label="▶" onClick={() => spinMonth(+1)} />

                <span style={{ color: '#333', fontSize: 10, margin: '0 2px' }}>·</span>

                <Btn label="◀" onClick={() => stepYear(-1)} />
                <input
                    value={yearInput}
                    onChange={e => setYearInput(e.target.value)}
                    onBlur={commitYear}
                    onKeyDown={e => { if (e.key === 'Enter') { commitYear(); e.target.blur(); } }}
                    style={{ width: 50, background: '#0d0d0a', border: '1px solid #3a2e1e', borderRadius: 4, color: '#e0d6c8', fontSize: 12, padding: '2px 4px', textAlign: 'center', outline: 'none' }}
                />
                <span style={{ color: '#888', fontSize: 11 }}>р.</span>
                <Btn label="▶" onClick={() => stepYear(+1)} />
            </div>

            {/* ── Weekday headers ── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 3 }}>
                {WEEK_SHORT.map(d => (
                    <div key={d} style={{ textAlign: 'center', fontSize: 9, color: '#555', padding: '2px 0' }}>{d}</div>
                ))}
            </div>

            {/* ── Day grid (7 cols × 6 rows = 42 cells fixed, prevents resize) ── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 10 }}>
                {Array.from({ length: 42 }, (_, i) => {
                    const day    = i - startWeekDay + 1;
                    const valid  = day >= 1 && day <= daysInMonth;
                    if (!valid) return <div key={i} style={{ height: 30 }} />;
                    const active = day === calendar.day;
                    const mark   = dayMark(day);
                    return (
                        <div
                            key={i}
                            onClick={() => onChange({ ...calendar, day })}
                            style={{
                                position: 'relative',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                height: 30, borderRadius: 4, cursor: 'pointer',
                                fontSize: 11, fontWeight: active ? 700 : 400,
                                backgroundColor: active ? '#ffc400' : mark ? '#1e1608' : '#0d0d0a',
                                color: active ? '#000' : mark ? '#e0d6c8' : '#555',
                                border: `1px solid ${active ? '#ffc400' : mark ? '#5e3a0370' : '#1a1510'}`,
                                boxShadow: active ? '0 0 8px rgba(255,196,0,0.4)' : 'none',
                                transition: 'all 0.08s',
                            }}
                        >
                            {day}
                            {mark && (
                                <span style={{ position: 'absolute', top: 1, right: 1, fontSize: 6, lineHeight: 1, opacity: active ? 0.4 : 1 }}>
                                    {mark}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ── Moon phase ── */}
            <div style={{ textAlign: 'center', padding: '7px 0', borderTop: '1px solid #2a2015', borderBottom: '1px solid #2a2015', marginBottom: 10 }}>
                <div style={{ fontSize: 28 }}>{phase.icon}</div>
                <div style={{ fontSize: 11, color: '#c8a030', fontWeight: 600, marginTop: 2 }}>{phase.name}</div>
                <div style={{ fontSize: 9, color: '#444', marginTop: 2 }}>день {phase.moonDay} з {MOON_CYCLE}</div>
            </div>

            {/* ── Hour ── */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 10, color: '#666' }}>⏰ Година</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Btn label="◀" onClick={() => spinHour(-1)} />
                    <span style={{ fontSize: 15, color: '#e0d6c8', minWidth: 44, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                        {String(calendar.hour).padStart(2, '0')}:00
                    </span>
                    <Btn label="▶" onClick={() => spinHour(+1)} />
                </div>
            </div>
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
    const [diceCount,     setDiceCount]     = useState(1);
    const [diceModifier,  setDiceModifier]  = useState(0);
    const [grid,          setGrid]          = useState(GRID_DEFAULTS);
    const [showGridPanel, setShowGridPanel] = useState(false);
    const [isUploading,    setIsUploading]   = useState(false);
    const [sessionPlayers, setSessionPlayers] = useState([]); // { user_id, username, character_id, character_name, character_avatar, hp_current, hp_max }

    const [tokenTemplates,    setTokenTemplates]    = useState([]);
    const [templatesOpen,     setTemplatesOpen]     = useState(true);
    const [showTemplateModal, setShowTemplateModal] = useState(false);
    const [editingTemplate,   setEditingTemplate]   = useState(null);
    const [tokenStatsOpen,    setTokenStatsOpen]    = useState(false);
    const [rightPanelTab,     setRightPanelTab]     = useState('combat');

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
    const [showPencilPanel, setShowPencilPanel] = useState(false);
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

    const [showCalPanel,    setShowCalPanel]    = useState(false);
    const [showScenesPanel, setShowScenesPanel] = useState(false);
    const [showRightPanel,  setShowRightPanel]  = useState(true);
    const [diceOpen,        setDiceOpen]        = useState(true);
    const [musicOpen,       setMusicOpen]       = useState(false);
    const [playersOpen,     setPlayersOpen]     = useState(true);
    const [initiativeOpen,  setInitiativeOpen]  = useState(true);
    const [logOpen,         setLogOpen]         = useState(true);
    const pendingDropPosRef = useRef(null); // canvas coords where next upload should be placed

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
    }, [drawings, currentStroke, camera, showRightPanel, showScenesPanel]);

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
    }, [fogZones, fogDrawing, walls, wallPts, wallPreview, camera, objects, isMaster, showRightPanel, showScenesPanel]);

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

    const handleRoll = (sides) => {
        const count = Math.min(Math.max(diceCount, 1), 20);
        const rolls = rollMultiple(count, sides);
        const sum = rolls.reduce((a, b) => a + b, 0);
        const result = sum + diceModifier;
        const label = `${count > 1 ? count : ''}d${sides}${diceModifier ? (diceModifier > 0 ? `+${diceModifier}` : diceModifier) : ''}`;
        wsSend('roll_dice', {
            dice: label, rolls, result, time: new Date().toLocaleTimeString(),
        });
    };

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
    if (!session) return <p style={{ color: '#e0d6c8', padding: '40px', textAlign: 'center' }}>Loading...</p>;

    const transformStyle = { position: 'absolute', width: '100%', height: '100%', transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`, transformOrigin: '0 0', userSelect: 'none' };

    return (
        <>
        <div style={wrapperStyle}>
            {/* ── Top bar ── */}
            <div style={topBarStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <span style={{ color: '#ffc400', fontWeight: 'bold', fontSize: '15px', letterSpacing: '0.3px' }}>⚔️ {session.name}</span>
                    <span style={sessionCodeStyle}>{code}</span>
                    <span style={{ fontSize: '11px', color: isConnected ? '#6dbf6d' : '#e57373', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: isConnected ? '#6dbf6d' : '#e57373', display: 'inline-block', flexShrink: 0 }} />
                        {isConnected ? 'Connected' : 'Reconnecting...'}
                    </span>
                    {isMaster && <span style={dmBadgeStyle}>👑 DM</span>}
                    <span style={{ fontSize: '11px', color: '#666', fontFamily: 'monospace' }}>{Math.round(camera.zoom * 100)}%</span>
                    {activeSceneId && (
                        <span style={{ fontSize: '11px', color: '#888', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span style={{ color: '#555' }}>|</span>
                            📍 {scenes.find((s) => s.id === activeSceneId)?.name}
                        </span>
                    )}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {session.has_wiki && (
                        <button style={wikiBtn} onClick={() => window.open(`/wiki/${session.id}`, '_blank')}>📖 Wiki</button>
                    )}
                    <button onClick={() => navigate('/table')} style={btnDangerStyle}>✕ Leave</button>
                </div>
            </div>

            {/* ── Main area ── */}
            <div style={mainAreaStyle}>
                {/* Scenes panel toggle + panel */}
                {isMaster && (
                    <>
                        <button
                            className="gt-scenes-toggle"
                            onClick={() => setShowScenesPanel(p => !p)}
                            style={scenesToggleBtnStyle}
                            title={showScenesPanel ? 'Сховати сцени' : 'Показати сцени'}
                        >{showScenesPanel ? '◀' : '▶'}</button>
                        {showScenesPanel && (
                        <div style={scenesPanelStyle}>
                            <div style={panelLabelStyle}>🎬 Сцени</div>
                        {scenes.map((scene) => (
                            <div key={scene.id} className="gt-scene-item" style={{
                                ...sceneItemStyle,
                                borderColor:     scene.id === activeSceneId ? '#ffc400' : '#3a2e1e',
                                backgroundColor: scene.id === activeSceneId ? '#2a1700' : 'transparent',
                            }}>
                                {renamingId === scene.id ? (
                                    <input autoFocus value={renameValue}
                                        onChange={(e) => setRenameValue(e.target.value)}
                                        onBlur={() => handleRenameSubmit(scene.id)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleRenameSubmit(scene.id);
                                            if (e.key === 'Escape') { setRenamingId(null); setRenameValue(''); }
                                        }}
                                        style={renameInputStyle}
                                    />
                                ) : (
                                    <span
                                        style={{ flex: 1, fontSize: '12px', cursor: 'pointer', color: scene.id === activeSceneId ? '#ffc400' : '#ccc' }}
                                        onClick={() => handleSwitchScene(scene.id)}
                                        onDoubleClick={() => { setRenamingId(scene.id); setRenameValue(scene.name); }}
                                    >{scene.name}</span>
                                )}
                                <button className="gt-scene-del" style={sceneDeleteBtnStyle} onClick={() => handleDeleteScene(scene.id)}>×</button>
                            </div>
                        ))}
                        <button className="gt-add-scene" style={addSceneBtnStyle} onClick={handleAddScene}>+ Нова сцена</button>
                        {activeSceneId && (
                            <button style={{ ...addSceneBtnStyle, marginTop: '8px', color: isVisible ? '#81c784' : '#ffc400', borderColor: isVisible ? '#81c784' : '#ffc400' }}
                                onClick={handleRevealScene}>
                                {isVisible ? '👁️ Показано' : '👁️ Показати гравцям'}
                            </button>
                        )}
                    </div>
                        )}
                    </>
                )}

                {/* Canvas area */}
                <div style={canvasWrapperStyle}>
                    {showSplash ? <SplashScreen /> : (
                        <>
                            <div
                                ref={viewportRef}
                                style={viewportStyle}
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
                                            outline: selectedId === obj.id ? '2px solid #ffc400' : 'none',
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
                                        const hpColor = hpPct === null ? null
                                            : hpPct > 0.5 ? '#4caf50'
                                            : hpPct > 0.25 ? '#ff9800' : '#f44336';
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
                                                    border: selectedId === obj.id ? '2px solid #ffc400' : isActiveTurn ? '2px solid #00e5ff' : obj.borderColor ? `2px solid ${obj.borderColor}` : '2px solid transparent',
                                                    borderRadius: obj.type === 'token' ? '50%' : '4px',
                                                    overflow: 'hidden',
                                                    backgroundColor: obj.type === 'token' ? '#2a1f00' : 'transparent',
                                                    boxShadow: isActiveTurn ? '0 0 10px 3px rgba(0,229,255,0.55)' : undefined,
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
                                            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="#64b5f6" strokeWidth={2} strokeDasharray="8 4" />
                                            <circle cx={sx} cy={sy} r={5} fill="#64b5f6" />
                                            <circle cx={ex} cy={ey} r={5} fill="#64b5f6" />
                                            <text x={mx} y={my - 10} textAnchor="middle" fontSize={13} fontWeight="bold"
                                                stroke="#000" strokeWidth={3} paintOrder="stroke" fill="#e3f2fd">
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

                            {/* Toolbar */}
                            {isMaster && (
                                <div style={toolbarStyle}>
                                    {/* Hidden file inputs — triggered from context menu */}
                                    <input type="file" accept="image/*" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImageUpload} />
                                    <input type="file" accept="image/*" ref={tokenFileInputRef} style={{ display: 'none' }} onChange={handleTokenImageSelect} />

                                    {isUploading && (
                                        <span style={{ fontSize: 12, color: '#aaa', padding: '0 8px' }}>⏳ Uploading...</span>
                                    )}

                                    <div style={{ position: 'relative' }}>
                                        <button
                                            style={{ ...toolBtnStyle, color: grid.enabled ? '#ffc400' : '#888', borderColor: grid.enabled ? '#ffc400' : '#3a2e1e', backgroundColor: showGridPanel ? '#2a1700' : 'transparent' }}
                                            onClick={() => setShowGridPanel(p => !p)}
                                        >⊞ Grid {grid.snap ? '📌' : ''}</button>
                                        {showGridPanel && (
                                            <GridSettings grid={grid} onChange={handleGridChange} onClose={() => setShowGridPanel(false)} />
                                        )}
                                    </div>

                                    <button
                                        style={{ ...toolBtnStyle, color: fogMode ? '#ffc400' : '#ccc', borderColor: fogMode ? '#ffc400' : '#3a2e1e', backgroundColor: fogMode ? '#2a1700' : 'transparent', fontWeight: fogMode ? '600' : 'normal' }}
                                        onClick={() => { setFogMode(p => !p); setWallMode(false); setPencilMode(false); }}
                                        title="Намалювати туман (клік+тягни)"
                                    >🌫 Fog</button>
                                    {fogMode && fogZones.length > 0 && (
                                        <button
                                            style={{ ...toolBtnStyle, color: '#e57373', borderColor: '#c0392b', fontSize: '11px' }}
                                            onClick={handleClearFog}
                                            title="Очистити весь туман"
                                        >✕ Fog</button>
                                    )}

                                    <button
                                        style={{ ...toolBtnStyle, color: wallMode ? '#ff6b35' : '#ccc', borderColor: wallMode ? '#ff6b35' : '#3a2e1e', backgroundColor: wallMode ? '#1a0a00' : 'transparent', fontWeight: wallMode ? '600' : 'normal' }}
                                        onClick={() => { setWallMode(p => !p); setFogMode(false); setPencilMode(false); }}
                                        title="ЛКМ — точка · ПКМ — завершити · Esc — скасувати · Backspace — відмінити"
                                    >🧱 Walls</button>
                                    {wallMode && wallPts.length > 0 && (
                                        <span style={{ fontSize: '11px', color: '#ff6b35', whiteSpace: 'nowrap', opacity: 0.8 }}>
                                            {wallPts.length} pts
                                        </span>
                                    )}
                                    {wallMode && walls.length > 0 && (
                                        <button
                                            style={{ ...toolBtnStyle, color: '#e57373', borderColor: '#c0392b', fontSize: '11px' }}
                                            onClick={handleClearWalls}
                                            title="Очистити всі стіни"
                                        >✕ Walls</button>
                                    )}

                                    <div style={{ position: 'relative' }}>
                                        <button
                                            style={{ ...toolBtnStyle, color: pencilMode ? '#ffc400' : '#ccc', borderColor: pencilMode ? '#ffc400' : '#3a2e1e', backgroundColor: pencilMode ? '#2a1700' : 'transparent', fontWeight: pencilMode ? '600' : 'normal' }}
                                            onClick={() => { setPencilMode(p => !p); setFogMode(false); setWallMode(false); setShowPencilPanel(false); }}
                                            title="Малювати на карті (клік і тягни)"
                                        >✏️ Pencil</button>
                                        {showPencilPanel && (
                                            <PencilSettings
                                                color={pencilColor} width={pencilWidth}
                                                onColorChange={setPencilColor} onWidthChange={setPencilWidth}
                                                onClose={() => setShowPencilPanel(false)}
                                            />
                                        )}
                                    </div>
                                    {pencilMode && !eraserMode && (
                                        <button
                                            style={{ ...toolBtnStyle }}
                                            onClick={() => setShowPencilPanel(p => !p)}
                                            title="Колір і товщина"
                                        >🎨</button>
                                    )}
                                    {pencilMode && (
                                        <button
                                            style={{ ...toolBtnStyle, color: eraserMode ? '#ff6b35' : '#ccc', borderColor: eraserMode ? '#ff6b35' : '#3a2e1e', backgroundColor: eraserMode ? '#1a0a00' : 'transparent' }}
                                            onClick={() => setEraserMode(p => !p)}
                                            title="Ластик — клік по мазку видаляє його"
                                        >🧽 Erase</button>
                                    )}
                                    {pencilMode && drawings.length > 0 && (
                                        <button
                                            style={{ ...toolBtnStyle, color: '#e57373', borderColor: '#c0392b', fontSize: '11px' }}
                                            onClick={handleClearDrawings}
                                            title="Очистити всі малюнки"
                                        >✕ Pencil</button>
                                    )}

                                    {/* Calendar button */}
                                    <div style={{ position: 'relative' }}>
                                        <button
                                            style={{ ...toolBtnStyle, color: showCalPanel ? '#ffc400' : '#ccc', borderColor: showCalPanel ? '#ffc400' : '#3a2e1e', backgroundColor: showCalPanel ? '#2a1700' : 'transparent' }}
                                            onClick={() => setShowCalPanel(p => !p)}
                                            title="Ігровий календар"
                                        >
                                            📅 {String(calendar.day).padStart(2,'0')}.{String(calendar.month).padStart(2,'0')}.{String(calendar.year).padStart(4,'0')}
                                        </button>
                                        {showCalPanel && (
                                            <CalendarPanel
                                                calendar={calendar}
                                                onChange={handleCalendarChange}
                                                onClose={() => setShowCalPanel(false)}
                                            />
                                        )}
                                    </div>

                                    <div style={{ marginLeft: 'auto', display: 'flex', gap: '4px', alignItems: 'center' }}>
                                        <button style={{ ...toolBtnStyle, padding: '7px 11px', fontSize: '14px', lineHeight: 1 }} onClick={() => setCamera((c) => ({ ...c, zoom: clamp(c.zoom * 1.2, ZOOM_MIN, ZOOM_MAX) }))}>+</button>
                                        <button style={{ ...toolBtnStyle, fontSize: '11px', color: '#888' }} onClick={resetCamera}>Reset</button>
                                        <button style={{ ...toolBtnStyle, padding: '7px 11px', fontSize: '14px', lineHeight: 1 }} onClick={() => setCamera((c) => ({ ...c, zoom: clamp(c.zoom * 0.8, ZOOM_MIN, ZOOM_MAX) }))}>-</button>
                                    </div>
                                </div>
                            )}


                        </>
                    )}
                </div>

                {/* Right panel */}
                {showRightPanel && <div style={rightPanelStyle} className="gt-right-panel">

                    {/* Token Stats — master only, shown when a token is selected */}
                    {isMaster && selectedId && (() => {
                        const obj = objects.find(o => o.id === selectedId && o.type === 'token');
                        if (!obj || obj.character_id) return null; // skip player-linked tokens
                        const hpPct = obj.hp_max ? Math.max(0, obj.hp_current / obj.hp_max) : null;
                        const hpColor = hpPct === null ? null : hpPct > 0.5 ? '#4caf50' : hpPct > 0.25 ? '#ff9800' : '#f44336';
                        return (
                            <div style={{ padding: '12px', borderBottom: '1px solid #2a2015' }}>
                                <div style={{ ...panelLabelStyle, marginBottom: 8 }}>🪙 {obj.label || 'Токен'}</div>
                                <div style={{ color: '#888', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>HP</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                    <input type="number" value={obj.hp_current ?? ''} placeholder="–"
                                        onChange={e => handleTokenFieldChange(obj.id, 'hp_current', e.target.value)}
                                        style={tokenInfoInputStyle} />
                                    <span style={{ color: '#555' }}>/</span>
                                    <input type="number" value={obj.hp_max ?? ''} placeholder="–"
                                        onChange={e => handleTokenFieldChange(obj.id, 'hp_max', e.target.value)}
                                        style={tokenInfoInputStyle} />
                                </div>
                                {hpPct !== null && (
                                    <div style={{ height: 4, backgroundColor: '#222', borderRadius: 2, overflow: 'hidden', marginBottom: 8 }}>
                                        <div style={{ width: `${hpPct * 100}%`, height: '100%', backgroundColor: hpColor, transition: 'width 0.3s' }} />
                                    </div>
                                )}

                                <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 4px' }} onClick={() => setTokenStatsOpen(p => !p)}>
                                    <span>📜 Характеристики</span>
                                    <span style={{ fontSize: 9, opacity: 0.5 }}>{tokenStatsOpen ? '▲' : '▼'}</span>
                                </div>
                                {tokenStatsOpen && (<>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4, marginBottom: 8 }}>
                                        {TOKEN_STAT_KEYS.map(([key, label]) => (
                                            <div key={key} style={{ textAlign: 'center' }}>
                                                <div style={{ fontSize: 9, color: '#888', marginBottom: 2 }}>{label}</div>
                                                <input type="number" value={obj[key] ?? ''} placeholder="10"
                                                    onChange={e => handleTokenFieldChange(obj.id, key, e.target.value)}
                                                    style={{ ...tokenInfoInputStyle, textAlign: 'center', padding: '3px 2px' }} />
                                                <input type="number" value={obj[`${key}_save`] ?? ''} placeholder="0"
                                                    onChange={e => handleTokenFieldChange(obj.id, `${key}_save`, e.target.value)}
                                                    title="Бонус рятівного кидка"
                                                    style={{ ...tokenInfoInputStyle, textAlign: 'center', padding: '2px 2px', marginTop: 3, fontSize: 10, color: '#999' }} />
                                            </div>
                                        ))}
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4, marginBottom: 8 }}>
                                        {[['ac', 'КБ'], ['speed', 'Швидкість'], ['prof', 'Майстерність']].map(([key, label]) => (
                                            <div key={key} style={{ textAlign: 'center' }}>
                                                <div style={{ fontSize: 9, color: '#888', marginBottom: 2 }}>{label}</div>
                                                <input type="number" value={obj[key] ?? ''} placeholder="–"
                                                    onChange={e => handleTokenFieldChange(obj.id, key, e.target.value)}
                                                    style={{ ...tokenInfoInputStyle, textAlign: 'center' }} />
                                            </div>
                                        ))}
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                        <span style={{ color: '#888', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Атаки</span>
                                        <button style={{ background: 'transparent', border: '1px solid #3a2e1e', borderRadius: 4, color: '#ccc', fontSize: 10, padding: '2px 7px', cursor: 'pointer' }} onClick={() => addTokenAttack(obj.id)}>+ Додати</button>
                                    </div>
                                    {(obj.attacks || []).map(a => (
                                        <div key={a.id} style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                                            <input value={a.name} onChange={e => updateTokenAttack(obj.id, a.id, 'name', e.target.value)} placeholder="Назва" style={{ ...tokenInfoInputStyle, flex: 2 }} />
                                            <input value={a.bonus} onChange={e => updateTokenAttack(obj.id, a.id, 'bonus', e.target.value)} placeholder="+0" style={{ ...tokenInfoInputStyle, flex: 1 }} />
                                            <input value={a.damage} onChange={e => updateTokenAttack(obj.id, a.id, 'damage', e.target.value)} placeholder="1d6" style={{ ...tokenInfoInputStyle, flex: 1 }} />
                                            <button style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: 13 }} onClick={() => removeTokenAttack(obj.id, a.id)}>✕</button>
                                        </div>
                                    ))}
                                </>)}

                                <div style={{ color: '#888', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', margin: '8px 0 4px' }}>Нотатки</div>
                                <textarea
                                    value={obj.notes ?? ''}
                                    onChange={e => handleTokenFieldChange(obj.id, 'notes', e.target.value)}
                                    placeholder="Пасивне сприйняття, риси..."
                                    style={{ width: '100%', height: 68, resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit', background: '#0d0d0d', border: '1px solid #3a2e1e', borderRadius: 4, color: '#e0d6c8', fontSize: 11, padding: '5px 7px', outline: 'none' }}
                                />
                            </div>
                        );
                    })()}

                    <div style={tabBarStyle}>
                        {[['combat', '⚔ Бій'], ['table', '🪑 Стіл'], ['media', '🎵 Медіа']].map(([key, label]) => (
                            <button
                                key={key}
                                onClick={() => setRightPanelTab(key)}
                                style={rightPanelTab === key ? tabBtnActiveStyle : tabBtnStyle}
                            >{label}</button>
                        ))}
                    </div>

                    {rightPanelTab === 'combat' && (<>
                    <div style={diceSectionStyle}>
                        <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: diceOpen ? '10px' : 0 }} onClick={() => setDiceOpen(p => !p)}>
                            <span>🎲 Dice Roller</span>
                            <span style={{ fontSize: 9, opacity: 0.5 }}>{diceOpen ? '▲' : '▼'}</span>
                        </div>
                        {diceOpen && (<>
                        <div style={{ display: 'flex', gap: '5px', marginBottom: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}>
                                <span style={{ color: '#888', fontSize: '11px' }}>к-сть</span>
                                <input
                                    type="number" min="1" max="20" value={diceCount}
                                    onChange={(e) => setDiceCount(Math.min(Math.max(parseInt(e.target.value) || 1, 1), 20))}
                                    style={diceNumInputStyle}
                                />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}>
                                <span style={{ color: '#888', fontSize: '11px' }}>мод.</span>
                                <input
                                    type="number" value={diceModifier}
                                    onChange={(e) => setDiceModifier(parseInt(e.target.value) || 0)}
                                    style={diceNumInputStyle}
                                />
                            </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '5px' }}>
                            {DICE_TYPES.map((sides) => (
                                <button key={sides} className="gt-dice-btn" style={sides === 100 ? { ...diceBtnStyle, gridColumn: '1 / -1' } : diceBtnStyle} onClick={() => handleRoll(sides)}>d{sides}</button>
                            ))}
                        </div>
                        </>)}
                    </div>

                    </>)}

                    {/* Music Player */}
                    {rightPanelTab === 'media' && (
                    <div style={musicSectionStyle}>
                        <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: musicOpen ? '10px' : 0 }} onClick={() => setMusicOpen(p => !p)}>
                            <span>🎵 Музика</span>
                            <span style={{ fontSize: 9, opacity: 0.5 }}>{musicOpen ? '▲' : '▼'}</span>
                        </div>
                        {musicOpen && (<>
                        {/* Track list + controls — master only */}
                        {isMaster && (<>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 }}>
                                {music.tracks.length === 0 && (
                                    <p style={{ color: '#555', fontSize: 11, textAlign: 'center', margin: '4px 0' }}>Додай треки нижче</p>
                                )}
                                {music.tracks.map(track => {
                                    const isActive = track.id === music.current_id;
                                    return (
                                        <div key={track.id} style={{
                                            display: 'flex', alignItems: 'center', gap: 6,
                                            padding: '5px 8px', borderRadius: 5,
                                            backgroundColor: isActive ? '#2a1700' : '#0d0d0d',
                                            border: `1px solid ${isActive ? '#ffc400' : '#1e1a12'}`,
                                            cursor: 'pointer',
                                        }} onClick={() => handlePlayTrack(track.id)}>
                                            <span style={{ fontSize: 11, color: isActive ? '#ffc400' : '#555', flexShrink: 0, width: 12, textAlign: 'center' }}>
                                                {isActive ? (music.is_playing ? '▶' : '⏸') : '○'}
                                            </span>
                                            <span style={{ flex: 1, fontSize: 11, color: isActive ? '#ffc400' : '#aaa', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={track.title}>
                                                {track.title}
                                            </span>
                                            <button onClick={(e) => { e.stopPropagation(); handleDeleteTrack(track.id); }} style={{ background: 'none', border: 'none', color: '#444', cursor: 'pointer', fontSize: 14, padding: 0, lineHeight: 1, flexShrink: 0 }}>×</button>
                                        </div>
                                    );
                                })}
                            </div>
                            <div style={{ display: 'flex', gap: 3, marginBottom: 4 }}>
                                <input
                                    placeholder="YouTube посилання..."
                                    value={musicUrl}
                                    onChange={e => setMusicUrl(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleAddTrack()}
                                    style={{ ...initInputStyle, flex: 1, fontSize: 9 }}
                                />
                                <button style={initSmallBtn} onClick={handleAddTrack} title="Додати трек">+</button>
                            </div>
                            {music.tracks.length > 0 && (
                                <div style={{ display: 'flex', gap: 3, marginBottom: 4 }}>
                                    <button style={{ ...initSmallBtn, flex: 1 }} onClick={handleTogglePlay}>
                                        {music.is_playing ? '⏸ Пауза' : '▶ Грати'}
                                    </button>
                                    <button style={initSmallBtn} onClick={handleStopMusic}>⏹</button>
                                </div>
                            )}
                        </>)}
                        {/* Volume — for everyone */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span style={{ fontSize: 10, color: '#555', flexShrink: 0 }}>🔈</span>
                            <input
                                type="range" min="0" max="100" value={volume}
                                onChange={e => setVolume(Number(e.target.value))}
                                style={{ flex: 1, accentColor: '#ffc400', cursor: 'pointer' }}
                            />
                            <span style={{ fontSize: 9, color: '#555', width: 24, textAlign: 'right', flexShrink: 0 }}>{volume}%</span>
                        </div>
                        </>)}
                    </div>
                    )}

                    {/* Players section */}
                    {rightPanelTab === 'table' && (
                    <div style={playersSectionStyle}>
                        <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: playersOpen ? '10px' : 0 }} onClick={() => setPlayersOpen(p => !p)}>
                            <span>👥 Гравці</span>
                            <span style={{ fontSize: 9, opacity: 0.5 }}>{playersOpen ? '▲' : '▼'}</span>
                        </div>
                        {playersOpen && (<>
                        {sessionPlayers.length === 0 && (
                            <p style={{ color: '#555', fontSize: '11px', textAlign: 'center' }}>Ще немає гравців</p>
                        )}
                        {sessionPlayers.map((p) => {
                            const isMe   = p.user_id === currentUserId;
                            const hpPct  = p.hp_max ? Math.max(0, p.hp_current / p.hp_max) : null;
                            const hpColor = hpPct === null ? null : hpPct > 0.5 ? '#4caf50' : hpPct > 0.25 ? '#ff9800' : '#f44336';
                            const linkedToken = isMaster && p.character_id
                                ? objects.find((o) => o.character_id === p.character_id)
                                : null;
                            return (
                                <div key={p.user_id} style={{ ...playerCardStyle, flexDirection: 'column', gap: '3px' }}>
                                    {/* Main row: avatar + info + buttons */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <div style={playerAvatarStyle}>
                                            {p.character_avatar
                                                ? <img src={p.character_avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                : <span style={{ fontSize: '14px' }}>🧙</span>}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '11px', color: p.character_name ? '#ffc400' : '#888', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {p.character_name || p.username}{isMe ? ' ★' : ''}
                                            </div>
                                            {!p.character_name && <div style={{ fontSize: '10px', color: '#555' }}>{p.username}</div>}
                                            {hpPct !== null && (
                                                <div style={{ marginTop: '3px' }}>
                                                    <div style={{ height: 3, backgroundColor: '#222', borderRadius: 2, overflow: 'hidden' }}>
                                                        <div style={{ width: `${hpPct * 100}%`, height: '100%', backgroundColor: hpColor, transition: 'width 0.3s' }} />
                                                    </div>
                                                    <div style={{ fontSize: '9px', color: '#666', marginTop: '1px' }}>HP {p.hp_current}/{p.hp_max}</div>
                                                </div>
                                            )}
                                        </div>
                                        {isMaster && (
                                            <div style={{ display: 'flex', gap: '3px' }}>
                                                {p.character_id && (<>
                                                    <button onClick={() => window.open(`/table/${code}/character/${p.character_id}`, '_blank')} title="Переглянути лист персонажа" style={genTokenBtnStyle}>👁</button>
                                                    <button onClick={() => handleGenerateToken(p)} title="Згенерувати токен" style={genTokenBtnStyle}>⬡</button>
                                                </>)}
                                                {!isMe && (
                                                    <button onClick={() => handleKickPlayer(p)} title="Видалити гравця з сесії" style={{ ...genTokenBtnStyle, color: '#f44336', borderColor: '#7a2020' }}>✕</button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    {/* Vision radius row (only if token exists on map) */}
                                    {linkedToken && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, paddingLeft: 34 }}>
                                            <span style={{ fontSize: 9, color: '#666' }}>👁 Vision:</span>
                                            <input
                                                type="number" min="0" max="600" step="5"
                                                value={Math.round((linkedToken.vision || 0) / (grid.size || 60) * 5)}
                                                onChange={(e) => handleUpdateTokenVision(linkedToken.id, Math.round(Number(e.target.value) / 5 * (grid.size || 60)))}
                                                style={{ width: 44, background: '#0d0d0d', border: '1px solid #3a2e1e', color: '#ffc400', borderRadius: 3, fontSize: 10, padding: '1px 4px', textAlign: 'center' }}
                                            />
                                            <span style={{ fontSize: 9, color: '#555' }}>ft</span>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        </>)}
                    </div>
                    )}

                    {/* Token templates — DM only */}
                    {isMaster && rightPanelTab === 'table' && (
                        <div style={playersSectionStyle}>
                            <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: templatesOpen ? '10px' : 0 }} onClick={() => setTemplatesOpen(p => !p)}>
                                <span>🪪 Мої токени</span>
                                <span style={{ fontSize: 9, opacity: 0.5 }}>{templatesOpen ? '▲' : '▼'}</span>
                            </div>
                            {templatesOpen && (<>
                            <button style={{ ...addSceneBtnStyle, marginBottom: 8 }} onClick={() => { setEditingTemplate(null); setShowTemplateModal(true); }}>
                                + Створити токен
                            </button>
                            {tokenTemplates.length === 0 && (
                                <p style={{ color: '#555', fontSize: '11px', textAlign: 'center' }}>Ще немає шаблонів</p>
                            )}
                            {tokenTemplates.map((t) => (
                                <div
                                    key={t.id} draggable
                                    onDragStart={(e) => e.dataTransfer.setData('application/x-token-template-id', String(t.id))}
                                    style={{ ...playerCardStyle, cursor: 'grab' }}
                                    title="Перетягни на карту"
                                >
                                    <div style={{ ...playerAvatarStyle, border: `2px solid ${t.border_color}` }}>
                                        {t.avatar
                                            ? <img src={t.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            : <span style={{ fontSize: '14px' }}>🪪</span>}
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '11px', color: '#ffc400', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
                                        <div style={{ fontSize: '9px', color: '#666' }}>HP {t.hp_max} · КБ {t.ac}</div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '3px' }}>
                                        <button onClick={() => spawnTokenFromTemplate(t)} title="Додати на карту" style={genTokenBtnStyle}>⬡</button>
                                        <button onClick={() => { setEditingTemplate(t); setShowTemplateModal(true); }} title="Редагувати" style={genTokenBtnStyle}>✎</button>
                                        <button onClick={() => handleDeleteTemplate(t)} title="Видалити шаблон" style={{ ...genTokenBtnStyle, color: '#f44336', borderColor: '#7a2020' }}>✕</button>
                                    </div>
                                </div>
                            ))}
                            </>)}
                        </div>
                    )}

                    {/* Initiative tracker — DM only */}
                    {isMaster && rightPanelTab === 'combat' && (
                        <div style={initiativeSectionStyle}>
                            <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: initiativeOpen ? 8 : 0 }} onClick={() => setInitiativeOpen(p => !p)}>
                                <span>⚔ Ініціатива{initiativeList.length > 0 ? ` · R${initiativeRound}` : ''}</span>
                                <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                                    {initiativeList.length > 0 && initiativeOpen && (
                                        <button style={initSmallBtn} onClick={e => { e.stopPropagation(); handleClearInitiative(); }} title="Очистити список">✕</button>
                                    )}
                                    <span style={{ fontSize: 9, opacity: 0.5 }}>{initiativeOpen ? '▲' : '▼'}</span>
                                </div>
                            </div>
                            {initiativeOpen && (<>

                            {initiativeList.length === 0 && (
                                <p style={{ color: '#555', fontSize: '10px', textAlign: 'center', margin: '4px 0 6px' }}>Список порожній</p>
                            )}

                            {sortedInitiative.map((entry) => {
                                const isActive = entry.id === initiativeTurnId;
                                return (
                                    <div key={entry.id} style={{
                                        display: 'flex', alignItems: 'center', gap: 4,
                                        padding: '3px 5px', borderRadius: 5, marginBottom: 3,
                                        backgroundColor: isActive ? '#2a1f00' : '#0d0d0d',
                                        border: `1px solid ${isActive ? '#ffc400' : '#1e1a12'}`,
                                    }}>
                                        {isMaster ? (
                                            <input
                                                type="number"
                                                value={entry.initiative}
                                                onChange={e => handleInitiativeChange(entry.id, e.target.value)}
                                                style={{ width: 30, background: 'transparent', border: 'none', color: '#ffc400', fontSize: 11, fontWeight: 'bold', textAlign: 'center', padding: 0, outline: 'none' }}
                                            />
                                        ) : (
                                            <span style={{ width: 30, fontSize: 11, fontWeight: 'bold', color: '#ffc400', textAlign: 'center', flexShrink: 0 }}>{entry.initiative}</span>
                                        )}
                                        {isMaster && editingInitName?.id === entry.id ? (
                                            <input
                                                autoFocus
                                                value={editingInitName.value}
                                                onChange={e => setEditingInitName({ id: entry.id, value: e.target.value })}
                                                onBlur={() => handleRenameInitEntry(entry.id, editingInitName.value)}
                                                onKeyDown={e => {
                                                    if (e.key === 'Enter') handleRenameInitEntry(entry.id, editingInitName.value);
                                                    if (e.key === 'Escape') setEditingInitName(null);
                                                }}
                                                style={{ flex: 1, background: 'transparent', border: 'none', borderBottom: '1px solid #ffc400', color: isActive ? '#ffc400' : '#e0d6c8', fontSize: 11, padding: 0, outline: 'none', minWidth: 0 }}
                                            />
                                        ) : (
                                            <span
                                                style={{ flex: 1, fontSize: 11, color: isActive ? '#ffc400' : '#e0d6c8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: isMaster ? 'text' : 'default' }}
                                                onClick={() => isMaster && setEditingInitName({ id: entry.id, value: entry.name })}
                                                title={isMaster ? 'Клікни для редагування' : undefined}
                                            >
                                                {isActive ? '▶ ' : ''}{entry.name}
                                            </span>
                                        )}
                                        {isMaster && (
                                            <button onClick={() => handleDeleteInitEntry(entry.id)} style={{ background: 'none', border: 'none', color: '#444', cursor: 'pointer', fontSize: 12, padding: 0, lineHeight: 1, flexShrink: 0 }}>×</button>
                                        )}
                                    </div>
                                );
                            })}

                            {isMaster && (
                                <div style={{ display: 'flex', gap: 3, marginTop: 4 }}>
                                    <button style={{ ...initSmallBtn, flex: 1 }} onClick={handleImportTokens}>+ Токени</button>
                                    <button style={{ ...initSmallBtn, flex: 1 }} onClick={() => setShowInitForm(p => !p)}>+ Вручну</button>
                                </div>
                            )}
                            {isMaster && showInitForm && (
                                <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
                                    <input
                                        placeholder="Ім'я"
                                        value={newEntryName}
                                        onChange={e => setNewEntryName(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleAddInitEntry()}
                                        style={initInputStyle}
                                    />
                                    <div style={{ display: 'flex', gap: 3 }}>
                                        <input
                                            placeholder="Init" type="number"
                                            value={newEntryInit}
                                            onChange={e => setNewEntryInit(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && handleAddInitEntry()}
                                            style={{ ...initInputStyle, width: 42 }}
                                        />
                                        <button style={initSmallBtn} onClick={() => setNewEntryInit(String(rollDice(20)))} title="Кинути d20">🎲</button>
                                        <button style={{ ...initSmallBtn, flex: 1 }} onClick={handleAddInitEntry}>OK</button>
                                    </div>
                                </div>
                            )}
                            {initiativeList.length > 0 && (
                                <button
                                    style={{ ...initSmallBtn, width: '100%', marginTop: 5, color: '#ffc400', borderColor: '#5e3a03' }}
                                    onClick={handleNextTurn}
                                >▶ Наступний хід</button>
                            )}
                            </>)}
                        </div>
                    )}

                    {rightPanelTab === 'combat' && (
                    <div style={logSectionStyle}>
                        <div style={{ ...panelLabelStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0 }} onClick={() => setLogOpen(p => !p)}>
                            <span>📜 Roll Log</span>
                            <span style={{ fontSize: 9, opacity: 0.5 }}>{logOpen ? '▲' : '▼'}</span>
                        </div>
                        {logOpen && (
                        <div style={{ ...logListStyle, marginTop: 8 }}>
                            {diceLog.length === 0 && <p style={{ color: '#555', fontSize: '12px', textAlign: 'center', marginTop: '20px' }}>No rolls yet</p>}
                            {diceLog.map((entry, i) => (
                                <div key={i} style={logEntryStyle}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ color: '#ccc', fontSize: '12px', fontWeight: '500' }}>{entry.user}</span>
                                        <span style={{ color: '#555', fontSize: '10px' }}>{entry.time}</span>
                                    </div>
                                    <span style={{ color: '#ffc400', fontWeight: 'bold', fontSize: '13px' }}>{entry.dice} → {entry.result}</span>
                                    {entry.rolls && entry.rolls.length > 1 && (
                                        <span style={{ color: '#776a52', fontSize: '11px' }}>[{entry.rolls.join(', ')}]</span>
                                    )}
                                </div>
                            ))}
                        </div>
                        )}
                    </div>
                    )}
                </div>}

                {/* Right panel toggle */}
                <button
                    className="gt-scenes-toggle"
                    onClick={() => setShowRightPanel(p => !p)}
                    style={rightToggleBtnStyle}
                    title={showRightPanel ? 'Сховати панель' : 'Показати панель'}
                >{showRightPanel ? '▶' : '◀'}</button>
            </div>
        </div>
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
                onMouseDown={e => e.stopPropagation()}
                style={{
                    position: 'fixed',
                    top: Math.min(contextMenu.screenY, window.innerHeight - 320),
                    left: Math.min(contextMenu.screenX, window.innerWidth - 210),
                    zIndex: 9999,
                    background: '#1a1208',
                    border: '1px solid #5e3a03',
                    borderRadius: 8,
                    padding: '4px 0',
                    minWidth: 200,
                    boxShadow: '0 6px 24px rgba(0,0,0,0.85)',
                    userSelect: 'none',
                }}
            >
                {contextMenu.type === 'canvas' ? (
                    <>
                        <CtxItem icon="🖼️" label="Додати карту" onClick={handleCtxAddMap} disabled={isUploading} />
                        <CtxItem icon="👤" label="Додати токен" onClick={handleCtxAddToken} disabled={isUploading} />
                        <div style={{ borderTop: '1px solid #3a2e1e', margin: '4px 0' }} />
                        <CtxItem icon="🌫" label={fogMode ? 'Вийти з Fog' : 'Режим Fog'} active={fogMode}
                            onClick={() => { setFogMode(p => !p); setWallMode(false); closeContextMenu(); }} />
                        <CtxItem icon="🧱" label={wallMode ? 'Вийти з Walls' : 'Режим Walls'} active={wallMode}
                            onClick={() => { setWallMode(p => !p); setFogMode(false); closeContextMenu(); }} />
                    </>
                ) : (() => {
                    const obj = objects.find(o => o.id === contextMenu.objectId);
                    const objConds = obj?.conditions || [];
                    return (
                        <>
                            <CtxItem icon="🗑️" label="Видалити" onClick={handleCtxDelete} danger />
                            <div style={{ borderTop: '1px solid #3a2e1e', margin: '4px 0' }} />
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
                            <div style={{ borderTop: '1px solid #3a2e1e', margin: '4px 0' }} />
                            <CtxItem icon="📋" label="Копіювати" onClick={handleCtxCopy} />
                            {obj?.type === 'token' && (
                                <>
                                    <div style={{ borderTop: '1px solid #3a2e1e', margin: '4px 0' }} />
                                    <CtxItem
                                        icon="⚔"
                                        label={initiativeList.find(e => e.token_id === obj?.id) ? 'В ініціативі' : 'Додати до ініціативи'}
                                        onClick={handleCtxAddToInitiative}
                                        disabled={!!initiativeList.find(e => e.token_id === obj?.id)}
                                    />
                                    <div style={{ borderTop: '1px solid #3a2e1e', margin: '4px 0' }} />
                                    <div style={{ padding: '2px 10px 4px', fontSize: 10, color: '#888', letterSpacing: 1 }}>УМОВИ</div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, padding: '0 6px 6px' }}>
                                        {CONDITIONS.map(c => (
                                            <button key={c.id}
                                                onClick={() => handleCtxToggleCondition(c.id)}
                                                style={{
                                                    background: objConds.includes(c.id) ? '#2a1a00' : 'transparent',
                                                    border: `1px solid ${objConds.includes(c.id) ? '#c8a030' : '#3a2e1e'}`,
                                                    color: objConds.includes(c.id) ? '#ffc400' : '#aaa',
                                                    borderRadius: 4, padding: '3px 5px', fontSize: 10,
                                                    cursor: 'pointer', textAlign: 'left', display: 'flex',
                                                    alignItems: 'center', gap: 3,
                                                }}
                                            >{c.icon} {c.label}</button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </>
                    );
                })()}
            </div>
        )}

</>
    );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const wrapperStyle       = { display: 'flex', flexDirection: 'column', width: '100%', height: '100vh', backgroundColor: '#0d0d0d', color: '#e0d6c8', overflow: 'hidden' };
const topBarStyle        = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 18px', backgroundColor: '#141210', borderBottom: '1px solid #3a2515', flexShrink: 0, minHeight: 46 };
const sessionCodeStyle   = { backgroundColor: '#0d0d0d', border: '1px solid #5e3a03', borderRadius: '6px', padding: '3px 10px', color: '#ffc400', letterSpacing: '3px', fontSize: '13px', fontFamily: 'monospace' };
const dmBadgeStyle       = { fontSize: '11px', color: '#ffc400', backgroundColor: '#2a1700', border: '1px solid #5e3a03', padding: '2px 8px', borderRadius: '4px', letterSpacing: '0.5px' };
const mainAreaStyle      = { display: 'flex', flex: 1, overflow: 'hidden' };
const scenesToggleBtnStyle = { width: 18, flexShrink: 0, background: '#141210', border: 'none', borderRight: '1px solid #3a2515', color: '#5e3a03', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, padding: 0, transition: 'color 0.15s' };
const rightToggleBtnStyle  = { width: 18, flexShrink: 0, background: '#141210', border: 'none', borderLeft: '1px solid #3a2515', color: '#5e3a03', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, padding: 0, transition: 'color 0.15s' };
const scenesPanelStyle   = { width: '175px', display: 'flex', flexDirection: 'column', borderRight: '1px solid #3a2515', backgroundColor: '#141210', padding: '12px 8px', gap: '5px', flexShrink: 0, overflowY: 'auto' };
const sceneItemStyle     = { display: 'flex', alignItems: 'center', gap: '4px', padding: '7px 9px', borderRadius: '6px', border: '1px solid #3a2e1e', cursor: 'pointer', transition: 'all 0.12s' };
const sceneDeleteBtnStyle= { background: 'none', border: 'none', color: '#444', cursor: 'pointer', fontSize: '16px', lineHeight: 1, padding: '0 2px', flexShrink: 0, transition: 'color 0.1s' };
const addSceneBtnStyle   = { backgroundColor: 'transparent', color: '#666', border: '1px dashed #3a2515', borderRadius: '6px', padding: '7px', cursor: 'pointer', fontSize: '12px', textAlign: 'center', marginTop: '2px', transition: 'all 0.12s' };
const renameInputStyle   = { flex: 1, background: 'transparent', border: 'none', color: '#ffc400', fontSize: '12px', outline: 'none', width: '100%' };
const canvasWrapperStyle = { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, overflow: 'hidden' };
const viewportStyle      = { flex: 1, overflow: 'hidden', position: 'relative', backgroundColor: '#0e0b08' };
const tokenLabelStyle    = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffc400', fontSize: '11px', textAlign: 'center', padding: '4px' };
const resizeHandleStyle  = { position: 'absolute', right: 0, bottom: 0, width: '10px', height: '10px', backgroundColor: '#ffc400', cursor: 'nwse-resize', borderRadius: '2px 0 2px 0' };
const toolbarStyle       = { display: 'flex', gap: '6px', padding: '8px 14px', backgroundColor: '#141210', borderTop: '1px solid #3a2515', flexShrink: 0, alignItems: 'center', minHeight: 50 };
const rightPanelStyle    = { width: '258px', display: 'flex', flexDirection: 'column', borderLeft: '1px solid #3a2515', backgroundColor: '#141210', flexShrink: 0, overflowY: 'auto' };
const diceSectionStyle   = { padding: '14px 12px', borderBottom: '1px solid #2a2015' };
const logSectionStyle    = { padding: '12px', display: 'flex', flexDirection: 'column', minHeight: 160 };
const logListStyle       = { overflowY: 'auto', maxHeight: 460, display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '8px' };
const panelLabelStyle    = { color: '#c8a030', fontSize: '10px', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '10px', paddingBottom: '6px', borderBottom: '1px solid #2a2015', fontWeight: '700' };
const logEntryStyle      = { display: 'flex', flexDirection: 'column', gap: '2px', padding: '7px 10px', backgroundColor: '#0d0d0d', borderRadius: '6px', fontSize: '12px', border: '1px solid #1e1a12' };
const diceBtnStyle       = { backgroundColor: '#0f0d0a', color: '#ffc400', border: '1px solid #3a2e1e', borderRadius: '6px', padding: '9px 4px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold', textAlign: 'center', letterSpacing: '0.3px' };
const diceNumInputStyle  = { width: '100%', backgroundColor: '#0f0d0a', color: '#ffc400', border: '1px solid #3a2e1e', borderRadius: '6px', padding: '4px 6px', fontSize: '12px', outline: 'none' };
const toolBtnStyle       = { backgroundColor: 'transparent', color: '#ccc', border: '1px solid #3a2e1e', borderRadius: '6px', padding: '7px 13px', cursor: 'pointer', fontSize: '12px', transition: 'all 0.12s', letterSpacing: '0.3px' };
const btnDangerStyle     = { backgroundColor: 'transparent', color: '#e57373', border: '1px solid #e57373', borderRadius: '6px', padding: '6px 16px', cursor: 'pointer', fontSize: '13px', transition: 'all 0.12s' };
const wikiBtn            = { backgroundColor: 'transparent', color: '#81c784', border: '1px solid #81c784', borderRadius: '6px', padding: '6px 14px', cursor: 'pointer', fontSize: '13px', transition: 'all 0.12s' };

const musicSectionStyle    = { padding: '12px', borderBottom: '1px solid #2a2015' };
const playersSectionStyle  = { padding: '12px', borderBottom: '1px solid #2a2015', display: 'flex', flexDirection: 'column', gap: '6px' };
const initiativeSectionStyle = { padding: '12px', borderBottom: '1px solid #2a2015' };
const tabBarStyle    = { display: 'flex', borderBottom: '1px solid #3a2515', flexShrink: 0 };
const tabBtnStyle    = { flex: 1, background: 'transparent', border: 'none', borderBottom: '2px solid transparent', color: '#888', fontSize: 11, fontWeight: 600, padding: '10px 4px', cursor: 'pointer', transition: 'color 0.15s, border-color 0.15s' };
const tabBtnActiveStyle = { ...tabBtnStyle, color: '#ffc400', borderBottom: '2px solid #ffc400' };
const initSmallBtn   = { background: 'transparent', border: '1px solid #3a2e1e', borderRadius: 4, color: '#999', cursor: 'pointer', fontSize: 11, padding: '3px 7px', lineHeight: 1.4, transition: 'all 0.1s' };
const initInputStyle     = { background: '#0d0d0d', border: '1px solid #3a2e1e', borderRadius: 4, color: '#e0d6c8', fontSize: 11, padding: '3px 7px', width: '100%', outline: 'none', boxSizing: 'border-box' };
const tokenInfoInputStyle = { background: '#0d0d0d', border: '1px solid #3a2e1e', borderRadius: 4, color: '#e0d6c8', fontSize: 12, padding: '4px 6px', outline: 'none', width: '100%', boxSizing: 'border-box' };
const playerCardStyle     = { display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 8px', borderRadius: '6px', backgroundColor: '#0d0d0d', border: '1px solid #1e1a12' };
const playerAvatarStyle   = { width: '30px', height: '30px', borderRadius: '50%', overflow: 'hidden', backgroundColor: '#2a1700', border: '1px solid #5e3a03', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' };
const genTokenBtnStyle    = { background: 'none', border: '1px solid #5e3a03', borderRadius: '4px', color: '#ffc400', cursor: 'pointer', fontSize: '12px', padding: '3px 6px', flexShrink: 0, lineHeight: 1.2, transition: 'all 0.1s' };

const splashStyle      = { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a0805', backgroundImage: 'radial-gradient(ellipse at center, #1a1005 0%, #0a0805 70%)' };
const splashInnerStyle = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' };
const splashOrbStyle   = { width: '80px', height: '80px', borderRadius: '50%', background: 'radial-gradient(circle, #ffc400 0%, #a06000 40%, transparent 70%)', boxShadow: '0 0 60px 20px rgba(255,196,0,0.15)', animation: 'pulse 2s ease-in-out infinite' };
const splashTitleStyle = { fontSize: '48px', margin: 0 };
const splashTextStyle  = { color: '#888', fontSize: '14px', letterSpacing: '2px', textTransform: 'uppercase', margin: 0 };
const splashDotsStyle  = { display: 'flex', gap: '8px' };
const dotStyle = (i) => ({ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#ffc400', animation: `blink 1.2s ease-in-out ${i * 0.2}s infinite` });

// Inject keyframes and UI styles once, safely
if (typeof document !== 'undefined' && !document.getElementById('game-table-keyframes')) {
    const s = document.createElement('style');
    s.id = 'game-table-keyframes';
    s.textContent = `
@keyframes pulse{0%,100%{transform:scale(1);opacity:.8}50%{transform:scale(1.1);opacity:1}}
@keyframes blink{0%,100%{opacity:.2}50%{opacity:1}}

.gt-dice-btn:hover{background:#2a1700!important;border-color:#ffc400!important;box-shadow:0 0 10px rgba(255,196,0,0.25)!important;transform:translateY(-1px);}
.gt-dice-btn:active{transform:translateY(0)!important;box-shadow:none!important;}

.gt-right-panel::-webkit-scrollbar{width:4px;}
.gt-right-panel::-webkit-scrollbar-track{background:#0d0d0d;}
.gt-right-panel::-webkit-scrollbar-thumb{background:#3a2e1e;border-radius:2px;}
.gt-right-panel::-webkit-scrollbar-thumb:hover{background:#5e3a03;}

.gt-scene-item:hover{background:#1a1400!important;border-color:#5e3a03!important;}
.gt-scene-del:hover{color:#e57373!important;}
.gt-add-scene:hover{color:#ffc400!important;border-color:#5e3a03!important;}
.gt-scenes-toggle:hover{color:#ffc400!important;background:#1a1510!important;}

button[class="gt-dice-btn"]{transition:all .12s ease;}
`;
    document.head.appendChild(s);
}

export default GameTable;
