import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import '../styles/Room_style.css';
import { useLanguage } from '../context/LanguageContext';

/* =====================================================================
   ІКОНКИ
   ===================================================================== */
const S = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: '#3b1608', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

const ICONS = {
    search: <svg {...S}><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></svg>,
    map: <svg {...S}><path d="M2 19l7-12 4 7 3-4 6 9z" fill="#3b1608" /></svg>,
    scene: <svg {...S}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="M3 17l5-4 4 3 3-2 6 4" /></svg>,
    props: <svg {...S}><path d="M3 12l5-5 9 3 4 4-5 5-9-3z" /><circle cx="12" cy="12" r="1.8" /></svg>,
    characters: <svg {...S}><circle cx="12" cy="8" r="3.5" /><path d="M5 21c0-4 3-7 7-7s7 3 7 7" /></svg>,
    attachments: <svg {...S}><circle cx="12" cy="12" r="7" /></svg>,
    notes: <svg {...S}><path d="M5 4h14v11l-5 5H5z" /><path d="M14 20v-5h5" /></svg>,
    assets: <svg {...S}><rect x="9" y="3" width="6" height="6" /><rect x="3" y="14" width="7" height="6" /><rect x="14" y="14" width="7" height="6" /><path d="M12 9v5" /></svg>,
    fog: <svg {...S}><path d="M7 15a4 4 0 010-8 5 5 0 019.5 1.5A3.5 3.5 0 0116 15z" /><path d="M5 19h14" /></svg>
};

const GearIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7a3a0a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3h0a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5h0a1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v0a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
    </svg>
);

const AddUserIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7a3a0a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="8" r="4" />
        <path d="M2 21c0-4 3.5-7 8-7" />
        <path d="M18 14v6M15 17h6" />
    </svg>
);

// Малі іконки керування (колір береться з currentColor)
const SI = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const I = {
    cursor: <svg {...SI}><path d="M5 3l14 8-6 2-2 6z" /></svg>,
    ruler: <svg {...SI}><path d="M3 17L17 3l4 4L7 21z" /><path d="M8 12l2 2M11 9l2 2M14 6l2 2" /></svg>,
    cloud: <svg {...SI}><path d="M7 15a4 4 0 010-8 5 5 0 019.5 1.5A3.5 3.5 0 0116 15z" /></svg>,
    eye: <svg {...SI}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>,
    eyeOff: <svg {...SI}><path d="M3 3l18 18" /><path d="M10.6 5.1A9.6 9.6 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.9M6.3 6.6A17 17 0 002 12s4 7 10 7a9.700 9.700 0 004.100-.9" /></svg>,
    lock: <svg {...SI}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>,
    unlock: <svg {...SI}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 017.500-2" /></svg>,
    trash: <svg {...SI}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>,
    copy: <svg {...SI}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" /></svg>,
    rotate: <svg {...SI}><path d="M20 12a8 8 0 11-2.500-5.800" /><path d="M20 4v5h-5" /></svg>,
    plus: <svg {...SI}><path d="M12 5v14M5 12h14" /></svg>,
    minus: <svg {...SI}><path d="M5 12h14" /></svg>,
    fit: <svg {...SI}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>,
    edit: <svg {...SI}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>,
    prev: <svg {...SI}><path d="M15 5l-7 7 7 7" /></svg>,
    next: <svg {...SI}><path d="M9 5l7 7-7 7" /></svg>,
    dice: <svg {...SI}><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1" /><circle cx="15" cy="15" r="1" /><circle cx="12" cy="12" r="1" /></svg>
};

/* =====================================================================
   ДАНІ: інструменти, стани, пропси, монстри
   ===================================================================== */
const TOOLS = [
    { id: 'search', label: 'Search' },
    { id: 'map', label: 'Map' },
    { id: 'scene', label: 'Scene' },
    { id: 'props', label: 'Props' },
    { id: 'characters', label: 'Characters' },
    { id: 'attachments', label: 'Attachments' },
    { id: 'notes', label: 'Notes' },
    { id: 'assets', label: 'Assets' },
    { id: 'fog', label: 'Fog of war' }
];

// Стани D&D 5e + концентрація
const CONDITIONS = [
    { id: 'blinded', icon: '🙈', en: 'Blinded', rule: "Can't see. Attacks against it have advantage; its attacks have disadvantage." },
    { id: 'charmed', icon: '💖', en: 'Charmed', rule: "Can't attack the charmer. The charmer has advantage on social checks against it." },
    { id: 'deafened', icon: '🔇', en: 'Deafened', rule: "Can't hear; fails checks that require hearing." },
    { id: 'frightened', icon: '😱', en: 'Frightened', rule: "Disadvantage on checks and attacks while the source of fear is in sight; can't move closer to it." },
    { id: 'grappled', icon: '✊', en: 'Grappled', rule: 'Speed becomes 0.' },
    { id: 'incapacitated', icon: '💫', en: 'Incapacitated', rule: "Can't take actions or reactions." },
    { id: 'invisible', icon: '👻', en: 'Invisible', rule: 'Attacks against it have disadvantage; its attacks have advantage.' },
    { id: 'paralyzed', icon: '⚡', en: 'Paralyzed', rule: "Incapacitated, can't move or speak. Auto-fails Str/Dex saves. Hits from within 5 ft are critical." },
    { id: 'petrified', icon: '🗿', en: 'Petrified', rule: 'Turned to stone: incapacitated, resistant to all damage, immune to poison and disease.' },
    { id: 'poisoned', icon: '🧪', en: 'Poisoned', rule: 'Disadvantage on attack rolls and ability checks.' },
    { id: 'prone', icon: '⬇️', en: 'Prone', rule: 'Can only crawl. Disadvantage on attacks; melee attacks against it have advantage.' },
    { id: 'restrained', icon: '⛓️', en: 'Restrained', rule: 'Speed 0. Attacks against it have advantage; its attacks and Dex saves have disadvantage.' },
    { id: 'stunned', icon: '💥', en: 'Stunned', rule: "Incapacitated, can't move. Auto-fails Str/Dex saves; attacks against it have advantage." },
    { id: 'unconscious', icon: '💤', en: 'Unconscious', rule: 'Incapacitated, prone, drops what it holds. Auto-fails Str/Dex saves; hits from within 5 ft are critical.' },
    { id: 'concentrating', icon: '🎯', en: 'Concentrating', rule: 'Maintaining a spell. Con save (DC 10 or half the damage) whenever it takes damage.' }
];

const EXHAUSTION_RULES = [
    'No exhaustion',
    'Disadvantage on ability checks',
    'Speed halved',
    'Disadvantage on attack rolls and saving throws',
    'Hit point maximum halved',
    'Speed reduced to 0',
    'Death'
];

const EFFECT_PRESETS = [
    { name: 'Bless', rounds: 10, kind: 'buff' },
    { name: 'Haste', rounds: 10, kind: 'buff' },
    { name: 'Shield of Faith', rounds: 100, kind: 'buff' },
    { name: 'Bane', rounds: 10, kind: 'debuff' },
    { name: 'Hex', rounds: 600, kind: 'debuff' },
    { name: 'Slow', rounds: 10, kind: 'debuff' },
    { name: "Hunter's Mark", rounds: 600, kind: 'debuff' },
    { name: 'Burning', rounds: null, kind: 'debuff' }
];

const PROPS = [
    { id: 'door', icon: '🚪', en: 'Door' }, { id: 'chest', icon: '📦', en: 'Chest' },
    { id: 'tree', icon: '🌲', en: 'Tree' }, { id: 'rock', icon: '🪨', en: 'Rock' },
    { id: 'fire', icon: '🔥', en: 'Fire' }, { id: 'torch', icon: '🕯️', en: 'Torch' },
    { id: 'trap', icon: '🪤', en: 'Trap' }, { id: 'coffin', icon: '⚰️', en: 'Coffin' },
    { id: 'key', icon: '🗝️', en: 'Key' }, { id: 'gem', icon: '💎', en: 'Treasure' },
    { id: 'tent', icon: '⛺', en: 'Tent' }, { id: 'table', icon: '🪑', en: 'Table' },
    { id: 'barrel', icon: '🛢️', en: 'Barrel' }, { id: 'pit', icon: '🕳️', en: 'Pit' },
    { id: 'skull', icon: '💀', en: 'Bones' }, { id: 'flag', icon: '🚩', en: 'Marker' }
];

// Базові значення з SRD 5e
const MONSTERS = [
    { id: 'goblin', icon: '👺', en: 'Goblin', hp: 7, ac: 15, init: 2 },
    { id: 'skeleton', icon: '💀', en: 'Skeleton', hp: 13, ac: 13, init: 2 },
    { id: 'orc', icon: '👹', en: 'Orc', hp: 15, ac: 13, init: 1 },
    { id: 'wolf', icon: '🐺', en: 'Wolf', hp: 11, ac: 13, init: 2 },
    { id: 'zombie', icon: '🧟', en: 'Zombie', hp: 22, ac: 8, init: -2 },
    { id: 'bandit', icon: '🥷', en: 'Bandit', hp: 11, ac: 12, init: 1 },
    { id: 'spider', icon: '🕷️', en: 'Giant Spider', hp: 26, ac: 14, init: 3 },
    { id: 'ogre', icon: '🧌', en: 'Ogre', hp: 59, ac: 11, init: -1 }
];

const SIZE_STEPS = [1, 2, 3, 4];
const GRID_COLORS = ['#ffb100', '#ffffff', '#9fb4c7', '#000000'];

/* =====================================================================
   ХЕЛПЕРИ
   ===================================================================== */
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const d20 = () => Math.floor(Math.random() * 20) + 1;
const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
const hpColor = (p) => (p > 0.5 ? '#6fbf73' : p > 0.25 ? '#f0a030' : '#e0343a');

// Читає зображення, стискає (щоб вміщалось у localStorage) і повертає dataURL
const readImage = (file, maxSide = 1280, quality = 0.8) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        const r = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * r));
        const h = Math.max(1, Math.round(img.height * r));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve({ src: c.toDataURL('image/webp', quality), w, h });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
});

const makeScene = (name) => ({
    id: uid(),
    name,
    map: null,                                     // { src, w, h, scale, x, y, opacity }
    grid: { size: 70, show: true, snap: true, opacity: 0.35, color: '#ffb100' },
    cols: 40,
    rows: 24,
    tokens: [],                                    // { id, actorId, name, img, icon, x, y, size, rot, locked, hidden }
    fog: { enabled: false, revealed: {} },
    notes: ''
});

const makeActor = (o) => ({
    id: uid(), kind: 'npc', name: 'Creature', img: null, icon: '👤',
    hp: 10, maxHp: 10, tempHp: 0, ac: 10, init: null, initBonus: 0,
    conditions: [], exhaustion: 0, effects: [],
    deathSaves: { s: 0, f: 0 }, inspiration: false, notes: '',
    ...o
});

const initialRoom = (name) => {
    const s = makeScene('Scene 1');
    return {
        name: name || 'Room',
        unit: 'ft',
        cellDist: 5,
        scenes: [s],
        sceneId: s.id,
        actors: [makeActor({ kind: 'player', name: 'MacCormac', img: '/assets/images/Ranger.jpg', hp: 11, maxHp: 11, ac: 14, initBonus: 3 })],
        assets: [],
        attachments: [],
        initiative: { round: 1, turnId: null }
    };
};

// Стан кімнати зберігається у localStorage (поки немає сервера)
const useRoomStorage = (key, initial) => {
    const [value, setValue] = useState(() => {
        const base = typeof initial === 'function' ? initial() : initial;
        try {
            const raw = localStorage.getItem(key);
            return raw ? { ...base, ...JSON.parse(raw) } : base;
        } catch (e) { return base; }
    });
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const id = setTimeout(() => {
            try { localStorage.setItem(key, JSON.stringify(value)); setFailed(false); } catch (e) { setFailed(true); }
        }, 400);
        return () => clearTimeout(id);
    }, [key, value]);
    return [value, setValue, failed];
};

// Масштаб сцени: макет 1920 px завширшки підганяється під ширину вікна
const DESIGN_W = 1920;
const MIN_H = 880;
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

// Шкода спершу з'їдає тимчасові HP
const damageActor = (a, n) => {
    const absorbed = Math.min(a.tempHp || 0, n);
    return { tempHp: (a.tempHp || 0) - absorbed, hp: Math.max(0, a.hp - (n - absorbed)) };
};
const healActor = (a, n) => ({ hp: Math.min(a.maxHp, a.hp + n), deathSaves: { s: 0, f: 0 } });

/* =====================================================================
   ПАНЕЛІ (виїжджають над нижньою панеллю)
   ===================================================================== */
const Field = ({ label, children }) => (
    <label className="rm-field"><span>{label}</span>{children}</label>
);

const NumberInput = ({ value, onChange, min, max, step = 1, className = '' }) => (
    <input
        type="number" className={`rm-input ${className}`} value={value} min={min} max={max} step={step}
        onChange={(e) => { const n = Number(e.target.value); onChange(Number.isFinite(n) ? n : 0); }}
    />
);

const Avatar = ({ actor, size = 36 }) => (
    <span className="rm-mini" style={{ width: size, height: size, fontSize: size * 0.55, backgroundImage: actor.img ? `url(${actor.img})` : undefined }}>
        {!actor.img && actor.icon}
    </span>
);

/* ---------- Мапа та сітка ---------- */
const MapDrawer = ({ scene, assets, patchScene, tr, notify, fitMap }) => {
    const fileRef = useRef(null);
    const g = scene.grid;
    const map = scene.map;

    const onFile = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        try {
            const img = await readImage(file, 2000, 0.78);
            patchScene({ map: { ...img, scale: 1, x: 0, y: 0, opacity: 1 } });
            notify(tr('mapLoaded', 'Map added'));
        } catch (err) { notify(tr('imageError', 'Could not load the image')); }
    };

    const setGrid = (p) => patchScene({ grid: { ...g, ...p } });
    const setMap = (p) => patchScene({ map: { ...map, ...p } });

    return (
        <div className="rm-cols">
            <div className="rm-col">
                <h4>{tr('map', 'Map')}</h4>
                <div className="rm-map-thumb" style={{ backgroundImage: map ? `url(${map.src})` : undefined }}>
                    {!map && <span>{tr('gridOnly', 'Empty grid')}</span>}
                </div>
                <div className="rm-row">
                    <button className="rm-btn primary" onClick={() => fileRef.current.click()}>{I.plus} {tr('uploadMap', 'Upload map')}</button>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
                    {map && <button className="rm-btn danger" onClick={() => patchScene({ map: null })}>{I.trash} {tr('removeMap', 'Remove')}</button>}
                </div>
                {assets.length > 0 && (
                    <>
                        <h5>{tr('fromAssets', 'From assets')}</h5>
                        <div className="rm-thumbs">
                            {assets.map(a => (
                                <button key={a.id} className="rm-thumb" title={a.name} style={{ backgroundImage: `url(${a.src})` }}
                                    onClick={() => patchScene({ map: { src: a.src, w: a.w, h: a.h, scale: 1, x: 0, y: 0, opacity: 1 } })} />
                            ))}
                        </div>
                    </>
                )}
                {map && (
                    <>
                        <Field label={`${tr('mapScale', 'Map scale')}: ${Math.round(map.scale * 100)}%`}>
                            <input type="range" min="0.1" max="4" step="0.05" value={map.scale} onChange={(e) => setMap({ scale: Number(e.target.value) })} />
                        </Field>
                        <Field label={`${tr('mapOpacity', 'Opacity')}: ${Math.round(map.opacity * 100)}%`}>
                            <input type="range" min="0.2" max="1" step="0.05" value={map.opacity} onChange={(e) => setMap({ opacity: Number(e.target.value) })} />
                        </Field>
                        <div className="rm-row">
                            <Field label="X"><NumberInput value={map.x} step={0.5} onChange={(v) => setMap({ x: v })} /></Field>
                            <Field label="Y"><NumberInput value={map.y} step={0.5} onChange={(v) => setMap({ y: v })} /></Field>
                            <button className="rm-btn" onClick={fitMap}>{I.fit} {tr('fitMap', 'Fit to board')}</button>
                        </div>
                    </>
                )}
            </div>

            <div className="rm-col">
                <h4>{tr('grid', 'Grid')}</h4>
                <label className="rm-check"><input type="checkbox" checked={g.show} onChange={(e) => setGrid({ show: e.target.checked })} /> {tr('showGrid', 'Show grid')}</label>
                <label className="rm-check"><input type="checkbox" checked={g.snap} onChange={(e) => setGrid({ snap: e.target.checked })} /> {tr('snapGrid', 'Snap tokens to grid')}</label>
                <Field label={`${tr('cellSize', 'Cell size')}: ${g.size}px`}>
                    <input type="range" min="30" max="160" step="2" value={g.size} onChange={(e) => setGrid({ size: Number(e.target.value) })} />
                </Field>
                <Field label={`${tr('gridOpacity', 'Grid opacity')}: ${Math.round(g.opacity * 100)}%`}>
                    <input type="range" min="0.05" max="1" step="0.05" value={g.opacity} onChange={(e) => setGrid({ opacity: Number(e.target.value) })} />
                </Field>
                <div className="rm-field">
                    <span>{tr('gridColor', 'Grid color')}</span>
                    <div className="rm-row">
                        {GRID_COLORS.map(c => (
                            <button key={c} className={`rm-swatch ${g.color === c ? 'on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setGrid({ color: c })} />
                        ))}
                    </div>
                </div>
                <div className="rm-row">
                    <Field label={tr('boardCols', 'Columns')}><NumberInput value={scene.cols} min={5} max={120} onChange={(v) => patchScene({ cols: clamp(v, 5, 120) })} /></Field>
                    <Field label={tr('boardRows', 'Rows')}><NumberInput value={scene.rows} min={5} max={120} onChange={(v) => patchScene({ rows: clamp(v, 5, 120) })} /></Field>
                </div>
            </div>
        </div>
    );
};

/* ---------- Сцени ---------- */
const SceneDrawer = ({ room, patchRoom, setRoom, tr, notify }) => {
    const addScene = () => {
        const s = makeScene(`${tr('scene', 'Scene')} ${room.scenes.length + 1}`);
        setRoom(r => ({ ...r, scenes: [...r.scenes, s], sceneId: s.id }));
    };
    const dupScene = (sc) => {
        const copy = { ...sc, id: uid(), name: `${sc.name} (copy)`, tokens: sc.tokens.map(t => ({ ...t, id: uid() })) };
        setRoom(r => ({ ...r, scenes: [...r.scenes, copy], sceneId: copy.id }));
    };
    const delScene = (sc) => {
        if (room.scenes.length < 2) { notify(tr('lastScene', 'You need at least one scene')); return; }
        if (!window.confirm(`${tr('deleteScene', 'Delete scene')} "${sc.name}"?`)) return;
        setRoom(r => {
            const scenes = r.scenes.filter(s => s.id !== sc.id);
            return { ...r, scenes, sceneId: r.sceneId === sc.id ? scenes[0].id : r.sceneId };
        });
    };
    const rename = (id, name) => setRoom(r => ({ ...r, scenes: r.scenes.map(s => s.id === id ? { ...s, name } : s) }));

    return (
        <div>
            <div className="rm-row between">
                <h4>{tr('scenes', 'Scenes')} · {room.scenes.length}</h4>
                <button className="rm-btn primary" onClick={addScene}>{I.plus} {tr('newScene', 'New scene')}</button>
            </div>
            <div className="rm-scene-list">
                {room.scenes.map(sc => (
                    <div key={sc.id} className={`rm-scene ${sc.id === room.sceneId ? 'on' : ''}`}>
                        <button className="rm-scene-thumb" onClick={() => patchRoom({ sceneId: sc.id })}
                            style={{ backgroundImage: sc.map ? `url(${sc.map.src})` : undefined }} aria-label={sc.name}>
                            {!sc.map && <span className="rm-scene-grid" />}
                        </button>
                        <input className="rm-input" value={sc.name} onChange={(e) => rename(sc.id, e.target.value)} />
                        <span className="rm-muted">{sc.tokens.length} {tr('tokens', 'tokens')}</span>
                        <button className="rm-icon-btn" title={tr('duplicate', 'Duplicate')} onClick={() => dupScene(sc)}>{I.copy}</button>
                        <button className="rm-icon-btn danger" title={tr('delete', 'Delete')} onClick={() => delScene(sc)}>{I.trash}</button>
                    </div>
                ))}
            </div>
        </div>
    );
};

/* ---------- Пропси ---------- */
const PropsDrawer = ({ assets, addToken, tr }) => (
    <div>
        <h4>{tr('props', 'Props')}</h4>
        <div className="rm-prop-grid">
            {PROPS.map(p => (
                <button key={p.id} className="rm-prop" onClick={() => addToken({ name: tr(`prop_${p.id}`, p.en), icon: p.icon })}>
                    <span>{p.icon}</span>{tr(`prop_${p.id}`, p.en)}
                </button>
            ))}
        </div>
        {assets.length > 0 && (
            <>
                <h5>{tr('myImages', 'My images')}</h5>
                <div className="rm-thumbs">
                    {assets.map(a => (
                        <button key={a.id} className="rm-thumb" title={a.name} style={{ backgroundImage: `url(${a.src})` }}
                            onClick={() => addToken({ name: a.name, img: a.src })} />
                    ))}
                </div>
            </>
        )}
    </div>
);

/* ---------- Персонажі та монстри ---------- */
const CharactersDrawer = ({ room, scene, addActor, addToken, setEditId, focusToken, tr }) => {
    const [pName, setPName] = useState('');
    const [custom, setCustom] = useState({ name: '', hp: 10, ac: 10 });

    return (
        <div className="rm-cols">
            <div className="rm-col wide">
                <h4>{tr('creatures', 'Creatures')} · {room.actors.length}</h4>
                <div className="rm-actor-list">
                    {room.actors.length === 0 && <div className="rm-empty">{tr('noActors', 'Nobody here yet')}</div>}
                    {room.actors.map(a => {
                        const tk = scene.tokens.find(t => t.actorId === a.id);
                        return (
                            <div key={a.id} className="rm-actor-row">
                                <Avatar actor={a} />
                                <span className="rm-actor-name">{a.name}<small>{a.kind === 'player' ? tr('player', 'Player') : tr('npc', 'NPC')} · {a.hp}/{a.maxHp} HP · AC {a.ac}</small></span>
                                {tk
                                    ? <button className="rm-btn" onClick={() => focusToken(tk)}>{tr('locate', 'Locate')}</button>
                                    : <button className="rm-btn primary" onClick={() => addToken({ actorId: a.id })}>{I.plus} {tr('token', 'Token')}</button>}
                                <button className="rm-icon-btn" title={tr('edit', 'Edit')} onClick={() => setEditId(a.id)}>{I.edit}</button>
                            </div>
                        );
                    })}
                </div>
                <div className="rm-row">
                    <input className="rm-input" placeholder={tr('playerName', 'Player name')} value={pName} onChange={(e) => setPName(e.target.value)} />
                    <button className="rm-btn primary" onClick={() => { if (pName.trim()) { addActor({ kind: 'player', name: pName.trim(), icon: '🧙', hp: 10, maxHp: 10 }); setPName(''); } }}>
                        {I.plus} {tr('addPlayer', 'Add player')}
                    </button>
                </div>
            </div>

            <div className="rm-col">
                <h4>{tr('monsters', 'Monsters')}</h4>
                <div className="rm-prop-grid two">
                    {MONSTERS.map(m => (
                        <button key={m.id} className="rm-prop" title={`HP ${m.hp} · AC ${m.ac}`}
                            onClick={() => addActor({ kind: 'npc', name: tr(`mon_${m.id}`, m.en), icon: m.icon, hp: m.hp, maxHp: m.hp, ac: m.ac, initBonus: m.init }, true)}>
                            <span>{m.icon}</span>{tr(`mon_${m.id}`, m.en)}<small>HP {m.hp} · AC {m.ac}</small>
                        </button>
                    ))}
                </div>
                <h5>{tr('customCreature', 'Custom creature')}</h5>
                <div className="rm-row">
                    <input className="rm-input" placeholder={tr('name', 'Name')} value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
                    <NumberInput className="sm" value={custom.hp} min={1} onChange={(v) => setCustom({ ...custom, hp: Math.max(1, v) })} />
                    <NumberInput className="sm" value={custom.ac} min={0} onChange={(v) => setCustom({ ...custom, ac: Math.max(0, v) })} />
                    <button className="rm-btn primary" onClick={() => { addActor({ kind: 'npc', name: custom.name.trim() || tr('creature', 'Creature'), icon: '👾', hp: custom.hp, maxHp: custom.hp, ac: custom.ac }, true); setCustom({ ...custom, name: '' }); }}>{I.plus}</button>
                </div>
                <div className="rm-hint">HP · AC</div>
            </div>
        </div>
    );
};

/* ---------- Вкладення (посилання) ---------- */
const AttachmentsDrawer = ({ room, patchRoom, tr }) => {
    const [form, setForm] = useState({ title: '', url: '' });
    const add = () => {
        if (!form.url.trim()) return;
        const url = /^https?:\/\//i.test(form.url.trim()) ? form.url.trim() : `https://${form.url.trim()}`;
        patchRoom({ attachments: [...room.attachments, { id: uid(), title: form.title.trim() || url, url }] });
        setForm({ title: '', url: '' });
    };
    return (
        <div>
            <h4>{tr('attachments', 'Attachments')}</h4>
            <div className="rm-row">
                <input className="rm-input" placeholder={tr('title', 'Title')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <input className="rm-input" placeholder="https://" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
                <button className="rm-btn primary" onClick={add}>{I.plus}</button>
            </div>
            <div className="rm-actor-list">
                {room.attachments.length === 0 && <div className="rm-empty">{tr('noAttachments', 'Add links to handouts, maps, music…')}</div>}
                {room.attachments.map(a => (
                    <div key={a.id} className="rm-actor-row">
                        <a className="rm-link" href={a.url} target="_blank" rel="noopener noreferrer">{a.title}<small>{a.url}</small></a>
                        <button className="rm-icon-btn danger" onClick={() => patchRoom({ attachments: room.attachments.filter(x => x.id !== a.id) })}>{I.trash}</button>
                    </div>
                ))}
            </div>
        </div>
    );
};

/* ---------- Нотатки сцени ---------- */
const NotesDrawer = ({ scene, patchScene, tr }) => (
    <div>
        <h4>{tr('notes', 'Notes')} · {scene.name}</h4>
        <textarea className="rm-input rm-textarea" value={scene.notes} onChange={(e) => patchScene({ notes: e.target.value })}
            placeholder={tr('notesPlaceholder', 'Secrets, encounter plan, NPC voices… (visible only to you)')} />
    </div>
);

/* ---------- Асети (бібліотека зображень) ---------- */
const AssetsDrawer = ({ room, patchRoom, patchScene, addToken, tr, notify }) => {
    const fileRef = useRef(null);
    const onFiles = async (e) => {
        const files = Array.from(e.target.files);
        e.target.value = '';
        const added = [];
        for (const f of files) {
            try {
                const img = await readImage(f, 1280, 0.8);
                added.push({ id: uid(), name: f.name.replace(/\.[^.]+$/, ''), ...img });
            } catch (err) { notify(tr('imageError', 'Could not load the image')); }
        }
        if (added.length) patchRoom({ assets: [...room.assets, ...added] });
    };
    const rename = (id, name) => patchRoom({ assets: room.assets.map(a => a.id === id ? { ...a, name } : a) });
    return (
        <div>
            <div className="rm-row between">
                <h4>{tr('assets', 'Assets')} · {room.assets.length}</h4>
                <button className="rm-btn primary" onClick={() => fileRef.current.click()}>{I.plus} {tr('upload', 'Upload')}</button>
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
            </div>
            <div className="rm-actor-list">
                {room.assets.length === 0 && <div className="rm-empty">{tr('noAssets', 'Upload maps, tokens and handout images')}</div>}
                {room.assets.map(a => (
                    <div key={a.id} className="rm-actor-row">
                        <span className="rm-mini" style={{ width: 40, height: 40, backgroundImage: `url(${a.src})` }} />
                        <input className="rm-input" value={a.name} onChange={(e) => rename(a.id, e.target.value)} />
                        <button className="rm-btn" onClick={() => patchScene({ map: { src: a.src, w: a.w, h: a.h, scale: 1, x: 0, y: 0, opacity: 1 } })}>{tr('asMap', 'As map')}</button>
                        <button className="rm-btn" onClick={() => addToken({ name: a.name, img: a.src })}>{tr('asToken', 'As token')}</button>
                        <button className="rm-icon-btn danger" onClick={() => patchRoom({ assets: room.assets.filter(x => x.id !== a.id) })}>{I.trash}</button>
                    </div>
                ))}
            </div>
        </div>
    );
};

/* ---------- Туман війни ---------- */
const FogDrawer = ({ scene, patchScene, fogTool, setFogTool, mode, setMode, tr }) => {
    const fog = scene.fog;
    const allCells = () => {
        const rev = {};
        for (let x = 0; x < scene.cols; x++) for (let y = 0; y < scene.rows; y++) rev[`${x},${y}`] = 1;
        return rev;
    };
    const paint = (action) => { setFogTool({ ...fogTool, action }); setMode('fog'); };
    return (
        <div>
            <h4>{tr('fog', 'Fog of war')}</h4>
            <label className="rm-check">
                <input type="checkbox" checked={fog.enabled} onChange={(e) => patchScene({ fog: { ...fog, enabled: e.target.checked } })} /> {tr('enableFog', 'Enable fog of war')}
            </label>
            <div className={fog.enabled ? '' : 'rm-disabled'}>
                <div className="rm-row">
                    <button className={`rm-btn ${mode === 'fog' && fogTool.action === 'reveal' ? 'on' : ''}`} onClick={() => paint('reveal')}>{I.eye} {tr('reveal', 'Reveal')}</button>
                    <button className={`rm-btn ${mode === 'fog' && fogTool.action === 'cover' ? 'on' : ''}`} onClick={() => paint('cover')}>{I.cloud} {tr('cover', 'Cover')}</button>
                </div>
                <div className="rm-field">
                    <span>{tr('brush', 'Brush size')}</span>
                    <div className="rm-row">
                        {[1, 2, 3, 5].map(b => (
                            <button key={b} className={`rm-btn ${fogTool.brush === b ? 'on' : ''}`} onClick={() => setFogTool({ ...fogTool, brush: b })}>{b}×{b}</button>
                        ))}
                    </div>
                </div>
                <div className="rm-row">
                    <button className="rm-btn" onClick={() => patchScene({ fog: { ...fog, revealed: allCells() } })}>{tr('revealAll', 'Reveal all')}</button>
                    <button className="rm-btn" onClick={() => patchScene({ fog: { ...fog, revealed: {} } })}>{tr('coverAll', 'Cover all')}</button>
                </div>
                <div className="rm-hint">{tr('fogHint', 'Choose Reveal or Cover, then drag over the map. Use "Player view" at the top to check what players see.')}</div>
            </div>
        </div>
    );
};

/* ---------- Пошук ---------- */
const SearchDrawer = ({ room, scene, setEditId, focusToken, patchRoom, tr }) => {
    const [q, setQ] = useState('');
    const needle = q.trim().toLowerCase();
    const has = (s) => s.toLowerCase().includes(needle);
    const tokens = needle ? scene.tokens.filter(t => has(t.name || (room.actors.find(a => a.id === t.actorId) || {}).name || '')) : [];
    const actors = needle ? room.actors.filter(a => has(a.name)) : [];
    const scenes = needle ? room.scenes.filter(s => has(s.name)) : [];
    const atts = needle ? room.attachments.filter(a => has(a.title)) : [];
    const none = needle && !tokens.length && !actors.length && !scenes.length && !atts.length;
    return (
        <div>
            <h4>{tr('search', 'Search')}</h4>
            <input className="rm-input" autoFocus placeholder={tr('searchPlaceholder', 'Search tokens, creatures, scenes, links…')} value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="rm-actor-list">
                {none && <div className="rm-empty">{tr('nothingFound', 'Nothing found')}</div>}
                {tokens.map(t => <button key={t.id} className="rm-result" onClick={() => focusToken(t)}>📍 {t.name || (room.actors.find(a => a.id === t.actorId) || {}).name}<small>{tr('onMap', 'on map')}</small></button>)}
                {actors.map(a => <button key={a.id} className="rm-result" onClick={() => setEditId(a.id)}>🧙 {a.name}<small>{a.hp}/{a.maxHp} HP</small></button>)}
                {scenes.map(s => <button key={s.id} className="rm-result" onClick={() => patchRoom({ sceneId: s.id })}>🗺️ {s.name}<small>{tr('scene', 'Scene')}</small></button>)}
                {atts.map(a => <a key={a.id} className="rm-result" href={a.url} target="_blank" rel="noopener noreferrer">🔗 {a.title}<small>{tr('link', 'link')}</small></a>)}
            </div>
        </div>
    );
};

/* ---------- Налаштування кімнати ---------- */
const SettingsDrawer = ({ room, patchRoom, setRoom, roomId, tr, notify }) => {
    const fileRef = useRef(null);
    const exportRoom = () => {
        const blob = new Blob([JSON.stringify(room)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${room.name || 'room'}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    };
    const importRoom = (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
            try {
                const data = JSON.parse(rd.result);
                if (!data.scenes || !data.actors) throw new Error('bad');
                setRoom(initialRoomFrom(data));
                notify(tr('imported', 'Room imported'));
            } catch (err) { notify(tr('importError', 'Invalid room file')); }
        };
        rd.readAsText(f);
    };
    const reset = () => {
        if (!window.confirm(tr('resetConfirm', 'Delete everything in this room?'))) return;
        setRoom(initialRoom(room.name));
    };
    return (
        <div className="rm-cols">
            <div className="rm-col">
                <h4>{tr('roomSettings', 'Room settings')}</h4>
                <Field label={tr('roomName', 'Room name')}>
                    <input className="rm-input" value={room.name} onChange={(e) => patchRoom({ name: e.target.value })} />
                </Field>
                <div className="rm-row">
                    <Field label={tr('cellDistance', 'Cell = ')}>
                        <NumberInput value={room.cellDist} min={1} onChange={(v) => patchRoom({ cellDist: Math.max(1, v) })} />
                    </Field>
                    <Field label={tr('unit', 'Unit')}>
                        <select className="rm-input" value={room.unit} onChange={(e) => patchRoom({ unit: e.target.value })}>
                            <option value="ft">ft</option><option value="m">m</option>
                        </select>
                    </Field>
                </div>
                <div className="rm-hint">{tr('roomId', 'Room ID')}: {roomId}</div>
            </div>
            <div className="rm-col">
                <h4>{tr('data', 'Data')}</h4>
                <div className="rm-row">
                    <button className="rm-btn" onClick={exportRoom}>{tr('export', 'Export')}</button>
                    <button className="rm-btn" onClick={() => fileRef.current.click()}>{tr('import', 'Import')}</button>
                    <input ref={fileRef} type="file" accept="application/json" hidden onChange={importRoom} />
                    <button className="rm-btn danger" onClick={reset}>{I.trash} {tr('resetRoom', 'Reset room')}</button>
                </div>
                <div className="rm-hint">{tr('storageHint', 'The room is stored in this browser. Export it to back up or move to another device.')}</div>
            </div>
        </div>
    );
};

// Імпорт: доповнюємо відсутні поля значеннями за замовчуванням
const initialRoomFrom = (data) => ({ ...initialRoom(data.name), ...data });

/* =====================================================================
   РЕДАКТОР ГРАВЦЯ / СТВОРІННЯ (DM)
   ===================================================================== */
const ActorEditor = ({ actor, onPatch, onClose, onRemove, onAddToken, hasToken, tr, notify }) => {
    const [delta, setDelta] = useState('');
    const [fx, setFx] = useState({ name: '', rounds: '', kind: 'debuff' });

    const patch = (p) => onPatch(actor.id, p);
    const dmg = (n) => patch((a) => damageActor(a, n));
    const heal = (n) => patch((a) => healActor(a, n));
    const toggleCond = (id) => patch((a) => ({
        conditions: a.conditions.includes(id) ? a.conditions.filter(c => c !== id) : [...a.conditions, id]
    }));
    const addEffect = (e) => patch((a) => ({ effects: [...a.effects, { id: uid(), name: e.name, rounds: e.rounds, kind: e.kind }] }));
    const delta0 = Math.max(0, parseInt(delta, 10) || 0);
    const hpPct = clamp(actor.hp / Math.max(1, actor.maxHp), 0, 1);
    const saves = actor.deathSaves || { s: 0, f: 0 };
    const setSave = (key, idx) => patch({ deathSaves: { ...saves, [key]: saves[key] === idx + 1 ? idx : idx + 1 } });

    return (
        <div className="rm-editor" role="dialog" aria-label={actor.name}>
            <div className="rm-editor-head">
                <Avatar actor={actor} size={46} />
                <input className="rm-input rm-editor-name" value={actor.name} onChange={(e) => patch({ name: e.target.value })} />
                <button className="rm-x" onClick={onClose} aria-label="Close">×</button>
            </div>

            <div className="rm-editor-body">
                {/* HP */}
                <section className="rm-sec">
                    <h5>{tr('hitPoints', 'Hit points')}</h5>
                    <div className="rm-hp-line">
                        <div className="rm-hp-bar"><i style={{ width: `${hpPct * 100}%`, background: hpColor(hpPct) }} /></div>
                        <span>{actor.hp} / {actor.maxHp}{actor.tempHp > 0 ? ` (+${actor.tempHp})` : ''}</span>
                    </div>
                    <div className="rm-row">
                        <Field label={tr('current', 'Current')}><NumberInput value={actor.hp} min={0} onChange={(v) => patch({ hp: clamp(v, 0, actor.maxHp) })} /></Field>
                        <Field label={tr('max', 'Max')}><NumberInput value={actor.maxHp} min={1} onChange={(v) => patch({ maxHp: Math.max(1, v), hp: Math.min(actor.hp, Math.max(1, v)) })} /></Field>
                        <Field label={tr('temp', 'Temp')}><NumberInput value={actor.tempHp} min={0} onChange={(v) => patch({ tempHp: Math.max(0, v) })} /></Field>
                        <Field label="AC"><NumberInput value={actor.ac} min={0} onChange={(v) => patch({ ac: Math.max(0, v) })} /></Field>
                    </div>
                    <div className="rm-row">
                        {[-10, -5, -1].map(n => <button key={n} className="rm-btn danger" onClick={() => dmg(-n)}>{n}</button>)}
                        <input className="rm-input sm" type="number" min="0" placeholder="0" value={delta} onChange={(e) => setDelta(e.target.value)} />
                        <button className="rm-btn danger" onClick={() => { dmg(delta0); setDelta(''); }}>{tr('damage', 'Damage')}</button>
                        <button className="rm-btn good" onClick={() => { heal(delta0); setDelta(''); }}>{tr('heal', 'Heal')}</button>
                        {[1, 5, 10].map(n => <button key={n} className="rm-btn good" onClick={() => heal(n)}>+{n}</button>)}
                    </div>
                    <div className="rm-row">
                        <button className="rm-btn" onClick={() => patch({ hp: actor.maxHp, deathSaves: { s: 0, f: 0 } })}>{tr('fullHeal', 'Full heal')}</button>
                        <button className="rm-btn" onClick={() => patch({ hp: 0 })}>{tr('setZero', 'Drop to 0')}</button>
                    </div>
                    {actor.hp === 0 && (
                        <div className="rm-saves">
                            <b>{tr('deathSaves', 'Death saves')}</b>
                            <span>✔ {[0, 1, 2].map(i => <button key={i} className={`rm-pip ok ${saves.s > i ? 'on' : ''}`} onClick={() => setSave('s', i)} aria-label="success" />)}</span>
                            <span>✖ {[0, 1, 2].map(i => <button key={i} className={`rm-pip bad ${saves.f > i ? 'on' : ''}`} onClick={() => setSave('f', i)} aria-label="failure" />)}</span>
                            {saves.s >= 3 && <em className="ok">{tr('stable', 'Stable')}</em>}
                            {saves.f >= 3 && <em className="bad">{tr('dead', 'Dead')}</em>}
                        </div>
                    )}
                </section>

                {/* Ініціатива */}
                <section className="rm-sec">
                    <h5>{tr('initiative', 'Initiative')}</h5>
                    <div className="rm-row">
                        <Field label={tr('bonus', 'Bonus')}><NumberInput value={actor.initBonus} onChange={(v) => patch({ initBonus: v })} /></Field>
                        <Field label={tr('result', 'Result')}>
                            <input className="rm-input" type="number" value={actor.init ?? ''} placeholder="—" onChange={(e) => patch({ init: e.target.value === '' ? null : Number(e.target.value) })} />
                        </Field>
                        <button className="rm-btn" onClick={() => { const r = d20(); patch({ init: r + actor.initBonus }); notify(`${actor.name}: d20 (${r}) ${fmt(actor.initBonus)} = ${r + actor.initBonus}`); }}>{I.dice} {tr('roll', 'Roll')}</button>
                        {actor.kind === 'player' && (
                            <label className="rm-check"><input type="checkbox" checked={actor.inspiration} onChange={(e) => patch({ inspiration: e.target.checked })} /> {tr('inspiration', 'Inspiration')}</label>
                        )}
                    </div>
                </section>

                {/* Стани */}
                <section className="rm-sec">
                    <h5>{tr('conditions', 'Conditions')}</h5>
                    <div className="rm-chips">
                        {CONDITIONS.map(c => (
                            <button key={c.id} className={`rm-chip ${actor.conditions.includes(c.id) ? 'on' : ''}`} title={c.rule} onClick={() => toggleCond(c.id)}>
                                <span>{c.icon}</span>{tr(`cond_${c.id}`, c.en)}
                            </button>
                        ))}
                    </div>
                    <div className="rm-field">
                        <span>{tr('exhaustion', 'Exhaustion')}: {actor.exhaustion}</span>
                        <div className="rm-row">
                            {[0, 1, 2, 3, 4, 5, 6].map(n => (
                                <button key={n} className={`rm-btn sq ${actor.exhaustion === n ? 'on' : ''}`} onClick={() => patch({ exhaustion: n })}>{n}</button>
                            ))}
                        </div>
                        <div className="rm-hint">{EXHAUSTION_RULES[actor.exhaustion]}</div>
                    </div>
                </section>

                {/* Ефекти (баффи / дебафи) */}
                <section className="rm-sec">
                    <h5>{tr('effects', 'Effects (buffs and debuffs)')}</h5>
                    <div className="rm-effects">
                        {actor.effects.length === 0 && <div className="rm-empty">{tr('noEffects', 'No active effects')}</div>}
                        {actor.effects.map(e => (
                            <div key={e.id} className={`rm-effect ${e.kind}`}>
                                <span>{e.kind === 'buff' ? '✨' : '☠️'} {e.name}</span>
                                <small>{e.rounds == null ? tr('indefinite', 'until removed') : `${e.rounds} ${tr('rounds', 'rounds')}`}</small>
                                <button className="rm-icon-btn" onClick={() => patch((a) => ({ effects: a.effects.map(x => x.id === e.id && x.rounds != null ? { ...x, rounds: Math.max(0, x.rounds - 1) } : x).filter(x => x.rounds == null || x.rounds > 0) }))} title="−1">{I.minus}</button>
                                <button className="rm-icon-btn danger" onClick={() => patch((a) => ({ effects: a.effects.filter(x => x.id !== e.id) }))}>{I.trash}</button>
                            </div>
                        ))}
                    </div>
                    <div className="rm-chips">
                        {EFFECT_PRESETS.map(p => (
                            <button key={p.name} className={`rm-chip ${p.kind}`} onClick={() => addEffect(p)}>{p.kind === 'buff' ? '✨' : '☠️'} {p.name}</button>
                        ))}
                    </div>
                    <div className="rm-row">
                        <input className="rm-input" placeholder={tr('effectName', 'Custom effect')} value={fx.name} onChange={(e) => setFx({ ...fx, name: e.target.value })} />
                        <input className="rm-input sm" type="number" min="1" placeholder={tr('rounds', 'rounds')} value={fx.rounds} onChange={(e) => setFx({ ...fx, rounds: e.target.value })} />
                        <select className="rm-input sm" value={fx.kind} onChange={(e) => setFx({ ...fx, kind: e.target.value })}>
                            <option value="debuff">{tr('debuff', 'Debuff')}</option><option value="buff">{tr('buff', 'Buff')}</option>
                        </select>
                        <button className="rm-btn primary" onClick={() => { if (fx.name.trim()) { addEffect({ name: fx.name.trim(), rounds: fx.rounds === '' ? null : Math.max(1, Number(fx.rounds)), kind: fx.kind }); setFx({ ...fx, name: '', rounds: '' }); } }}>{I.plus}</button>
                    </div>
                    <div className="rm-hint">{tr('effectsHint', 'Timed effects count down each new round of the initiative tracker.')}</div>
                </section>

                {/* Нотатки DM */}
                <section className="rm-sec">
                    <h5>{tr('dmNotes', 'DM notes')}</h5>
                    <textarea className="rm-input rm-textarea sm" value={actor.notes} onChange={(e) => patch({ notes: e.target.value })} />
                </section>
            </div>

            <div className="rm-editor-foot">
                <button className="rm-btn primary" onClick={() => onAddToken(actor)}>{hasToken ? tr('locate', 'Locate') : tr('addToScene', 'Add to scene')}</button>
                <button className="rm-btn danger" onClick={() => { if (window.confirm(`${tr('remove', 'Remove')} "${actor.name}"?`)) onRemove(actor); }}>{I.trash} {actor.kind === 'player' ? tr('kick', 'Remove from room') : tr('remove', 'Remove')}</button>
            </div>
        </div>
    );
};

/* =====================================================================
   ТРЕКЕР ІНІЦІАТИВИ (права панель)
   ===================================================================== */
const InitiativePanel = ({ list, turnId, round, onStep, onSetInit, onRollNpcs, onReset, onPick, tr }) => (
    <div className="rm-init">
        <div className="rm-init-top">
            <h3>{tr('initiative', 'Initiative')}</h3>
            <span className="rm-round">{tr('round', 'Round')} {round}</span>
        </div>
        <div className="rm-init-list">
            {list.length === 0 && <div className="rm-empty">{tr('noParticipants', 'Place tokens on the map to start')}</div>}
            {list.map(a => (
                <div key={a.id} className={`rm-init-row ${a.id === turnId ? 'turn' : ''} ${a.kind}`}>
                    <button className="rm-init-who" onClick={() => onPick(a)}>
                        <Avatar actor={a} size={28} />
                        <span>{a.name}</span>
                    </button>
                    <input className="rm-init-val" type="number" value={a.init ?? ''} placeholder="—" onChange={(e) => onSetInit(a.id, e.target.value === '' ? null : Number(e.target.value))} aria-label="initiative" />
                </div>
            ))}
        </div>
        <div className="rm-init-ctl">
            <button className="rm-icon-btn" onClick={() => onStep(-1)} title={tr('prevTurn', 'Previous')}>{I.prev}</button>
            <button className="rm-btn primary" onClick={() => onStep(1)}>{tr('nextTurn', 'Next turn')} {I.next}</button>
        </div>
        <div className="rm-init-ctl">
            <button className="rm-btn" onClick={onRollNpcs}>{I.dice} NPC</button>
            <button className="rm-btn" onClick={onReset}>{tr('reset', 'Reset')}</button>
        </div>
    </div>
);

/* =====================================================================
   КІМНАТА
   ===================================================================== */
const Room = () => {
    const { t } = useLanguage();
    const tr = (key, fallback) => {
        const v = t(key);
        return v && v !== key ? v : fallback;
    };

    const { roomId } = useParams();
    const location = useLocation();
    const roomInfo = (location.state && location.state.room) || { id: roomId, name: 'Room' };
    const storageKey = `dnd:v1:room:${roomInfo.id || roomId || 'default'}`;

    const scale = useStageScale();
    const scaleRef = useRef(scale);
    scaleRef.current = scale;

    const [room, setRoom, storageFailed] = useRoomStorage(storageKey, () => initialRoom(roomInfo.name));
    const scene = room.scenes.find(s => s.id === room.sceneId) || room.scenes[0];
    const cell = scene.grid.size;

    // ---- інтерфейс ----
    const [drawer, setDrawer] = useState(null);       // id інструмента | 'settings'
    const [mode, setMode] = useState('select');       // select | measure | fog
    const [fogTool, setFogTool] = useState({ action: 'reveal', brush: 2 });
    const [selId, setSelId] = useState(null);
    const [editId, setEditId] = useState(null);
    const [playerView, setPlayerView] = useState(false);
    const [view, setView] = useState({ x: 0, y: 0, k: 0.6 });
    const [measure, setMeasure] = useState(null);
    const [toast, setToast] = useState('');
    const [copied, setCopied] = useState(false);

    const vpRef = useRef(null);
    const fogRef = useRef(null);
    const dragRef = useRef(null);
    const toastTimer = useRef(null);

    const notify = (msg) => {
        setToast(msg);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(''), 2600);
    };
    useEffect(() => () => clearTimeout(toastTimer.current), []);

    // ---- оновлення стану ----
    const patchRoom = (p) => setRoom(r => ({ ...r, ...p }));
    const patchScene = (p) => setRoom(r => ({
        ...r,
        scenes: r.scenes.map(s => s.id === scene.id ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)
    }));
    const patchToken = (id, p) => patchScene(s => ({ tokens: s.tokens.map(tk => tk.id === id ? { ...tk, ...p } : tk) }));
    const patchActor = (id, p) => setRoom(r => ({
        ...r,
        actors: r.actors.map(a => a.id === id ? { ...a, ...(typeof p === 'function' ? p(a) : p) } : a)
    }));

    const actors = room.actors;
    const actorOf = (tk) => (tk.actorId ? actors.find(a => a.id === tk.actorId) : null);
    const editActor = actors.find(a => a.id === editId) || null;
    const players = actors.filter(a => a.kind === 'player');
    const selected = scene.tokens.find(tk => tk.id === selId) || null;

    // ---- розміри сцени / видимість ----
    const stageW = window.innerWidth / scale;
    const stageH = window.innerHeight / scale;
    const boardW = scene.cols * cell;
    const boardH = scene.rows * cell;

    const fitView = () => {
        const k = clamp(Math.min(stageW / boardW, stageH / boardH) * 0.92, 0.15, 1.5);
        setView({ k, x: (stageW - boardW * k) / 2, y: (stageH - boardH * k) / 2 });
    };
    useEffect(() => { fitView(); setSelId(null); setMeasure(null); /* eslint-disable-next-line */ }, [scene.id]);

    const fitMap = () => {
        if (!scene.map) return;
        patchScene({ map: { ...scene.map, scale: Math.max(boardW / scene.map.w, boardH / scene.map.h), x: 0, y: 0 } });
    };

    // Зум колесом навколо курсора
    useEffect(() => {
        const el = vpRef.current;
        if (!el) return undefined;
        const onWheel = (e) => {
            e.preventDefault();
            const r = el.getBoundingClientRect();
            const s = scaleRef.current;
            const cx = (e.clientX - r.left) / s;
            const cy = (e.clientY - r.top) / s;
            setView(v => {
                const k = clamp(v.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.15, 3);
                const f = k / v.k;
                return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
            });
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, []);

    const zoomBy = (f) => setView(v => {
        const k = clamp(v.k * f, 0.15, 3);
        const cx = stageW / 2, cy = stageH / 2;
        return { k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) };
    });

    // ---- координати вказівника ----
    const toStage = (e) => {
        const r = vpRef.current.getBoundingClientRect();
        return { x: (e.clientX - r.left) / scaleRef.current, y: (e.clientY - r.top) / scaleRef.current };
    };
    const toCell = (e) => {
        const p = toStage(e);
        return { x: (p.x - view.x) / view.k / cell, y: (p.y - view.y) / view.k / cell };
    };

    // ---- токени ----
    const findFreeSpot = (size) => {
        const cx = Math.round((stageW / 2 - view.x) / view.k / cell - size / 2);
        const cy = Math.round((stageH / 2 - view.y) / view.k / cell - size / 2);
        const taken = (x, y) => scene.tokens.some(tk => tk.x === x && tk.y === y);
        for (let i = 0; i < 40; i++) {
            const x = clamp(cx + (i % 6), 0, Math.max(0, scene.cols - size));
            const y = clamp(cy + Math.floor(i / 6), 0, Math.max(0, scene.rows - size));
            if (!taken(x, y)) return { x, y };
        }
        return { x: cx, y: cy };
    };

    const addToken = (o) => {
        const size = o.size || 1;
        const { x, y } = findFreeSpot(size);
        const tk = { id: uid(), actorId: null, name: '', img: null, icon: null, size, rot: 0, locked: false, hidden: false, x, y, ...o };
        patchScene(s => ({ tokens: [...s.tokens, tk] }));
        setSelId(tk.id);
    };

    const focusToken = (tk) => {
        setSelId(tk.id);
        const px = (tk.x + tk.size / 2) * cell;
        const py = (tk.y + tk.size / 2) * cell;
        setView(v => ({ ...v, x: stageW / 2 - px * v.k, y: stageH / 2 - py * v.k }));
    };

    const addActor = (data, withToken) => {
        // нумеруємо однакових монстрів: Goblin 1, Goblin 2…
        let name = data.name;
        if (withToken) {
            const same = actors.filter(a => a.name === data.name || a.name.startsWith(`${data.name} `)).length;
            if (same > 0) name = `${data.name} ${same + 1}`;
        }
        const actor = makeActor({ ...data, name });
        setRoom(r => ({ ...r, actors: [...r.actors, actor] }));
        if (withToken) {
            const size = /ogre|giant|dragon/i.test(data.name) ? 2 : 1;
            const { x, y } = findFreeSpot(size);
            const tk = { id: uid(), actorId: actor.id, name: '', img: null, icon: null, size, rot: 0, locked: false, hidden: false, x, y };
            patchScene(s => ({ tokens: [...s.tokens, tk] }));
            setSelId(tk.id);
        }
        return actor;
    };

    const removeActor = (a) => {
        setRoom(r => ({
            ...r,
            actors: r.actors.filter(x => x.id !== a.id),
            scenes: r.scenes.map(s => ({ ...s, tokens: s.tokens.filter(tk => tk.actorId !== a.id) }))
        }));
        setEditId(null);
    };

    const removeToken = (id) => {
        patchScene(s => ({ tokens: s.tokens.filter(tk => tk.id !== id) }));
        setSelId(null);
    };

    const duplicateToken = (tk) => {
        const a = actorOf(tk);
        let actorId = null;
        if (a) {
            const copy = makeActor({ ...a, id: uid(), kind: 'npc', name: `${a.name.replace(/ \d+$/, '')} ${actors.filter(x => x.name.startsWith(a.name.replace(/ \d+$/, ''))).length + 1}`, conditions: [...a.conditions], effects: a.effects.map(e => ({ ...e, id: uid() })), init: null });
            actorId = copy.id;
            setRoom(r => ({ ...r, actors: [...r.actors, copy] }));
        }
        const { x, y } = findFreeSpot(tk.size);
        const nt = { ...tk, id: uid(), actorId, x, y };
        patchScene(s => ({ tokens: [...s.tokens, nt] }));
        setSelId(nt.id);
    };

    const addActorToken = (actor) => {
        const tk = scene.tokens.find(t2 => t2.actorId === actor.id);
        if (tk) { focusToken(tk); return; }
        addToken({ actorId: actor.id });
    };

    // ---- ініціатива ----
    const participants = actors
        .filter(a => scene.tokens.some(tk => tk.actorId === a.id))
        .sort((a, b) => (b.init ?? -999) - (a.init ?? -999) || a.name.localeCompare(b.name));

    const tickEffects = (a) => ({
        ...a,
        effects: a.effects
            .map(e => (e.rounds == null ? e : { ...e, rounds: e.rounds - 1 }))
            .filter(e => e.rounds == null || e.rounds > 0)
    });

    const stepTurn = (dir) => {
        if (!participants.length) return;
        const idx = participants.findIndex(a => a.id === room.initiative.turnId);
        let next = idx === -1 ? 0 : idx + dir;
        let round = room.initiative.round;
        let wrapped = false;
        if (next >= participants.length) { next = 0; round += 1; wrapped = true; }
        if (next < 0) { next = participants.length - 1; round = Math.max(1, round - 1); }
        const who = participants[next];
        setRoom(r => ({
            ...r,
            initiative: { round, turnId: who.id },
            actors: wrapped ? r.actors.map(tickEffects) : r.actors
        }));
        const tk = scene.tokens.find(x => x.actorId === who.id);
        if (tk) setSelId(tk.id);
        notify(`${tr('turn', 'Turn')}: ${who.name}${wrapped ? ` · ${tr('round', 'Round')} ${round}` : ''}`);
    };

    const rollNpcs = () => setRoom(r => ({
        ...r,
        actors: r.actors.map(a => (a.kind === 'npc' && participants.some(p => p.id === a.id)) ? { ...a, init: d20() + a.initBonus } : a)
    }));

    const resetInitiative = () => setRoom(r => ({
        ...r,
        initiative: { round: 1, turnId: null },
        actors: r.actors.map(a => ({ ...a, init: null }))
    }));

    // ---- вказівник на полотні ----
    const startPan = (e) => {
        dragRef.current = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    };

    const paintFog = (e, last) => {
        const c = toCell(e);
        const cx = Math.floor(c.x), cy = Math.floor(c.y);
        const key = `${cx},${cy}`;
        if (last && last.key === key) return last;
        const b = fogTool.brush;
        const from = -Math.floor((b - 1) / 2);
        patchScene(s => {
            const rev = { ...s.fog.revealed };
            for (let dx = 0; dx < b; dx++) {
                for (let dy = 0; dy < b; dy++) {
                    const x = cx + from + dx, y = cy + from + dy;
                    if (x < 0 || y < 0 || x >= s.cols || y >= s.rows) continue;
                    if (fogTool.action === 'reveal') rev[`${x},${y}`] = 1; else delete rev[`${x},${y}`];
                }
            }
            return { fog: { ...s.fog, revealed: rev } };
        });
        return { key };
    };

    const onVpDown = (e) => {
        if (e.target.closest('.rm-token')) return;
        vpRef.current.setPointerCapture(e.pointerId);
        if (e.button === 1 || e.button === 2) { startPan(e); return; }
        if (e.button !== 0) return;
        if (mode === 'select') { setSelId(null); startPan(e); return; }
        if (mode === 'measure') {
            const c = toCell(e);
            const a = scene.grid.snap ? { x: Math.floor(c.x) + 0.5, y: Math.floor(c.y) + 0.5 } : c;
            dragRef.current = { type: 'measure' };
            setMeasure({ a, b: a });
            return;
        }
        if (mode === 'fog' && scene.fog.enabled) {
            dragRef.current = { type: 'fog', last: paintFog(e, null) };
        }
    };

    const onTokenDown = (e, tk) => {
        if (e.button !== 0 || mode !== 'select') return;
        e.stopPropagation();
        setSelId(tk.id);
        if (tk.locked) return;
        vpRef.current.setPointerCapture(e.pointerId);
        const c = toCell(e);
        dragRef.current = { type: 'token', id: tk.id, ox: c.x - tk.x, oy: c.y - tk.y, moved: false, size: tk.size };
    };

    const onVpMove = (e) => {
        const d = dragRef.current;
        if (!d) return;
        if (d.type === 'pan') {
            const s = scaleRef.current;
            setView(v => ({ ...v, x: d.vx + (e.clientX - d.sx) / s, y: d.vy + (e.clientY - d.sy) / s }));
        } else if (d.type === 'token') {
            const c = toCell(e);
            d.moved = true;
            patchToken(d.id, { x: c.x - d.ox, y: c.y - d.oy });
        } else if (d.type === 'fog') {
            d.last = paintFog(e, d.last);
        } else if (d.type === 'measure') {
            const c = toCell(e);
            const b = scene.grid.snap ? { x: Math.floor(c.x) + 0.5, y: Math.floor(c.y) + 0.5 } : c;
            setMeasure(m => (m ? { ...m, b } : m));
        }
    };

    const onVpUp = (e) => {
        const d = dragRef.current;
        dragRef.current = null;
        try { vpRef.current.releasePointerCapture(e.pointerId); } catch (err) { /* уже відпущено */ }
        if (d && d.type === 'token' && d.moved) {
            const tk = scene.tokens.find(x => x.id === d.id);
            if (tk) {
                const snap = scene.grid.snap && !e.altKey;
                const nx = snap ? Math.round(tk.x) : tk.x;
                const ny = snap ? Math.round(tk.y) : tk.y;
                patchToken(d.id, { x: clamp(nx, -2, scene.cols - tk.size + 2), y: clamp(ny, -2, scene.rows - tk.size + 2) });
            }
        }
    };

    // ---- клавіатура ----
    useEffect(() => {
        const onKey = (e) => {
            const tag = (document.activeElement && document.activeElement.tagName) || '';
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
            if (e.key === 'Escape') { setSelId(null); setDrawer(null); setEditId(null); setMode('select'); setMeasure(null); return; }
            if (e.key === 'v' || e.key === 'V') { setMode('select'); setMeasure(null); return; }
            if (e.key === 'm' || e.key === 'M') { setMode('measure'); return; }
            if (!selId) return;
            const tk = scene.tokens.find(x => x.id === selId);
            if (!tk) return;
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (!tk.locked) removeToken(tk.id); return; }
            const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (step && !tk.locked) { e.preventDefault(); patchToken(tk.id, { x: tk.x + step[0], y: tk.y + step[1] }); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    // ---- туман війни: малюємо на canvas ----
    useEffect(() => {
        const c = fogRef.current;
        if (!c) return;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.fillStyle = playerView ? 'rgba(6,3,1,0.98)' : 'rgba(6,3,1,0.62)';
        ctx.fillRect(0, 0, c.width, c.height);
        Object.keys(scene.fog.revealed).forEach(k => {
            const [cx, cy] = k.split(',').map(Number);
            ctx.clearRect(cx * cell, cy * cell, cell, cell);
        });
    }, [scene.fog.enabled, scene.fog.revealed, cell, scene.cols, scene.rows, playerView]);

    const copyInvite = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch (e) { /* буфер обміну недоступний */ }
    };

    // ---- токени для відображення ----
    const isRevealed = (tk) => {
        if (!scene.fog.enabled) return true;
        return !!scene.fog.revealed[`${Math.floor(tk.x + tk.size / 2)},${Math.floor(tk.y + tk.size / 2)}`];
    };
    const visibleTokens = scene.tokens.filter(tk => !playerView || (!tk.hidden && isRevealed(tk)));

    // ---- вимірювання ----
    let measureInfo = null;
    if (measure) {
        const dx = Math.abs(measure.b.x - measure.a.x);
        const dy = Math.abs(measure.b.y - measure.a.y);
        const cells = Math.max(Math.round(dx), Math.round(dy));
        measureInfo = { cells, label: `${cells * room.cellDist} ${room.unit}` };
    }

    const currentTool = TOOLS.find(x => x.id === drawer);
    const drawerTitle = drawer === 'settings' ? tr('roomSettings', 'Room settings') : (currentTool ? tr(`tool_${currentTool.id}`, currentTool.label) : '');

    const toggleDrawer = (id) => setDrawer(prev => (prev === id ? null : id));

    // Меню виділеного токена (над ним)
    let menuStyle = null;
    if (selected && mode === 'select') {
        const mx = view.x + (selected.x + selected.size / 2) * cell * view.k;
        const my = view.y + selected.y * cell * view.k - 10;
        menuStyle = { left: clamp(mx, 190, stageW - 190), top: clamp(my, 80, stageH - 200) };
    }
    const selActor = selected ? actorOf(selected) : null;

    const vpCursor = mode === 'measure' || mode === 'fog' ? 'crosshair' : 'grab';

    return (
        <div className="rm-page">
            <div className="rm-stage" style={{ '--s': scale }}>

                {/* ===== Полотно (сітка замість фото) ===== */}
                <div
                    ref={vpRef}
                    className="rm-viewport"
                    style={{
                        cursor: vpCursor,
                        backgroundSize: `${cell * view.k}px ${cell * view.k}px`,
                        backgroundPosition: `${view.x}px ${view.y}px`
                    }}
                    onPointerDown={onVpDown}
                    onPointerMove={onVpMove}
                    onPointerUp={onVpUp}
                    onPointerCancel={onVpUp}
                    onContextMenu={(e) => e.preventDefault()}
                >
                    <div className="rm-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
                        <div className="rm-board" style={{ width: boardW, height: boardH }}>
                            {scene.map && (
                                <img
                                    className="rm-map" alt="" draggable={false} src={scene.map.src}
                                    style={{
                                        left: scene.map.x * cell, top: scene.map.y * cell,
                                        width: scene.map.w * scene.map.scale, opacity: scene.map.opacity
                                    }}
                                />
                            )}
                            {scene.grid.show && (
                                <div
                                    className="rm-grid"
                                    style={{
                                        opacity: scene.grid.opacity,
                                        backgroundSize: `${cell}px ${cell}px`,
                                        backgroundImage: `linear-gradient(to right, ${scene.grid.color} 1px, transparent 1px), linear-gradient(to bottom, ${scene.grid.color} 1px, transparent 1px)`
                                    }}
                                />
                            )}
                            {scene.fog.enabled && (
                                <canvas ref={fogRef} className="rm-fog" width={boardW} height={boardH} />
                            )}
                        </div>

                        {visibleTokens.map(tk => {
                            const a = actorOf(tk);
                            const name = a ? a.name : tk.name;
                            const img = a ? a.img : tk.img;
                            const icon = a ? a.icon : (tk.icon || '❔');
                            const px = tk.size * cell;
                            const pct = a ? clamp(a.hp / Math.max(1, a.maxHp), 0, 1) : null;
                            const conds = a ? a.conditions : [];
                            const fxCount = a ? a.effects.length : 0;
                            const kind = a ? a.kind : 'prop';
                            return (
                                <div
                                    key={tk.id}
                                    className={`rm-token ${kind} ${selId === tk.id ? 'sel' : ''} ${tk.hidden ? 'hidden' : ''} ${tk.locked ? 'locked' : ''} ${a && a.hp === 0 ? 'down' : ''}`}
                                    style={{ left: tk.x * cell, top: tk.y * cell, width: px, height: px }}
                                    onPointerDown={(e) => onTokenDown(e, tk)}
                                    onDoubleClick={() => a && setEditId(a.id)}
                                >
                                    <div className="rm-token-body" style={{ transform: `rotate(${tk.rot || 0}deg)`, backgroundImage: img ? `url(${img})` : undefined }}>
                                        {!img && <span style={{ fontSize: px * 0.52 }}>{icon}</span>}
                                    </div>
                                    {pct !== null && <div className="rm-token-hp"><i style={{ width: `${pct * 100}%`, background: hpColor(pct) }} /></div>}
                                    {(conds.length > 0 || fxCount > 0) && (
                                        <div className="rm-token-conds" style={{ fontSize: Math.max(11, px * 0.2) }}>
                                            {conds.slice(0, 3).map(c => <span key={c}>{(CONDITIONS.find(x => x.id === c) || {}).icon}</span>)}
                                            {conds.length > 3 && <span>+{conds.length - 3}</span>}
                                            {fxCount > 0 && <span>✨</span>}
                                        </div>
                                    )}
                                    <div className="rm-token-name" style={{ fontSize: Math.max(12, cell * 0.2) }}>{name}</div>
                                </div>
                            );
                        })}

                        {measure && (
                            <svg className="rm-measure" width={boardW} height={boardH}>
                                <line x1={measure.a.x * cell} y1={measure.a.y * cell} x2={measure.b.x * cell} y2={measure.b.y * cell} strokeWidth={3 / view.k} />
                                <circle cx={measure.a.x * cell} cy={measure.a.y * cell} r={6 / view.k} />
                                <circle cx={measure.b.x * cell} cy={measure.b.y * cell} r={6 / view.k} />
                                <text x={(measure.a.x + measure.b.x) / 2 * cell} y={(measure.a.y + measure.b.y) / 2 * cell - 12 / view.k} fontSize={22 / view.k} textAnchor="middle">{measureInfo.label}</text>
                            </svg>
                        )}
                    </div>
                </div>

                {/* ===== Return To Site ===== */}
                <div className="rm-sign-wrap">
                    <span className="rm-sign-pole" />
                    <Link to="/profile" className="rm-sign">
                        {tr('returnToSite', 'Return To Site')}
                    </Link>
                </div>

                {/* ===== Верхня панель режимів ===== */}
                <div className="rm-modebar" role="toolbar" aria-label="Canvas tools">
                    <button className={`rm-mode ${mode === 'select' ? 'on' : ''}`} onClick={() => { setMode('select'); setMeasure(null); }} title={`${tr('select', 'Select')} (V)`}>{I.cursor}</button>
                    <button className={`rm-mode ${mode === 'measure' ? 'on' : ''}`} onClick={() => setMode('measure')} title={`${tr('measure', 'Measure')} (M)`}>{I.ruler}</button>
                    {scene.fog.enabled && (
                        <button className={`rm-mode ${mode === 'fog' ? 'on' : ''}`} onClick={() => setMode('fog')} title={tr('fogPaint', 'Paint fog')}>{I.cloud}</button>
                    )}
                    <span className="rm-sep" />
                    <button className="rm-mode" onClick={() => zoomBy(1 / 1.2)} title="−">{I.minus}</button>
                    <span className="rm-zoom">{Math.round(view.k * 100)}%</span>
                    <button className="rm-mode" onClick={() => zoomBy(1.2)} title="+">{I.plus}</button>
                    <button className="rm-mode" onClick={fitView} title={tr('fit', 'Fit')}>{I.fit}</button>
                    <span className="rm-sep" />
                    <button className={`rm-mode wide ${playerView ? 'on' : ''}`} onClick={() => setPlayerView(v => !v)} aria-pressed={playerView}>
                        {playerView ? I.eye : I.eyeOff} {playerView ? tr('playerView', 'Player view') : tr('dmView', 'DM view')}
                    </button>
                </div>

                {storageFailed && <div className="rm-warning">{tr('storageFull', 'Storage is full — export the room (⚙) to keep your changes')}</div>}
                {toast && <div className="rm-toast" role="status">{toast}</div>}

                {/* ===== Меню виділеного токена ===== */}
                {menuStyle && (
                    <div className="rm-token-menu" style={menuStyle}>
                        <b className="rm-token-menu-name">{selActor ? selActor.name : selected.name}</b>
                        {selActor && <button className="rm-icon-btn" title={tr('edit', 'Edit')} onClick={() => setEditId(selActor.id)}>{I.edit}</button>}
                        <button className="rm-icon-btn" title={selected.hidden ? tr('show', 'Show to players') : tr('hide', 'Hide from players')} onClick={() => patchToken(selected.id, { hidden: !selected.hidden })}>{selected.hidden ? I.eyeOff : I.eye}</button>
                        <button className="rm-icon-btn" title={selected.locked ? tr('unlock', 'Unlock') : tr('lock', 'Lock')} onClick={() => patchToken(selected.id, { locked: !selected.locked })}>{selected.locked ? I.lock : I.unlock}</button>
                        <button className="rm-icon-btn txt" title={tr('size', 'Size')} onClick={() => patchToken(selected.id, { size: SIZE_STEPS[(SIZE_STEPS.indexOf(selected.size) + 1) % SIZE_STEPS.length] })}>{selected.size}×</button>
                        <button className="rm-icon-btn" title={tr('rotate', 'Rotate')} onClick={() => patchToken(selected.id, { rot: ((selected.rot || 0) + 45) % 360 })}>{I.rotate}</button>
                        <button className="rm-icon-btn" title={tr('duplicate', 'Duplicate')} onClick={() => duplicateToken(selected)}>{I.copy}</button>
                        <button className="rm-icon-btn danger" title={tr('delete', 'Delete')} onClick={() => !selected.locked && removeToken(selected.id)}>{I.trash}</button>
                    </div>
                )}

                {/* ===== Редактор гравця ===== */}
                {editActor && (
                    <ActorEditor
                        key={editActor.id}
                        actor={editActor}
                        onPatch={patchActor}
                        onClose={() => setEditId(null)}
                        onRemove={removeActor}
                        onAddToken={addActorToken}
                        hasToken={scene.tokens.some(tk => tk.actorId === editActor.id)}
                        tr={tr}
                        notify={notify}
                    />
                )}

                {/* ===== Ліва панель: гравці (Texture2) ===== */}
                <aside className="rm-players" aria-label={tr('players', 'Players')}>
                    <div className="rm-players-body">
                        <h2 className="rm-players-title">{tr('players', 'Players')}</h2>
                        <div className="rm-players-list">
                            {players.map(p => {
                                const pct = clamp(p.hp / Math.max(1, p.maxHp), 0, 1);
                                return (
                                    <div key={p.id} className="rm-player">
                                        <button
                                            type="button"
                                            className={`rm-avatar ${editId === p.id ? 'on' : ''}`}
                                            style={{ backgroundImage: p.img ? `url(${p.img})` : undefined }}
                                            aria-label={p.name}
                                            onClick={() => setEditId(editId === p.id ? null : p.id)}
                                        >
                                            {!p.img && <span className="rm-avatar-icon">{p.icon}</span>}
                                            <span className="rm-avatar-name">{p.name}</span>
                                        </button>
                                        <div className="rm-pl-hp"><i style={{ width: `${pct * 100}%`, background: hpColor(pct) }} /></div>
                                        {(p.conditions.length > 0 || p.effects.length > 0) && (
                                            <div className="rm-pl-status">
                                                {p.conditions.slice(0, 4).map(c => <span key={c} title={c}>{(CONDITIONS.find(x => x.id === c) || {}).icon}</span>)}
                                                {p.effects.length > 0 && <span>✨</span>}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="rm-players-tabs">
                        <button type="button" className={`rm-tab rm-tab-gear ${drawer === 'settings' ? 'on' : ''}`} onClick={() => toggleDrawer('settings')} title={tr('roomSettings', 'Room settings')} aria-label={tr('roomSettings', 'Room settings')}>
                            <GearIcon />
                        </button>
                        <button type="button" className="rm-tab rm-tab-add" onClick={copyInvite} title={tr('invitePlayer', 'Invite player')} aria-label={tr('invitePlayer', 'Invite player')}>
                            <AddUserIcon />
                            {copied && <span className="rm-copied">{tr('linkCopied', 'Link copied')}</span>}
                        </button>
                    </div>
                </aside>

                {/* ===== Права панель: ініціатива (Texture3) ===== */}
                <aside className="rm-side-right">
                    <div className="rm-side-body">
                        <InitiativePanel
                            list={participants}
                            turnId={room.initiative.turnId}
                            round={room.initiative.round}
                            onStep={stepTurn}
                            onSetInit={(id, v) => patchActor(id, { init: v })}
                            onRollNpcs={rollNpcs}
                            onReset={resetInitiative}
                            onPick={(a) => { const tk = scene.tokens.find(x => x.actorId === a.id); if (tk) focusToken(tk); setEditId(a.id); }}
                            tr={tr}
                        />
                    </div>
                </aside>

                {/* ===== Виїжджаюча панель інструмента ===== */}
                {drawer && (
                    <div className="rm-drawer" role="dialog" aria-label={drawerTitle}>
                        <div className="rm-drawer-head">
                            <h3>{drawerTitle}</h3>
                            <button className="rm-x" onClick={() => setDrawer(null)} aria-label="Close">×</button>
                        </div>
                        <div className="rm-drawer-body">
                            {drawer === 'map' && <MapDrawer scene={scene} assets={room.assets} patchScene={patchScene} tr={tr} notify={notify} fitMap={fitMap} />}
                            {drawer === 'scene' && <SceneDrawer room={room} patchRoom={patchRoom} setRoom={setRoom} tr={tr} notify={notify} />}
                            {drawer === 'props' && <PropsDrawer assets={room.assets} addToken={addToken} tr={tr} />}
                            {drawer === 'characters' && <CharactersDrawer room={room} scene={scene} addActor={addActor} addToken={addToken} setEditId={setEditId} focusToken={focusToken} tr={tr} />}
                            {drawer === 'attachments' && <AttachmentsDrawer room={room} patchRoom={patchRoom} tr={tr} />}
                            {drawer === 'notes' && <NotesDrawer scene={scene} patchScene={patchScene} tr={tr} />}
                            {drawer === 'assets' && <AssetsDrawer room={room} patchRoom={patchRoom} patchScene={patchScene} addToken={addToken} tr={tr} notify={notify} />}
                            {drawer === 'fog' && <FogDrawer scene={scene} patchScene={patchScene} fogTool={fogTool} setFogTool={setFogTool} mode={mode} setMode={setMode} tr={tr} />}
                            {drawer === 'search' && <SearchDrawer room={room} scene={scene} setEditId={setEditId} focusToken={focusToken} patchRoom={patchRoom} tr={tr} />}
                            {drawer === 'settings' && <SettingsDrawer room={room} patchRoom={patchRoom} setRoom={setRoom} roomId={roomInfo.id || roomId} tr={tr} notify={notify} />}
                        </div>
                    </div>
                )}

                {/* ===== Нижня панель з інструментами (Texture1) ===== */}
                <div className="rm-dock">
                    <div className="rm-dock-body">
                        <h3 className="rm-dock-title">{scene.name}<small>{room.name}</small></h3>
                    </div>

                    <div className="rm-toolbar" role="toolbar">
                        {TOOLS.map(tool => (
                            <button
                                key={tool.id}
                                type="button"
                                className={`rm-tool ${drawer === tool.id ? 'active' : ''}`}
                                aria-pressed={drawer === tool.id}
                                onClick={() => toggleDrawer(tool.id)}
                            >
                                {ICONS[tool.id]}
                                <span className="rm-tip">{tr(`tool_${tool.id}`, tool.label)}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Room;
