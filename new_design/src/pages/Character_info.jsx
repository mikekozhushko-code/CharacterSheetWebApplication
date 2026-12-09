import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import spellsDataEn from '../data/spells.json';
import spellsDataUk from '../data/spells-ukr.json';
import '../styles/Character_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import spellsData from '../data/spells.json';
import { useLanguage } from '../context/LanguageContext'; 

const IconSword = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>;
const IconClock = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>;
const IconTarget = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>;
const IconSkull = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6 0" /><path d="M10 22l4 0" /><path d="M12 2v4" /><circle cx="12" cy="12" r="8" /><path d="M9.5 12a.5 .5 0 1 0 0 -1a.5 .5 0 0 0 0 1" /><path d="M14.5 12a.5 .5 0 1 0 0 -1a.5 .5 0 0 0 0 1" /></svg>;
const IconChevronDown = ({ rotated }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: rotated ? 'rotate(180deg)' : 'rotate(0deg)', transition: '0.3s' }}><polyline points="6 9 12 15 18 9"></polyline></svg>;

// --- HELPERS ---
const capitalize = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
const getModifier = (score) => Math.floor((score - 10) / 2);

const getSpellStats = (spell) => {
    const desc = spell.description || "";
    let statText = "-";
    let typeClass = "";
    const healRegex = /(?:regains|restores|regain|restore).*?(\d+d\d+(?:\s?\+\s?\d+)?)/i;
    const healMatch = desc.match(healRegex);
    if (healMatch) {
        statText = `${healMatch[1]} Heal`;
        typeClass = "stat-heal";
    } else {
        const damageRegex = /(\d+d\d+(?:\s?\+\s?\d+)?)\s(\w+)\sdamage/i;
        const damageMatch = desc.match(damageRegex);
        if (damageMatch) {
            statText = `${damageMatch[1]} ${capitalize(damageMatch[2])}`;
            typeClass = "stat-dmg";
        } else {
            const genericDice = /(\d+d\d+)/;
            const genericMatch = desc.match(genericDice);
            if (genericMatch) statText = genericMatch[1];
        }
    }
    return { value: statText, className: typeClass };
};

// --- MODALS (Передаємо t як пропс) ---
const StatModal = ({ isOpen, onClose, stat, onSave, t }) => {
    const [localVal, setLocalVal] = useState(stat?.val || 10);
    const [localSave, setLocalSave] = useState(stat?.save || 0);
    useEffect(() => { if(stat) { setLocalVal(stat.val); setLocalSave(stat.save); } }, [stat]);
    if (!isOpen || !stat) return null;
    const modifier = getModifier(localVal);
    const displayMod = modifier >= 0 ? `+${modifier}` : modifier;
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header"><h3>{t(stat.name)} <span style={{color:'#ffc400'}}>{displayMod}</span></h3><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="modal-body">
                    <div className="modal-field"><label>{t('score')}</label><input type="number" className="modal-input" value={localVal} onChange={(e) => setLocalVal(e.target.value)} /></div>
                    <div className="modal-field"><label>{t('saveBonus')}</label><input type="text" className="modal-input" value={localSave} onChange={(e) => setLocalSave(e.target.value)} /></div>
                </div>
                <div className="modal-footer"><button className="save-btn" onClick={() => { onSave({ ...stat, val: parseInt(localVal), mod: displayMod, save: localSave }); onClose(); }}>{t('save')}</button></div>
            </div>
        </div>
    );
};

const HPCalculatorModal = ({ isOpen, onClose, currentHP, maxHP, onSave, t }) => {
    const [inputVal, setInputVal] = useState('');
    const [localMax, setLocalMax] = useState(maxHP);
    const [hitDie, setHitDie] = useState('1d8');
    const [showSettings, setShowSettings] = useState(false);
    useEffect(() => { setLocalMax(maxHP); setInputVal(''); setShowSettings(false); }, [isOpen, maxHP]);
    if (!isOpen) return null;
    const applyChange = (type) => {
        const val = parseInt(inputVal) || 0;
        let newHP = currentHP;
        if (type === 'heal') newHP = Math.min(currentHP + val, localMax);
        if (type === 'dmg') newHP = Math.max(currentHP - val, 0);
        if (type === 'temp') newHP = currentHP + val;
        onSave(newHP, localMax); onClose();
    };
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content calculator-theme" onClick={e => e.stopPropagation()}>
                <div className="calc-header"><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="calc-main-display"><span style={{color:'#e57373'}}>♥</span> <span className="calc-val-accent">{currentHP}</span> / {localMax}</div>
                <div className="calc-input-screen"><span>{inputVal}</span><button className="calc-backspace-btn" onClick={() => setInputVal(prev => prev.slice(0, -1))}>⌫</button></div>
                <div className="calc-grid">{[7,8,9,4,5,6,1,2,3,0].map(n => <button key={n} className="calc-key" onClick={() => setInputVal(p=>p+n)}>{n}</button>)}<div className="calc-key calc-icon-slot" style={{color:'#81c784'}}>🧪</div><div className="calc-key calc-icon-slot" style={{color:'#e57373'}}>🩸</div></div>
                <div className="calc-actions-row"><button className="calc-action-btn btn-temp" onClick={() => applyChange('temp')}>{t('tempHp')}</button><button className="calc-action-btn btn-heal" onClick={() => applyChange('heal')}>{t('heal')}</button><button className="calc-action-btn btn-damage" onClick={() => applyChange('dmg')}>{t('dmg')}</button><button className={`calc-action-btn btn-settings-toggle ${showSettings?'active':''}`} onClick={() => setShowSettings(!showSettings)}>⚙️</button></div>
                <div className={`calc-settings-drawer ${showSettings ? 'open' : ''}`}><div className="calc-settings-grid"><div className="calc-input-group"><span className="calc-label">{t('maxHp')}</span><input type="number" className="calc-settings-input" value={localMax} onChange={(e)=>setLocalMax(parseInt(e.target.value)||0)}/></div><div className="calc-input-group"><span className="calc-label">{t('hitDie')}</span><input type="text" className="calc-settings-input" value={hitDie} onChange={(e)=>setHitDie(e.target.value)}/></div></div></div>
            </div>
        </div>
    );
};

const XPCalculatorModal = ({ isOpen, onClose, xp, maxXp, level, onSave, t }) => { 
    const [inputVal, setInputVal] = useState('');
    const [localXP, setLocalXP] = useState(xp);
    const [localMaxXP, setLocalMaxXP] = useState(maxXp);
    const [localLevel, setLocalLevel] = useState(level);
    const [showSettings, setShowSettings] = useState(false);
    useEffect(() => { setLocalXP(xp); setLocalMaxXP(maxXp); setLocalLevel(level); setInputVal(''); }, [isOpen, xp]);
    if (!isOpen) return null;
    const applyXP = (type) => {
        const val = parseInt(inputVal) || 0;
        let newTotal = localXP;
        if (type === 'add') newTotal += val;
        setLocalXP(newTotal); setInputVal(''); onSave(newTotal, localMaxXP, localLevel);
    };
    const handleLevelUp = () => { onSave(localXP, localMaxXP + 1000, localLevel + 1); onClose(); };
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content calculator-theme" onClick={e => e.stopPropagation()}>
                <div className="calc-header"><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="calc-main-display"><span style={{fontSize:'24px', display:'block', color:'#888'}}>{t('level')} {localLevel}</span><span className="calc-xp-accent">{localXP}</span> / {localMaxXP}</div>
                <div className="calc-input-screen"><span>{inputVal}</span><button className="calc-backspace-btn" onClick={() => setInputVal(p => p.slice(0, -1))}>⌫</button></div>
                <div className="calc-grid">{[7,8,9,4,5,6,1,2,3,0].map(n => <button key={n} className="calc-key" onClick={() => setInputVal(p=>p+n)}>{n}</button>)}<div className="calc-key"></div><div className="calc-key"></div></div>
                <div className="calc-actions-row">{localXP >= localMaxXP ? <button className="calc-action-btn btn-level-up" onClick={handleLevelUp}>{t('levelUp')}</button> : <button className="calc-action-btn btn-add-xp" onClick={() => applyXP('add')}>{t('addXp')}</button>}<button className={`calc-action-btn btn-settings-toggle ${showSettings?'active':''}`} onClick={() => setShowSettings(!showSettings)}>⚙️</button></div>
                <div className={`calc-settings-drawer ${showSettings ? 'open' : ''}`}><div className="calc-settings-grid"><div className="calc-input-group"><span className="calc-label">{t('maxXp')}</span><input type="number" className="calc-settings-input" value={localMaxXP} onChange={(e)=>setLocalMaxXP(parseInt(e.target.value)||0)}/></div></div></div>
            </div>
        </div>
    );
};

const MoneyCalculatorModal = ({ isOpen, onClose, wallet, onSave, t }) => { 
    const [inputVal, setInputVal] = useState('');
    const [coin, setCoin] = useState('gp');
    const [localWallet, setLocalWallet] = useState(wallet);
    useEffect(() => { setLocalWallet(wallet); setInputVal(''); }, [isOpen, wallet]);
    if (!isOpen) return null;
    const update = (type) => {
        const val = parseInt(inputVal) || 0;
        const newAmt = type === 'add' ? localWallet[coin] + val : Math.max(0, localWallet[coin] - val);
        const newW = { ...localWallet, [coin]: newAmt };
        setLocalWallet(newW); setInputVal(''); onSave(newW);
    };
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content calculator-theme" onClick={e => e.stopPropagation()}>
                <div className="calc-header"><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="calc-main-display" style={{color:'#ffc107'}}>{localWallet.gp} G</div>
                <div className="calc-coin-row">{['pp','gp','sp','cp'].map(c => <button key={c} className={`calc-coin-btn coin-${c} ${coin===c?'active':''}`} onClick={()=>setCoin(c)}>{c.toUpperCase()} <span>{localWallet[c]}</span></button>)}</div>
                <div className="calc-input-screen"><span>{inputVal}</span><button className="calc-backspace-btn" onClick={()=>setInputVal(p=>p.slice(0,-1))}>⌫</button></div>
                <div className="calc-grid">{[7,8,9,4,5,6,1,2,3,0].map(n => <button key={n} className="calc-key" onClick={() => setInputVal(p=>p+n)}>{n}</button>)}<div className="calc-key"></div><div className="calc-key"></div></div>
                <div className="calc-actions-row"><button className="calc-action-btn btn-add-xp" onClick={()=>update('add')}>{t('add')}</button><button className="calc-action-btn btn-damage" onClick={()=>update('sub')}>{t('remove')}</button></div>
            </div>
        </div>
    );
}; 

const GenericEditModal = ({ isOpen, onClose, title, value, onSave, t }) => { 
    const [val, setVal] = useState(value);
    useEffect(() => setVal(value), [isOpen, value]);
    if (!isOpen) return null;
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" style={{width:'300px'}} onClick={e=>e.stopPropagation()}>
                <div className="modal-header"><h3>{title}</h3><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="modal-body"><input className="modal-input" value={val} onChange={e=>setVal(e.target.value)}/></div>
                <div className="modal-footer"><button className="save-btn" onClick={()=>{onSave(val); onClose()}}>{t('save')}</button></div>
            </div>
        </div>
    );
};

const SpellSettingsModal = ({ isOpen, onClose, learnedSpells, onToggleSpell, initialLevelFilter, t, currentSpellsData }) => {
    const [filterClass, setFilterClass] = useState('All');
    const [filterLevel, setFilterLevel] = useState('0');
    const [expandedInModal, setExpandedInModal] = useState(null); 

    useEffect(() => {
        if (isOpen && initialLevelFilter !== null) setFilterLevel(initialLevelFilter.toString());
        setExpandedInModal(null);
    }, [isOpen, initialLevelFilter]);
    
    if (!isOpen) return null;

    const classesList = ['All', 'bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];
    const levelsList = ['All', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

    const filteredSpells = currentSpellsData.filter(spell => {
        const classMatch = filterClass === 'All' || (spell.classes && spell.classes.includes(filterClass));
        const levelMatch = filterLevel === 'All' || spell.level.toString() === filterLevel;
        return classMatch && levelMatch;
    });

    const isLearned = (name) => learnedSpells.some(s => s.name === name);
    const toggleDesc = (name) => setExpandedInModal(prev => prev === name ? null : name);

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content spell-settings-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header"><h3>{t('arcaneGrimoire')}</h3><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="spell-config-body">
                    <div className="filters-row">
                        <select className="filter-select" value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>

                            {classesList.map(c => <option key={c} value={c}>{c === 'All' ? t('allClasses') : t(c)}</option>)}
                        </select>
                        <select className="filter-select" value={filterLevel} onChange={(e) => setFilterLevel(e.target.value)}>{levelsList.map(l => <option key={l} value={l}>{l === 'All' ? t('allLevels') : (l === '0' ? t('cantrips') : `${t('level')} ${l}`)}</option>)}</select>
                    </div>
                    <div className="spell-picker-list">
                        {filteredSpells.map(spell => {
                             const learned = isLearned(spell.name);
                             const isExpanded = expandedInModal === spell.name;
                             const stats = getSpellStats(spell);
                             return (
                                <div key={spell.name} className={`spell-picker-item-wrapper ${learned ? 'learned' : ''}`}>
                                    <div className="spell-picker-header" onClick={() => toggleDesc(spell.name)}>
                                        <div className="spi-left"><span className="spi-name">{spell.name}</span><span className="spi-level-tag">Lvl {spell.level}</span>{stats.value !== '-' && <span className="spi-dmg-mini">{stats.value}</span>}</div>
                                        <div className="spi-right"><button className={`spi-btn ${learned ? 'prepared' : 'add'}`} onClick={(e) => { e.stopPropagation(); onToggleSpell(spell); }}>{learned ? t('prepared') : t('add')}</button><div className="spi-chevron"><IconChevronDown rotated={isExpanded} /></div></div>
                                    </div>
                                    {isExpanded && (<div className="spell-picker-details"><div className="spd-meta"><span><strong>{t('school')}:</strong> {capitalize(spell.school)}</span><span><strong>{t('time')}:</strong> {spell.actionType}</span><span><strong>{t('range')}:</strong> {spell.range}</span><span><strong>{t('dur')}:</strong> {spell.duration}</span></div><p className="spd-desc">{spell.description}</p></div>)}
                                </div>
                             );
                        })}
                    </div>
                </div>
                <div className="modal-footer"><button className="save-btn close-grimoire" onClick={onClose}>{t('closeGrimoire')}</button></div>
            </div>
        </div>
    );
};
const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const PASSIVE_ABILITY = { perception: 'wis', insight: 'wis', investigation: 'int' };
const SIZE_MULT = { Tiny: 0.5, Small: 1, Medium: 1, Large: 2, Huge: 4 };
const rollDie = (sides) => Math.floor(Math.random() * sides) + 1;
const rollDice = (str, crit = false) => {
    const m = String(str || '').match(/(\d+)\s*d\s*(\d+)/i);
    if (!m) return 0;
    const count = parseInt(m[1]) * (crit ? 2 : 1);
    let total = 0;
    for (let i = 0; i < count; i++) total += rollDie(parseInt(m[2]));
    return total;
};


// Зберігає стан у localStorage, щоб персонаж не зникав після перезавантаження
const usePersistentState = (key, initial) => {
    const storageKey = `dnd:v1:${key}`;
    const [value, setValue] = useState(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            return raw !== null ? JSON.parse(raw) : initial;
        } catch (e) { return initial; }
    });
    useEffect(() => {
        try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch (e) { /* квота або приватний режим */ }
    }, [storageKey, value]);
    return [value, setValue];
};

// Стискає аватар до 256x256, щоб він вміщався у localStorage
const downscaleImage = (file, size = 256) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = url;
});

// false = лист у натуральному розмірі (як у Figma), сторінка прокручується.
// true  = лист масштабується під екран, щоб вміщатися без прокрутки.
const FIT_TO_SCREEN = false;
const MIN_W = 1440; // дизайнерська ширина листа при FIT_TO_SCREEN = true

// Розтягує лист на весь екран і масштабує за висотою, щоб не було прокрутки.
// На ширині < 1000px масштабування вимкнене.
const FitToScreen = ({ children }) => {
    const outerRef = useRef(null);
    const innerRef = useRef(null);
    const [fit, setFit] = useState({ scale: 1, height: null, width: null });

    useLayoutEffect(() => {
        if (!FIT_TO_SCREEN) return undefined;
        const recalc = () => {
            const outer = outerRef.current;
            const inner = innerRef.current;
            if (!outer || !inner) return;
            if (window.innerWidth < 1000) {
                setFit(prev => (prev.height === null ? prev : { scale: 1, height: null, width: null }));
                return;
            }
            const vw = outer.clientWidth || window.innerWidth;
            const natH = inner.offsetHeight;
            const top = outer.getBoundingClientRect().top + window.scrollY;
            const availH = window.innerHeight - top;
            const scale = Math.min(availH / natH, vw / MIN_W, 1.25);
            const next = { scale, height: natH * scale, width: vw / scale };
            setFit(prev => (
                prev.height !== null &&
                Math.abs(prev.scale - next.scale) < 0.002 &&
                Math.abs(prev.height - next.height) < 1 &&
                Math.abs(prev.width - next.width) < 2
            ) ? prev : next);
        };
        recalc();
        window.addEventListener('resize', recalc);
        const ro = new ResizeObserver(recalc);
        ro.observe(innerRef.current);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(recalc);
        return () => { window.removeEventListener('resize', recalc); ro.disconnect(); };
    }, []);

    if (!FIT_TO_SCREEN) return <div className="fit-plain">{children}</div>;

    const scaled = fit.height !== null;
    return (
        <div ref={outerRef} className="fit-outer" style={scaled ? { height: fit.height } : undefined}>
            <div
                ref={innerRef}
                className="fit-inner"
                style={scaled ? { width: fit.width, transform: `scale(${fit.scale})` } : undefined}
            >
                {children}
            </div>
        </div>
    );
};

const Character_info = () => {
    const { t, language } = useLanguage();
    const fileInputRef = useRef(null);

    // t() для ключів, яких ще немає у словнику, повертає запасний текст
    const tr = (key, fallback) => {
        const v = t(key);
        return v && v !== key ? v : fallback;
    };

    const activeSpellsDatabase = language === 'uk' ? spellsDataUk : spellsDataEn;

    const [modals, setModals] = useState({ stat: false, hp: false, xp: false, money: false, generic: false, spells: false });
    const [selectedStat, setSelectedStat] = useState(null);
    const [genericData, setGenericData] = useState({ title: '', key: '' });
    const [activeTab, setActiveTab] = usePersistentState('activeTab', 'attacks');
    const [modalLevelFilter, setModalLevelFilter] = useState(null);
    const [expandedSpells, setExpandedSpells] = useState({});

    const [char, setChar] = usePersistentState('char', {
        name: "DreadNote",
        race: "Tiefling",
        charClass: "Wizard",
        avatar: "/assets/images/Wizard.jpg",
        ac: 13, speed: 30, prof: '+2', wallet: { pp: 0, gp: 150, sp: 0, cp: 0 },
        hpCurrent: 28, hpMax: 35, initiativeBonus: 0, inspiration: 0, exhaustion: 0,
        conditions: '-',
        xp: 1250, maxXp: 3000, level: 3
    });

    const [stats, setStats] = usePersistentState('stats', [
        { id: 'str', name: 'str', val: 14, mod: '+2', save: '+2', skills: [{ n: 'athletics', prof: true }] },
        { id: 'dex', name: 'dex', val: 12, mod: '+1', save: '+1', skills: [{ n: 'acrobatics', prof: false }, { n: 'sleight', prof: false }, { n: 'stealth', prof: false }] },
        { id: 'con', name: 'con', val: 15, mod: '+2', save: '+4', skills: [] },
        { id: 'int', name: 'int', val: 18, mod: '+4', save: '+6', skills: [{ n: 'arcana', prof: true }, { n: 'history', prof: true }, { n: 'investigation', prof: false }] },
        { id: 'wis', name: 'wis', val: 10, mod: '0', save: '0', skills: [{ n: 'insight', prof: true }, { n: 'medicine', prof: false }, { n: 'perception', prof: false }] },
        { id: 'cha', name: 'cha', val: 8, mod: '-1', save: '-1', skills: [{ n: 'deception', prof: false }, { n: 'persuasion', prof: false }] }
    ]);

    // Атака: характеристика + володіння + магічний бонус -> бонус до влучання і шкоди
    const [attacks, setAttacks] = usePersistentState('attacks', [
        { id: 1, name: "Dagger", ability: 'dex', prof: true, magic: 0, dice: '1d4', dmgType: 'Piercing' }
    ]);
    const [rollLog, setRollLog] = useState('');
    const [mySpells, setMySpells] = usePersistentState('mySpells', []);
    const [spellAbility, setSpellAbility] = usePersistentState('spellAbility', 'int');
    const [spellSlots, setSpellSlots] = usePersistentState('spellSlots', { 1: { max: 4, used: 0 }, 2: { max: 2, used: 0 }, 3: { max: 0, used: 0 }, 4: { max: 0, used: 0 }, 5: { max: 0, used: 0 }, 6: { max: 0, used: 0 }, 7: { max: 0, used: 0 }, 8: { max: 0, used: 0 }, 9: { max: 0, used: 0 } });

    // Спорядження
    const [creatureSize, setCreatureSize] = usePersistentState('creatureSize', "Medium");
    const [items, setItems] = usePersistentState('items', [{ id: 1, name: 'Spellbook', qty: 1, weight: 3 }, { id: 2, name: 'Dagger', qty: 1, weight: 1 }]);
    const [treasure, setTreasure] = usePersistentState('treasure', "");

    // Цілі гри (квести / задачі персонажа)
    const [targets, setTargets] = usePersistentState('targets', []);
    const [newTarget, setNewTarget] = useState('');

    // Текстові поля
    const [attackNotes, setAttackNotes] = usePersistentState('attackNotes', "");
    const [featuresNotes, setFeaturesNotes] = usePersistentState('featuresNotes', "");
    const [proficiencies, setProficiencies] = usePersistentState('proficiencies', "");
    const [notes, setNotes] = usePersistentState('notes', "");
    const [appearance, setAppearance] = usePersistentState('appearance', "");
    const [goals, setGoals] = useState("");
    const [personality, setPersonality] = usePersistentState('personality', { traits: '', ideals: '', bonds: '', flaws: '' });


    // --- UX: клавіатура, повідомлення, липка міні-панель ---
    const press = (fn) => ({
        role: 'button',
        tabIndex: 0,
        onClick: fn,
        onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } }
    });

    const [toast, setToast] = useState('');
    const toastTimer = useRef(null);
    const notify = (msg) => {
        setToast(msg);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(''), 2600);
    };
    useEffect(() => () => clearTimeout(toastTimer.current), []);

    const topRef = useRef(null);
    const [stuck, setStuck] = useState(false);
    useEffect(() => {
        const el = topRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') return undefined;
        const io = new IntersectionObserver(([entry]) => {
            setStuck(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
        }, { threshold: 0 });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    // ---------- Helpers ----------
    const updateChar = (key, val) => setChar(prev => ({ ...prev, [key]: val }));
    const toggleModal = (name, state) => setModals(prev => ({ ...prev, [name]: state }));
    const openStat = (s) => { setSelectedStat(s); toggleModal('stat', true); };
    const openGeneric = (key, title) => { setGenericData({ key, title }); toggleModal('generic', true); };
    const updateStat = (newStat) => setStats(prev => prev.map(s => s.id === newStat.id ? newStat : s));

    const handleImageUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        try {
            updateChar('avatar', await downscaleImage(file));
        } catch (e) {
            notify(tr('imageError', 'Could not load the image'));
        }
    };

    const toggleSkill = (statId, idx) => setStats(prev => prev.map(s => {
        if (s.id !== statId) return s;
        return { ...s, skills: s.skills.map((sk, i) => i === idx ? { ...sk, prof: !sk.prof } : sk) };
    }));

    // ---------- D&D розрахунки ----------
    const pb = parseInt(char.prof) || 0;                                   // бонус майстерності
    const modOf = (id) => getModifier(parseInt(stats.find(s => s.id === id)?.val) || 10);
    const skillBonus = (stat, skill) => getModifier(parseInt(stat.val) || 10) + (skill.prof ? pb : 0);

    const passive = (key) => {
        for (const s of stats) {
            const sk = s.skills.find(k => k.n === key);
            if (sk) return 10 + skillBonus(s, sk);
        }
        return 10 + modOf(PASSIVE_ABILITY[key] || 'wis');
    };

    const dexMod = modOf('dex');
    const totalInitiative = dexMod + (parseInt(char.initiativeBonus) || 0);
    const displayInitiative = fmt(totalInitiative);
    const hpPct = char.hpMax > 0 ? char.hpCurrent / char.hpMax : 0;
    const hpState = hpPct <= 0.25 ? 'crit' : hpPct <= 0.5 ? 'low' : '';
    const xpPerc = Math.min((char.xp / char.maxXp) * 100, 100);

    const attackBonus = (att) => modOf(att.ability) + (att.prof ? pb : 0) + (parseInt(att.magic) || 0);
    const damageMod = (att) => modOf(att.ability) + (parseInt(att.magic) || 0);
    const damageText = (att) => `${att.dice}${damageMod(att) !== 0 ? fmt(damageMod(att)) : ''} ${att.dmgType}`;

    const addAttack = () => setAttacks([...attacks, { id: Date.now(), name: "New Attack", ability: 'str', prof: true, magic: 0, dice: '1d6', dmgType: 'Slashing' }]);
    const updateAttack = (id, field, value) => setAttacks(attacks.map(a => a.id === id ? { ...a, [field]: value } : a));
    const removeAttack = (id) => setAttacks(attacks.filter(a => a.id !== id));

    const rollAttack = (att) => {
        const d20 = rollDie(20);
        const bonus = attackBonus(att);
        const crit = d20 === 20;
        const dmg = Math.max(0, rollDice(att.dice, crit) + damageMod(att));
        const verdict = crit ? ` ${tr('crit', 'CRIT!')}` : d20 === 1 ? ` ${tr('fumble', 'Fumble')}` : '';
        const msg = `${att.name}: d20 (${d20}) ${fmt(bonus)} = ${d20 + bonus}${verdict} → ${dmg} ${att.dmgType}`;
        setRollLog(msg);
        notify(msg);
    };

    // Заклинання
    const spellMod = modOf(spellAbility);
    const spellDC = 8 + pb + spellMod;
    const spellAttack = pb + spellMod;
    const longRest = () => setSpellSlots(prev => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, used: 0 }])));

    // Довгий відпочинок: повні HP, всі слоти, -1 виснаження
    const longRestAll = () => {
        longRest();
        setChar(prev => ({ ...prev, hpCurrent: prev.hpMax, exhaustion: Math.max(0, prev.exhaustion - 1) }));
        notify(tr('restDone', 'Long rest: HP and spell slots restored'));
    };

    const toggleSpell = (spell) => {
        const exists = mySpells.some(s => s.name === spell.name);
        if (exists) setMySpells(prev => prev.filter(s => s.name !== spell.name));
        else setMySpells(prev => [...prev, spell]);
    };
    const toggleSlotUsage = (lvl, index) => setSpellSlots(prev => {
        const currentUsed = prev[lvl].used;
        const newUsed = (index + 1) === currentUsed ? index : index + 1;
        return { ...prev, [lvl]: { ...prev[lvl], used: newUsed } };
    });
    const toggleSpellExpand = (name) => setExpandedSpells(prev => ({ ...prev, [name]: !prev[name] }));
    const openSpellModalForLevel = (lvl) => { setModalLevelFilter(lvl); toggleModal('spells', true); };

    // Спорядження: вантажопідйомність = Сила × 15 × множник розміру
    const capacity = (parseInt(stats.find(s => s.id === 'str')?.val) || 0) * 15 * (SIZE_MULT[creatureSize] || 1);
    const totalWeight = items.reduce((sum, i) => sum + (parseFloat(i.qty) || 0) * (parseFloat(i.weight) || 0), 0);
    const addItem = () => setItems([...items, { id: Date.now(), name: '', qty: 1, weight: 0 }]);
    const updateItem = (id, field, value) => setItems(items.map(i => i.id === id ? { ...i, [field]: value } : i));
    const removeItem = (id) => setItems(items.filter(i => i.id !== id));

    // Цілі гри
    const addTarget = () => {
        const text = newTarget.trim();
        if (!text) return;
        setTargets([...targets, { id: Date.now(), text, done: false }]);
        setNewTarget('');
    };
    const updateTarget = (id, text) => setTargets(targets.map(x => x.id === id ? { ...x, text } : x));
    const toggleTarget = (id) => setTargets(targets.map(x => x.id === id ? { ...x, done: !x.done } : x));
    const removeTarget = (id) => setTargets(targets.filter(x => x.id !== id));
    const targetsDone = targets.filter(x => x.done).length;

    // ---------- Блок характеристики ----------
    const renderAbility = (id) => {
        const stat = stats.find(s => s.id === id);
        if (!stat) return null;
        return (
            <section className="ability" key={stat.id}>
                <div className="ability-head">
                    <h2>{t(stat.name)}</h2>
                    <hr />
                    <div className="score" {...press(() => openStat(stat))}>{stat.val}</div>
                </div>

                <div className="row">
                    <div className="chk" {...press(() => openStat(stat))}>
                        <span>{tr('check', 'Check')}</span>
                        <b>{fmt(getModifier(parseInt(stat.val) || 10))}</b>
                    </div>
                    <div className="chk save" {...press(() => openStat(stat))}>
                        <i className="dot"></i>
                        <span>{tr('savingThrow', 'Saving Throw')}</span>
                        <b>{stat.save}</b>
                    </div>
                </div>

                {stat.skills.map((skill, i) => (
                    <div className="skill" key={`${stat.id}-${skill.n}`} {...press(() => toggleSkill(stat.id, i))}>
                        <i className={`dot ${skill.prof ? 'on' : ''}`}></i>
                        <span>{t(skill.n)}</span>
                        <b>{fmt(skillBonus(stat, skill))}</b>
                    </div>
                ))}
            </section>
        );
    };

    // ---------- Заклинання ----------
    const renderSpellTier = (level) => {
        const tierSpells = mySpells.filter(s => s.level === level);
        const slots = spellSlots[level];
        const isCantrip = level === 0;
        if (!isCantrip && (!slots || slots.max === 0) && tierSpells.length === 0) return null;
        return (
            <div className="cs-tier" key={level}>
                <div className="cs-tier-head">
                    <span className="cs-badge">{isCantrip ? 'C' : level}</span>
                    <span className="cs-tier-title">{isCantrip ? t('cantrips') : `${t('level')} ${level}`}</span>
                    {!isCantrip && (
                        <div className="cs-slots">
                            {Array.from({ length: slots?.max || 0 }).map((_, i) => (
                                <button key={i} className={`cs-slot ${i < (slots?.used || 0) ? 'used' : ''}`} onClick={() => toggleSlotUsage(level, i)} aria-label="spell slot" />
                            ))}
                        </div>
                    )}
                    <button className="cs-btn" onClick={() => openSpellModalForLevel(level)}>+</button>
                </div>

                {tierSpells.length === 0 ? <div className="cs-empty">{t('noSpells')}</div> : tierSpells.map(spell => {
                    const isExpanded = expandedSpells[spell.name];
                    const sp = getSpellStats(spell);
                    return (
                        <div key={spell.name} className={`cs-spell ${isExpanded ? 'open' : ''}`}>
                            <div className="cs-spell-head" onClick={() => toggleSpellExpand(spell.name)}>
                                <span className="cs-spell-name">{spell.name}</span>
                                <span className={`cs-chip ${sp.className}`}>{sp.value}</span>
                                <span className="cs-spell-info">{spell.duration || "Instant"}</span>
                                <span className="cs-spell-info">{spell.range || "Touch"}</span>
                            </div>
                            {isExpanded && (
                                <div className="cs-spell-body">
                                    <div className="cs-meta">
                                        <span>{capitalize(spell.school)}</span>
                                        <span>{spell.components?.join(', ').toUpperCase()}</span>
                                        <span>{spell.actionType}</span>
                                    </div>
                                    <p>{spell.description}</p>
                                    <button className="cs-btn cs-wide" onClick={() => toggleSpell(spell)}>{t('unprepare')}</button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    const TABS = [
        ['attacks', tr('tabAttacks', 'Attacks')],
        ['skills', tr('tabSkills', 'Skills')],
        ['equipment', tr('tabEquipment', 'Equipment')],
        ['personality', tr('tabPersonality', 'Personality')],
        ['targets', tr('tabTargets', 'Targets')],
        ['notes', tr('tabNotes', 'Notes')],
        ['spells', tr('tabSpells', 'Spells')]
    ];

    return (
        <div className={`char-info-wrapper ${language === 'uk' ? 'lang-uk' : ''}`}>
            <Header />

            <FitToScreen>
            {/* ШАПКА */}
            <div className="top" ref={topRef}>
                <div className="avatar" {...press(() => fileInputRef.current.click())}>
                    <input type="file" accept="image/*" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImageUpload} />
                    <img src={char.avatar} alt="Avatar" onError={(e) => { e.target.src = "https://via.placeholder.com/150/15100d/ffc400?text=No+Image"; }} />
                </div>

                <div className="who">
                    <h1 {...press(() => openGeneric('name', t('characterName')))}>{char.name}</h1>
                    <p>
                        <span {...press(() => openGeneric('race', t('race')))}>{char.race}</span>
                        {' - '}
                        <span {...press(() => openGeneric('charClass', t('charClass')))}>{char.charClass}</span>
                    </p>
                    <div className="xp" {...press(() => toggleModal('xp', true))}>
                        <span className="lvl">{char.level}{t('lvl')}</span>
                        <span className="bar" style={{ background: `linear-gradient(90deg, rgba(224,48,43,.6) ${xpPerc}%, transparent ${xpPerc}%)` }}>
                            {char.xp}/{char.maxXp}
                        </span>
                    </div>
                </div>

                <div className="armor" {...press(() => openGeneric('ac', t('armorClass')))} title={t('armorClass')}>{char.ac}</div>
                <div className="stat" {...press(() => openGeneric('speed', t('speed')))}><b>{char.speed}</b><span>{t('speed')}</span></div>
                <div className="stat" {...press(() => openGeneric('prof', t('proficiency')))}><b>{char.prof}</b><span>{t('proficiency')}</span></div>
                <div className="coin" {...press(() => toggleModal('money', true))}><i>$</i><span>{char.wallet.gp}</span></div>
                <button className="rest" onClick={longRestAll} title={tr('longRest', 'Long rest')} aria-label="Long rest">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /><path d="M17 3v4M15 5h4" /></svg>
                </button>
                <div className={`hp ${hpState}`} {...press(() => toggleModal('hp', true))}>
                    <img src="/assets/icons/Hp.svg" alt="HP" />
                    <span>{char.hpCurrent} / {char.hpMax}</span>
                </div>
            </div>

            <main>
                {/* Колонка 1 */}
                <div className="col">
                    {['str', 'con', 'int', 'cha'].map(renderAbility)}
                </div>

                {/* Колонка 2 */}
                <div className="col">
                    {['dex', 'wis'].map(renderAbility)}

                    <section className="passive">
                        <h3>{tr('passiveSenses', 'Passive Senses')}</h3>
                        <div className="p-row"><b>{passive('perception')}</b><span>{tr('passivePerception', 'Passive Perception')}</span></div>
                        <div className="p-row"><b>{passive('insight')}</b><span>{tr('passiveInsight', 'Passive Insight')}</span></div>
                        <div className="p-row"><b>{passive('investigation')}</b><span>{tr('passiveInvestigation', 'Passive Investigation')}</span></div>
                        <div className="other">
                            <small>{tr('otherProficiencies', 'Other Proficiencies and Languages')}</small>
                            <textarea aria-label="Other proficiencies and languages" value={proficiencies} onChange={(e) => setProficiencies(e.target.value)} />
                        </div>
                    </section>
                </div>

                {/* Права панель */}
                <div className="right">
                    <div className="quick">
                        <div className="q" {...press(() => openGeneric('initiativeBonus', t('initiativeBonus')))}><b>{displayInitiative}</b>{t('initiative')}</div>
                        <div className="q" {...press(() => openGeneric('inspiration', t('inspiration')))}><b>{char.inspiration}</b>{t('inspiration')}</div>
                        <div className="q" {...press(() => openGeneric('exhaustion', t('exhaustion')))}>
                            <b style={{ color: char.exhaustion > 0 ? '#ef5350' : undefined }}>{char.exhaustion}</b>{t('exhaustion')}
                        </div>
                        <div className="q cond" {...press(() => openGeneric('conditions', tr('conditions', 'Conditions')))}><b>{char.conditions}</b>{tr('conditions', 'Conditions')}</div>
                    </div>

                    <nav className="tabs" role="tablist">
                        {TABS.map(([key, label]) => (
                            <button key={key} role="tab" aria-selected={activeTab === key} onClick={() => setActiveTab(key)}>
                                {label}
                            </button>
                        ))}
                    </nav>

                    <div className="panel">

                        {/* ===== ATTACKS ===== */}
                        {activeTab === 'attacks' && (
                            <>
                                <div className="cs-atk-grid cs-head">
                                    <span>{t('atkName')}</span>
                                    <span className="cs-center">{t('atkBonus')}</span>
                                    <span>{t('atkDamage')}</span>
                                    <button className="cs-btn" onClick={addAttack}>+</button>
                                    <span></span>
                                </div>

                                {attacks.map(att => (
                                    <div className="cs-atk" key={att.id}>
                                        <div className="cs-atk-grid">
                                            <input className="cs-input" value={att.name} onChange={(e) => updateAttack(att.id, 'name', e.target.value)} />
                                            <span className="cs-box cs-center">{fmt(attackBonus(att))}</span>
                                            <span className="cs-box">{damageText(att)}</span>
                                            <button className="cs-btn" title={tr('roll', 'Roll')} onClick={() => rollAttack(att)}>⚄</button>
                                            <button className="cs-btn" onClick={() => removeAttack(att.id)}>−</button>
                                        </div>
                                        <div className="cs-atk-opts">
                                            <select className="cs-select" value={att.ability} onChange={(e) => updateAttack(att.id, 'ability', e.target.value)}>
                                                {ABILITY_KEYS.map(k => <option key={k} value={k}>{k.toUpperCase()}</option>)}
                                            </select>
                                            <label className="cs-check">
                                                <input type="checkbox" checked={att.prof} onChange={(e) => updateAttack(att.id, 'prof', e.target.checked)} />
                                                {tr('profShort', 'Prof')}
                                            </label>
                                            <label className="cs-inline">+<input className="cs-input cs-num" type="number" value={att.magic} onChange={(e) => updateAttack(att.id, 'magic', e.target.value)} /></label>
                                            <input className="cs-input cs-dice" value={att.dice} onChange={(e) => updateAttack(att.id, 'dice', e.target.value)} placeholder="1d8" />
                                            <input className="cs-input" value={att.dmgType} onChange={(e) => updateAttack(att.id, 'dmgType', e.target.value)} placeholder="Slashing" />
                                        </div>
                                    </div>
                                ))}

                                {rollLog && <div className="cs-roll">{rollLog}</div>}

                                <h4>{t('atkAndSpellcasting')}</h4>
                                <textarea className="cs-textarea" value={attackNotes} onChange={(e) => setAttackNotes(e.target.value)} />

                                <h5>{t('featuresAndTraits')}</h5>
                                <textarea className="cs-textarea" value={featuresNotes} onChange={(e) => setFeaturesNotes(e.target.value)} />
                            </>
                        )}

                        {/* ===== SKILLS ===== */}
                        {activeTab === 'skills' && (
                            <div className="cs-list">
                                {stats.flatMap(stat => stat.skills.map((skill, i) => (
                                    <div className="cs-skill" key={`${stat.id}-${skill.n}`} {...press(() => toggleSkill(stat.id, i))}>
                                        <i className={`dot ${skill.prof ? 'on' : ''}`}></i>
                                        <span className="cs-skill-name">{t(skill.n)}</span>
                                        <span className="cs-skill-ab">{stat.id.toUpperCase()}</span>
                                        <b>{fmt(skillBonus(stat, skill))}</b>
                                    </div>
                                )))}
                            </div>
                        )}

                        {/* ===== EQUIPMENT ===== */}
                        {activeTab === 'equipment' && (
                            <>
                                <div className="cs-top-row">
                                    <div className="cs-field">
                                        <label>{t('carryingCapacity')}</label>
                                        <span className={`cs-box ${totalWeight > capacity ? 'cs-over' : ''}`}>{totalWeight} / {capacity} lb</span>
                                    </div>
                                    <div className="cs-field">
                                        <label>{t('size')}</label>
                                        <select className="cs-select" value={creatureSize} onChange={(e) => setCreatureSize(e.target.value)}>
                                            <option value="Tiny">{t('sizeTiny')}</option>
                                            <option value="Small">{t('sizeSmall')}</option>
                                            <option value="Medium">{t('sizeMedium')}</option>
                                            <option value="Large">{t('sizeLarge')}</option>
                                            <option value="Huge">{t('sizeHuge')}</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="cs-item-grid cs-head">
                                    <span>{t('equipment')}</span>
                                    <span className="cs-center">{tr('qty', 'Qty')}</span>
                                    <span className="cs-center">{tr('weight', 'Wt')}</span>
                                    <button className="cs-btn" onClick={addItem}>+</button>
                                </div>
                                {items.map(it => (
                                    <div className="cs-item-grid" key={it.id}>
                                        <input className="cs-input" value={it.name} onChange={(e) => updateItem(it.id, 'name', e.target.value)} placeholder={t('phEquipment')} />
                                        <input className="cs-input cs-center" type="number" min="0" value={it.qty} onChange={(e) => updateItem(it.id, 'qty', e.target.value)} />
                                        <input className="cs-input cs-center" type="number" min="0" step="0.1" value={it.weight} onChange={(e) => updateItem(it.id, 'weight', e.target.value)} />
                                        <button className="cs-btn" onClick={() => removeItem(it.id)}>−</button>
                                    </div>
                                ))}

                                <h4>{t('treasures')}</h4>
                                <textarea className="cs-textarea" value={treasure} onChange={(e) => setTreasure(e.target.value)} placeholder={t('phTreasures')} />
                            </>
                        )}

                        {/* ===== PERSONALITY ===== */}
                        {activeTab === 'personality' && (
                            <div className="cs-grid2">
                                {[['traits', 'Personality Traits'], ['ideals', 'Ideals'], ['bonds', 'Bonds'], ['flaws', 'Flaws']].map(([key, label]) => (
                                    <div className="cs-field" key={key}>
                                        <label>{tr(key, label)}</label>
                                        <textarea className="cs-textarea" value={personality[key]} onChange={(e) => setPersonality(prev => ({ ...prev, [key]: e.target.value }))} />
                                    </div>
                                ))}
                                <div className="cs-field cs-full">
                                    <label>{tr('tabLook', 'Appearance')}</label>
                                    <textarea className="cs-textarea" value={appearance} onChange={(e) => setAppearance(e.target.value)} placeholder={t('phLook')} />
                                </div>
                            </div>
                        )}

                        {/* ===== TARGETS (цілі гри) ===== */}
                        {activeTab === 'targets' && (
                            <>
                                <div className="cs-goal-add">
                                    <input
                                        className="cs-input"
                                        value={newTarget}
                                        onChange={(e) => setNewTarget(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') addTarget(); }}
                                        placeholder={tr('phTargets', 'Write a goal and press Enter')}
                                    />
                                    <button className="cs-btn" onClick={addTarget}>+</button>
                                </div>

                                {targets.length > 0 && (
                                    <div className="cs-goal-count">{tr('targetsDone', 'Completed')}: {targetsDone} / {targets.length}</div>
                                )}
                                {targets.length === 0 && <div className="cs-empty">{tr('noTargets', 'No goals yet')}</div>}

                                {targets.map(x => (
                                    <div className={`cs-goal ${x.done ? 'done' : ''}`} key={x.id}>
                                        <button className={`cs-goal-check ${x.done ? 'on' : ''}`} onClick={() => toggleTarget(x.id)} aria-label="done" aria-pressed={x.done} />
                                        <input className="cs-input" value={x.text} onChange={(e) => updateTarget(x.id, e.target.value)} />
                                        <button className="cs-btn" onClick={() => removeTarget(x.id)}>×</button>
                                    </div>
                                ))}
                            </>
                        )}

                        {/* ===== NOTES ===== */}
                        {activeTab === 'notes' && (
                            <textarea className="cs-textarea cs-tall" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('phNotes')} />
                        )}

                        {/* ===== SPELLS ===== */}
                        {activeTab === 'spells' && (
                            <>
                                <div className="cs-spell-stats">
                                    <div className="cs-field">
                                        <label>{tr('spellAbility', 'Spellcasting')}</label>
                                        <select className="cs-select" value={spellAbility} onChange={(e) => setSpellAbility(e.target.value)}>
                                            {['int', 'wis', 'cha'].map(k => <option key={k} value={k}>{k.toUpperCase()}</option>)}
                                        </select>
                                    </div>
                                    <div className="cs-field">
                                        <label>{tr('spellDC', 'Save DC')}</label>
                                        <span className="cs-box cs-center">{spellDC}</span>
                                    </div>
                                    <div className="cs-field">
                                        <label>{tr('spellAttack', 'Spell Attack')}</label>
                                        <span className="cs-box cs-center">{fmt(spellAttack)}</span>
                                    </div>
                                    <button className="cs-btn cs-rest" onClick={longRest}>{tr('longRest', 'Long rest')}</button>
                                </div>

                                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(lvl => renderSpellTier(lvl))}
                                <button className="cs-btn cs-wide" onClick={() => openSpellModalForLevel('All')}>{t('openGrimoire')}</button>
                            </>
                        )}
                    </div>
                </div>
            </main>
            </FitToScreen>

            {/* Липка міні-панель: з'являється, коли основна шапка прокрутилась */}
            <div className={`mini-bar ${stuck ? 'on' : ''}`} aria-hidden={!stuck}>
                <div className="mini-who">
                    <img src={char.avatar} alt="" />
                    <b>{char.name}</b>
                    <span>{char.race} · {char.charClass} · {char.level}{t('lvl')}</span>
                </div>
                <div className="mini-stats">
                    <button className="mini-pill" tabIndex={stuck ? 0 : -1} onClick={() => openGeneric('ac', t('armorClass'))} title={t('armorClass')}>{t('ac')} {char.ac}</button>
                    <button className={`mini-pill mini-hp ${hpState}`} tabIndex={stuck ? 0 : -1} onClick={() => toggleModal('hp', true)} title="HP">♥ {char.hpCurrent}/{char.hpMax}</button>
                    <span className="mini-pill mini-static">{tr('iniShort', 'Init')} {displayInitiative}</span>
                    <span className="mini-pill mini-static">{t('speed')} {char.speed}</span>
                    <button className="mini-pill" tabIndex={stuck ? 0 : -1} onClick={longRestAll} title={tr('longRest', 'Long rest')} aria-label="Long rest">☾</button>
                </div>
            </div>

            {toast && <div className="cs-toast" role="status">{toast}</div>}

            <StatModal isOpen={modals.stat} onClose={() => toggleModal('stat', false)} stat={selectedStat} onSave={updateStat} t={t} />
            <HPCalculatorModal isOpen={modals.hp} onClose={() => toggleModal('hp', false)} currentHP={char.hpCurrent} maxHP={char.hpMax} onSave={(c, m) => setChar(prev => ({ ...prev, hpCurrent: c, hpMax: m }))} t={t} />
            <XPCalculatorModal isOpen={modals.xp} onClose={() => toggleModal('xp', false)} xp={char.xp} maxXp={char.maxXp} level={char.level} onSave={(x, mx, l) => setChar(prev => ({ ...prev, xp: x, maxXp: mx, level: l }))} t={t} />
            <MoneyCalculatorModal isOpen={modals.money} onClose={() => toggleModal('money', false)} wallet={char.wallet} onSave={(w) => updateChar('wallet', w)} t={t} />
            <GenericEditModal isOpen={modals.generic} onClose={() => toggleModal('generic', false)} title={genericData.title} value={char[genericData.key]} onSave={(v) => updateChar(genericData.key, v)} t={t} />
            <SpellSettingsModal
                isOpen={modals.spells}
                onClose={() => toggleModal('spells', false)}
                learnedSpells={mySpells}
                onToggleSpell={toggleSpell}
                initialLevelFilter={modalLevelFilter}
                t={t}
                currentSpellsData={activeSpellsDatabase}
            />

            <Footer />
        </div>
    );
};

export default Character_info;
