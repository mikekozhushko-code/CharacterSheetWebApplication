import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';

import spellsDataEn from '../data/spells.json';
import spellsDataUk from '../data/spells-ukr.json';
import '../styles/Character_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';
import { authApi } from '../Api.jsx';

// ─── Icons ────────────────────────────────────────────────────────────────────

const IconChevronDown = ({ rotated }) => (
    <svg
        width="16" height="16" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" strokeWidth="3"
        strokeLinecap="round" strokeLinejoin="round"
        style={{ transform: rotated ? 'rotate(180deg)' : 'rotate(0deg)', transition: '0.3s' }}
    >
        <polyline points="6 9 12 15 18 9"/>
    </svg>
);

// ─── Constants ────────────────────────────────────────────────────────────────

// XP required to reach the next level (key = current level)
const XP_THRESHOLDS = {
    1: 0, 2: 300, 3: 900, 4: 2700, 5: 6500,
    6: 14000, 7: 23000, 8: 34000, 9: 48000, 10: 64000,
    11: 85000, 12: 100000, 13: 120000, 14: 140000, 15: 165000,
    16: 195000, 17: 225000, 18: 265000, 19: 305000, 20: 355000,
};

// Maps English skill names (from server) to translation keys
const SKILL_NAME_TO_KEY = {
    'Athletics':       'athletics',
    'Acrobatics':      'acrobatics',
    'Sleight of Hand': 'sleight',
    'Stealth':         'stealth',
    'Arcana':          'arcana',
    'History':         'history',
    'Investigation':   'investigation',
    'Insight':         'insight',
    'Medicine':        'medicine',
    'Perception':      'perception',
    'Deception':       'deception',
    'Persuasion':      'persuasion',
    'Nature':          'nature',
    'Religion':        'religion',
    'Animal Handling': 'animalHandling',
    'Survival':        'survival',
    'Intimidation':    'intimidation',
    'Performance':     'performance',
};

// Creature size options with translation keys
const CREATURE_SIZES = [
    { value: 'Tiny',   key: 'sizeTiny'   },
    { value: 'Small',  key: 'sizeSmall'  },
    { value: 'Medium', key: 'sizeMedium' },
    { value: 'Large',  key: 'sizeLarge'  },
    { value: 'Huge',   key: 'sizeHuge'   },
];

// Default spell slot layout — used until the server returns saved data
const DEFAULT_SPELL_SLOTS = {
    1: { max: 4, used: 0 }, 2: { max: 2, used: 0 }, 3: { max: 0, used: 0 },
    4: { max: 0, used: 0 }, 5: { max: 0, used: 0 }, 6: { max: 0, used: 0 },
    7: { max: 0, used: 0 }, 8: { max: 0, used: 0 }, 9: { max: 0, used: 0 },
};

const SPELL_CLASSES     = ['All', 'bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];
const SPELL_LEVELS      = ['All', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const SPELL_TIER_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const COIN_TYPES        = ['pp', 'gp', 'sp', 'cp'];
const CALC_NUMPAD       = [7, 8, 9, 4, 5, 6, 1, 2, 3, 0];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const capitalize  = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const getModifier = (score) => Math.floor((score - 10) / 2);

/** Extracts heal/damage dice from a spell description for the spell list badge. */
const getSpellStats = (spell) => {
    const desc = spell.description || '';

    const healMatch = desc.match(/(?:regains|restores|regain|restore).*?(\d+d\d+(?:\s?\+\s?\d+)?)/i);
    if (healMatch) return { value: `${healMatch[1]} Heal`, className: 'stat-heal' };

    const dmgMatch = desc.match(/(\d+d\d+(?:\s?\+\s?\d+)?)\s(\w+)\sdamage/i);
    if (dmgMatch) return { value: `${dmgMatch[1]} ${capitalize(dmgMatch[2])}`, className: 'stat-dmg' };

    const genericMatch = desc.match(/(\d+d\d+)/);
    if (genericMatch) return { value: genericMatch[1], className: '' };

    return { value: '-', className: '' };
};

/** "+2" / "-1" formatting for modifiers coming from the server as numbers. */
const fmt = (n) => {
    const v = parseInt(n, 10);
    if (Number.isNaN(v)) return String(n ?? '');
    return v >= 0 ? `+${v}` : `${v}`;
};

// Server uses 'chr' for Charisma; translations use 'cha'
const statKey = (id) => (id === 'chr' ? 'cha' : id);

// Column layout of the ability blocks (new design)
const ABILITY_COLUMNS = [['str', 'con', 'int', 'chr'], ['dex', 'wis']];

/** Keyboard-accessible click target (Enter / Space activate it). */
const press = (fn) => ({
    role: 'button',
    tabIndex: 0,
    onClick: fn,
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } },
});

/** Inline-editable attack row (name / bonus / damage / delete). */
const AttackRow = ({ attack, onUpdate, onCommit, onRemove }) => (
    <div className="cs-atk">
        <div className="cs-atk-grid cs-atk-grid-4">
            <input type="text" className="cs-input" value={attack.name}
                onChange={(e) => onUpdate(attack.id, 'name', e.target.value)} onBlur={onCommit}/>
            <input type="text" className="cs-input cs-center" value={attack.bonus}
                onChange={(e) => onUpdate(attack.id, 'bonus', e.target.value)} onBlur={onCommit}/>
            <input type="text" className="cs-input" value={attack.damage}
                onChange={(e) => onUpdate(attack.id, 'damage', e.target.value)} onBlur={onCommit}/>
            <button className="cs-btn" onClick={() => onRemove(attack.id)}>−</button>
        </div>
    </div>
);

// ─── Shared calculator primitives ─────────────────────────────────────────────

/** Input display row with a backspace button — shared by all calculator modals. */
const CalcScreen = ({ value, onBackspace }) => (
    <div className="calc-input-screen">
        <span>{value}</span>
        <button className="calc-backspace-btn" onClick={onBackspace}>⌫</button>
    </div>
);

/** Numpad grid (7-8-9 … 0) — shared by HP / XP / Money calculators. */
const CalcNumpad = ({ onDigit, extraSlots = null }) => (
    <div className="calc-grid">
        {CALC_NUMPAD.map((n) => (
            <button key={n} className="calc-key" onClick={() => onDigit(n)}>{n}</button>
        ))}
        {extraSlots ?? <><div className="calc-key"/><div className="calc-key"/></>}
    </div>
);

// ─── Modals ───────────────────────────────────────────────────────────────────

/** Edit a single ability score and its saving throw modifier. */
const StatModal = ({ isOpen, onClose, stat, onSave, t }) => {
    const [localVal, setLocalVal]   = useState(stat?.val ?? 10);
    const [localSave, setLocalSave] = useState(stat?.save ?? 0);

    useEffect(() => {
        if (stat) { setLocalVal(stat.val); setLocalSave(stat.save); }
    }, [stat]);

    if (!isOpen || !stat) return null;

    const modifier   = getModifier(localVal);
    const displayMod = modifier >= 0 ? `+${modifier}` : String(modifier);

    const handleSave = () => {
        onSave({ ...stat, val: parseInt(localVal, 10), mod: displayMod, save: localSave });
        onClose();
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{t(stat.id)} <span style={{ color: '#ffc400' }}>{displayMod}</span></h3>
                    <button className="close-btn" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    <div className="modal-field">
                        <label>{t('score')}</label>
                        <input type="number" className="modal-input" value={localVal}
                            onChange={(e) => setLocalVal(e.target.value)}/>
                    </div>
                    <div className="modal-field">
                        <label>{t('saveBonus')}</label>
                        <input type="text" className="modal-input" value={localSave}
                            onChange={(e) => setLocalSave(e.target.value)}/>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="save-btn" onClick={handleSave}>{t('save')}</button>
                </div>
            </div>
        </div>
    );
};

/** Calculator for applying healing, damage, or temp HP. */
const HPCalculatorModal = ({ isOpen, onClose, currentHP, maxHP, onSave, t }) => {
    const [inputVal, setInputVal]         = useState('');
    const [localMax, setLocalMax]         = useState(maxHP);
    const [hitDie, setHitDie]             = useState('1d8');
    const [showSettings, setShowSettings] = useState(false);

    useEffect(() => { setLocalMax(maxHP); setInputVal(''); setShowSettings(false); }, [isOpen, maxHP]);

    if (!isOpen) return null;

    const applyChange = (type) => {
        const val   = parseInt(inputVal, 10) || 0;
        const raw   = type === 'heal' ? currentHP + val : currentHP - val;
        const newHP = Math.max(0, Math.min(raw, localMax));
        onSave(newHP, localMax);
        onClose();
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content calculator-theme" onClick={(e) => e.stopPropagation()}>
                <div className="calc-header"><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="calc-main-display">
                    <span style={{ color: '#e57373' }}>♥</span>{' '}
                    <span className="calc-val-accent">{currentHP}</span> / {localMax}
                </div>
                <CalcScreen value={inputVal} onBackspace={() => setInputVal((p) => p.slice(0, -1))}/>
                <CalcNumpad
                    onDigit={(n) => setInputVal((p) => p + n)}
                    extraSlots={
                        <>
                            <div className="calc-key calc-icon-slot" style={{ color: '#81c784' }}>🧪</div>
                            <div className="calc-key calc-icon-slot" style={{ color: '#e57373' }}>🩸</div>
                        </>
                    }
                />
                <div className="calc-actions-row">
                    <button className="calc-action-btn btn-temp"   onClick={() => applyChange('temp')}>{t('tempHp')}</button>
                    <button className="calc-action-btn btn-heal"   onClick={() => applyChange('heal')}>{t('heal')}</button>
                    <button className="calc-action-btn btn-damage" onClick={() => applyChange('dmg')}>{t('dmg')}</button>
                    <button
                        className={`calc-action-btn btn-settings-toggle ${showSettings ? 'active' : ''}`}
                        onClick={() => setShowSettings((s) => !s)}
                    >⚙️</button>
                </div>
                <div className={`calc-settings-drawer ${showSettings ? 'open' : ''}`}>
                    <div className="calc-settings-grid">
                        <div className="calc-input-group">
                            <span className="calc-label">{t('maxHp')}</span>
                            <input type="number" className="calc-settings-input" value={localMax}
                                onChange={(e) => setLocalMax(parseInt(e.target.value, 10) || 0)}/>
                        </div>
                        <div className="calc-input-group">
                            <span className="calc-label">{t('hitDie')}</span>
                            <input type="text" className="calc-settings-input" value={hitDie}
                                onChange={(e) => setHitDie(e.target.value)}/>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

/** Calculator for adding XP and triggering level-up. */
const XPCalculatorModal = ({ isOpen, onClose, xp, maxXp, level, onSave, t }) => {
    const [inputVal, setInputVal]         = useState('');
    const [localXP, setLocalXP]           = useState(xp);
    const [localMaxXP, setLocalMaxXP]     = useState(maxXp);
    const [localLevel, setLocalLevel]     = useState(level);
    const [showSettings, setShowSettings] = useState(false);

    useEffect(() => {
        setLocalXP(xp); setLocalMaxXP(maxXp); setLocalLevel(level); setInputVal('');
    }, [isOpen, xp, maxXp, level]);

    if (!isOpen) return null;

    const addXP = () => {
        const newXP = localXP + (parseInt(inputVal, 10) || 0);
        setLocalXP(newXP); setInputVal('');
        onSave(newXP, localMaxXP, localLevel);
    };

    const handleLevelUp = () => {
        const newXP    = localXP - localMaxXP;
        const newLevel = localLevel + 1;
        const newMaxXP = XP_THRESHOLDS[newLevel + 1] ?? localMaxXP;
        setLocalXP(newXP); setLocalLevel(newLevel); setLocalMaxXP(newMaxXP);
        onSave(newXP, newMaxXP, newLevel);
        onClose();
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content calculator-theme" onClick={(e) => e.stopPropagation()}>
                <div className="calc-header"><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="calc-main-display">
                    <span style={{ fontSize: '24px', display: 'block', color: '#888' }}>{t('level')} {localLevel}</span>
                    <span className="calc-xp-accent">{localXP}</span> / {localMaxXP}
                </div>
                <CalcScreen value={inputVal} onBackspace={() => setInputVal((p) => p.slice(0, -1))}/>
                <CalcNumpad onDigit={(n) => setInputVal((p) => p + n)}/>
                <div className="calc-actions-row">
                    {localXP >= localMaxXP
                        ? <button className="calc-action-btn btn-level-up" onClick={handleLevelUp}>{t('levelUp')}</button>
                        : <button className="calc-action-btn btn-add-xp"   onClick={addXP}>{t('addXp')}</button>
                    }
                    <button
                        className={`calc-action-btn btn-settings-toggle ${showSettings ? 'active' : ''}`}
                        onClick={() => setShowSettings((s) => !s)}
                    >⚙️</button>
                </div>
                <div className={`calc-settings-drawer ${showSettings ? 'open' : ''}`}>
                    <div className="calc-settings-grid">
                        <div className="calc-input-group">
                            <span className="calc-label">{t('maxXp')}</span>
                            <input type="number" className="calc-settings-input" value={localMaxXP}
                                onChange={(e) => setLocalMaxXP(parseInt(e.target.value, 10) || 0)}/>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

/** Calculator for adding or spending coins (pp / gp / sp / cp). */
const MoneyCalculatorModal = ({ isOpen, onClose, wallet, onSave, t }) => {
    const [inputVal, setInputVal]       = useState('');
    const [coin, setCoin]               = useState('gp');
    const [localWallet, setLocalWallet] = useState(wallet);

    useEffect(() => { setLocalWallet(wallet); setInputVal(''); }, [isOpen, wallet]);

    if (!isOpen) return null;

    const update = (type) => {
        const val    = parseInt(inputVal, 10) || 0;
        const newAmt = type === 'add' ? localWallet[coin] + val : Math.max(0, localWallet[coin] - val);
        const newW   = { ...localWallet, [coin]: newAmt };
        setLocalWallet(newW); setInputVal(''); onSave(newW);
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content calculator-theme" onClick={(e) => e.stopPropagation()}>
                <div className="calc-header"><button className="close-btn" onClick={onClose}>×</button></div>
                <div className="calc-main-display" style={{ color: '#ffc107' }}>{localWallet.gp} G</div>
                <div className="calc-coin-row">
                    {COIN_TYPES.map((c) => (
                        <button key={c} className={`calc-coin-btn coin-${c} ${coin === c ? 'active' : ''}`} onClick={() => setCoin(c)}>
                            {c.toUpperCase()} <span>{localWallet[c]}</span>
                        </button>
                    ))}
                </div>
                <CalcScreen value={inputVal} onBackspace={() => setInputVal((p) => p.slice(0, -1))}/>
                <CalcNumpad onDigit={(n) => setInputVal((p) => p + n)}/>
                <div className="calc-actions-row">
                    <button className="calc-action-btn btn-add-xp" onClick={() => update('add')}>{t('add')}</button>
                    <button className="calc-action-btn btn-damage" onClick={() => update('sub')}>{t('remove')}</button>
                </div>
            </div>
        </div>
    );
};

/** Generic single-field text modal (name, race, class, AC, speed, etc.). */
const GenericEditModal = ({ isOpen, onClose, title, value, onSave, t }) => {
    const [val, setVal] = useState(value ?? '');

    useEffect(() => setVal(value ?? ''), [isOpen, value]);

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" style={{ width: '300px' }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{title}</h3>
                    <button className="close-btn" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    <input className="modal-input" value={val} onChange={(e) => setVal(e.target.value)}/>
                </div>
                <div className="modal-footer">
                    <button className="save-btn" onClick={() => { onSave(val); onClose(); }}>{t('save')}</button>
                </div>
            </div>
        </div>
    );
};

/**
 * Spell grimoire modal — browse the full spell list filtered by class and level,
 * toggle individual spells as prepared / unprepared.
 */
const SpellSettingsModal = ({ isOpen, onClose, learnedSpells, onToggleSpell, initialLevelFilter, t, currentSpellsData, toEnglishName }) => {
    const [filterClass, setFilterClass]     = useState('All');
    const [filterLevel, setFilterLevel]     = useState('0');
    const [expandedSpell, setExpandedSpell] = useState(null);

    useEffect(() => {
        if (isOpen && initialLevelFilter !== null) setFilterLevel(initialLevelFilter.toString());
        setExpandedSpell(null);
    }, [isOpen, initialLevelFilter]);

    if (!isOpen) return null;

    const filteredSpells = currentSpellsData.filter((spell) => {
        const classMatch = filterClass === 'All' || spell.classes?.includes(filterClass);
        const levelMatch = filterLevel === 'All' || spell.level.toString() === filterLevel;
        return classMatch && levelMatch;
    });

    // learnedSpells has English objects; name may be Ukrainian — normalize before checking
    const isLearned = (name) => {
        const enName = toEnglishName ? toEnglishName(name) : name;
        return learnedSpells.some((s) => s.name === enName);
    };
    const toggleDesc = (name) => setExpandedSpell((prev) => (prev === name ? null : name));

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content spell-settings-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{t('arcaneGrimoire')}</h3>
                    <button className="close-btn" onClick={onClose}>×</button>
                </div>
                <div className="spell-config-body">
                    <div className="filters-row">
                        <select className="filter-select" value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>
                            {SPELL_CLASSES.map((c) => (
                                <option key={c} value={c}>{c === 'All' ? t('allClasses') : t(c)}</option>
                            ))}
                        </select>
                        <select className="filter-select" value={filterLevel} onChange={(e) => setFilterLevel(e.target.value)}>
                            {SPELL_LEVELS.map((l) => (
                                <option key={l} value={l}>
                                    {l === 'All' ? t('allLevels') : l === '0' ? t('cantrips') : `${t('level')} ${l}`}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="spell-picker-list">
                        {filteredSpells.map((spell) => {
                            const learned    = isLearned(spell.name);
                            const isExpanded = expandedSpell === spell.name;
                            const stats      = getSpellStats(spell);
                            return (
                                <div key={spell.name} className={`spell-picker-item-wrapper ${learned ? 'learned' : ''}`}>
                                    <div className="spell-picker-header" onClick={() => toggleDesc(spell.name)}>
                                        <div className="spi-left">
                                            <span className="spi-name">{spell.name}</span>
                                            <span className="spi-level-tag">{t('lvl')} {spell.level}</span>
                                            {stats.value !== '-' && <span className="spi-dmg-mini">{stats.value}</span>}
                                        </div>
                                        <div className="spi-right">
                                            <button
                                                className={`spi-btn ${learned ? 'prepared' : 'add'}`}
                                                onClick={(e) => { e.stopPropagation(); onToggleSpell(spell); }}
                                            >
                                                {learned ? t('prepared') : t('add')}
                                            </button>
                                            <div className="spi-chevron"><IconChevronDown rotated={isExpanded}/></div>
                                        </div>
                                    </div>
                                    {isExpanded && (
                                        <div className="spell-picker-details">
                                            <div className="spd-meta">
                                                <span><strong>{t('school')}:</strong> {capitalize(spell.school)}</span>
                                                <span><strong>{t('time')}:</strong> {spell.actionType}</span>
                                                <span><strong>{t('range')}:</strong> {spell.range}</span>
                                                <span><strong>{t('dur')}:</strong> {spell.duration}</span>
                                            </div>
                                            <p className="spd-desc">{spell.description}</p>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="save-btn close-grimoire" onClick={onClose}>{t('closeGrimoire')}</button>
                </div>
            </div>
        </div>
    );
};

// ─── Main component ───────────────────────────────────────────────────────────

const Character_info = () => {
    const { t, language } = useLanguage();
    const { id }          = useParams();
    const fileInputRef    = useRef(null);

    // Pick the spell database that matches the active UI language
    const activeSpellsDatabase = language === 'uk' ? spellsDataUk : spellsDataEn;

    // ── Server-synced state ───────────────────────────────────────────────────
    const [character, setCharacter]                 = useState(null);
    const [char, setChar]                           = useState(null);
    const [stats, setStats]                         = useState([]);
    const [skills, setSkills]                       = useState([]);
    const [attacks, setAttacks]                     = useState([]);
    const [attackNotes, setAttackNotes]             = useState('');
    const [featuresNotes, setFeaturesNotes]         = useState('');
    const [inventoryCapacity, setInventoryCapacity] = useState('');
    const [creatureSize, setCreatureSize]           = useState('Medium');
    const [inventory, setInventory]                 = useState('');
    const [treasure, setTreasure]                   = useState('');
    const [notes, setNotes]                         = useState('');
    const [appearance, setAppearance]               = useState('');
    const [goals, setGoals]                         = useState('');

    // ── Spell state ───────────────────────────────────────────────────────────
    // mySpells stores full spell objects locally; only names are persisted to the DB
    const [mySpells, setMySpells]                 = useState([]);
    const [spellSlots, setSpellSlots]             = useState(DEFAULT_SPELL_SLOTS);
    const [modalLevelFilter, setModalLevelFilter] = useState(null);
    const [expandedSpells, setExpandedSpells]     = useState({});

    // ── UI-only state (not persisted to server) ───────────────────────────────
    const [activeTab, setActiveTab]       = useState('attacks');
    const [modals, setModals]             = useState({ stat: false, hp: false, xp: false, money: false, generic: false, spells: false });
    const [selectedStat, setSelectedStat] = useState(null);
    const [genericData, setGenericData]   = useState({ title: '', key: '' });

    // Toast (long rest confirmation)
    const [toast, setToast] = useState('');
    const toastTimer        = useRef(null);
    const notify = (msg) => {
        setToast(msg);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(''), 2600);
    };
    useEffect(() => () => clearTimeout(toastTimer.current), []);

    // Sticky mini-bar appears once the character strip scrolls out of view
    const [topEl, setTopEl] = useState(null);
    const [stuck, setStuck] = useState(false);
    useEffect(() => {
        if (!topEl || typeof IntersectionObserver === 'undefined') return undefined;
        const io = new IntersectionObserver(([entry]) => {
            setStuck(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
        }, { threshold: 0 });
        io.observe(topEl);
        return () => io.disconnect();
    }, [topEl]);

    // ── API layer ─────────────────────────────────────────────────────────────

    /**
     * Single source of truth for applying a server response to local state.
     * Called after every GET and PATCH so the UI always reflects what the DB holds.
     */
    const syncFromResponse = useCallback((data) => {
        setCharacter(data);
        setStats(data.stats   ?? []);
        setChar(data.char     ?? null);
        setSkills(data.skills ?? []);
        setAttacks(data.attacks ?? []);

        // Text fields — only update if the server returned the key
        if (data.attack_notes       !== undefined) setAttackNotes(data.attack_notes);
        if (data.features_notes     !== undefined) setFeaturesNotes(data.features_notes);
        if (data.inventory_capacity !== undefined) setInventoryCapacity(data.inventory_capacity);
        if (data.creature_size      !== undefined) setCreatureSize(data.creature_size);
        if (data.inventory          !== undefined) setInventory(data.inventory);
        if (data.treasure           !== undefined) setTreasure(data.treasure);
        if (data.notes              !== undefined) setNotes(data.notes);
        if (data.appearance         !== undefined) setAppearance(data.appearance);
        if (data.goals              !== undefined) setGoals(data.goals);

        // Always resolve against English DB (canonical). Backward-compat: if name is
        // Ukrainian (legacy data), find English equivalent by index in spellsDataUk.
        if (data.my_spells !== undefined) {
            const resolved = (data.my_spells ?? []).map((name) => {
                const enSpell = spellsDataEn.find((s) => s.name === name);
                if (enSpell) return enSpell;
                const ukIdx = spellsDataUk.findIndex((s) => s.name === name);
                return (ukIdx >= 0 && ukIdx < spellsDataEn.length) ? spellsDataEn[ukIdx] : null;
            }).filter(Boolean);
            setMySpells(resolved);
        }

        // Only replace spell slots if the server returned a non-empty object
        if (data.spell_slots !== undefined && Object.keys(data.spell_slots).length > 0) {
            setSpellSlots(data.spell_slots);
        }
    }, []);

    /** Universal PATCH — accepts any payload, syncs the full response. */
    const patch = useCallback(async (payload) => {
        try {
            const res = await authApi.patch(`/character-info/${id}/`, payload);
            syncFromResponse(res.data);
        } catch (err) {
            console.error('PATCH /character-info error:', err);
        }
    }, [id, syncFromResponse]);

    const updateField = (key, value) => patch({ [key]: value });
    const updateBulk  = (data)       => patch(data);

    // ── Initial data fetch ────────────────────────────────────────────────────

    useEffect(() => {
        authApi
            .get(`/character-info/${id}/`)
            .then((res) => syncFromResponse(res.data))
            .catch((err) => console.error('GET /character-info error:', err));
    }, [id, syncFromResponse]);

    // ── Modal helpers ─────────────────────────────────────────────────────────

    const toggleModal = (name, state) => setModals((prev) => ({ ...prev, [name]: state }));
    const openStat    = (stat)         => { setSelectedStat(stat); toggleModal('stat', true); };
    const openGeneric = (key, title)   => { setGenericData({ key, title }); toggleModal('generic', true); };

    // ── Character actions ─────────────────────────────────────────────────────

    /** Uploads a new avatar via multipart/form-data PATCH. */
    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const formData = new FormData();
        formData.append('avatar', file);
        authApi
            .patch(`/character-info/${id}/`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
            .then((res) => syncFromResponse(res.data))
            .catch((err) => console.error('Avatar upload error:', err.response?.data || err));
    };

    /** Saves updated ability score + saving throw bonus to the server. */
    const updateStat = (newStat) => {
        patch({ [newStat.id]: newStat.val, [`${newStat.id}_save`]: newStat.save });
    };

    /** Toggles a skill proficiency and persists the updated proficiencies array. */
    const toggleSkillProficiency = async (skillName) => {
        if (!character) return;
        const proficiencies = character.proficiencies ?? [];
        const updated = proficiencies.includes(skillName)
            ? proficiencies.filter((n) => n !== skillName)
            : [...proficiencies, skillName];
        try {
            const res = await authApi.patch(`/character-info/${id}/`, { proficiencies: updated });
            setCharacter(res.data);
            setSkills(res.data.skills ?? []);
        } catch (err) {
            console.error('Toggle skill error:', err);
        }
    };

    // ── Attack actions ────────────────────────────────────────────────────────

    const addAttack = () => {
        const updated = [...attacks, { id: Date.now(), name: 'New Attack', bonus: '+0', damage: '1d6 Type' }];
        setAttacks(updated);
        updateField('attacks', updated);
    };

    // Local update on every keystroke; network PATCH deferred to onBlur (see AttackRow)
    // to avoid a request per character and the response echo overwriting in-progress typing.
    const updateAttack = (attackId, field, value) => {
        setAttacks((prev) => prev.map((att) => att.id === attackId ? { ...att, [field]: value } : att));
    };

    const saveAttacks = () => updateField('attacks', attacks);

    const removeAttack = (attackId) => {
        const updated = attacks.filter((att) => att.id !== attackId);
        setAttacks(updated);
        updateField('attacks', updated);
    };

    // ── Spell actions ─────────────────────────────────────────────────────────

    /** Toggles a spell in the prepared list; always persists English spell names to the DB. */
    const toggleSpell = (spell) => {
        // Normalize to English spell object (spell may come from Ukrainian DB)
        let enSpell = spellsDataEn.find((s) => s.name === spell.name);
        if (!enSpell) {
            const ukIdx = spellsDataUk.findIndex((s) => s.name === spell.name);
            enSpell = (ukIdx >= 0 && ukIdx < spellsDataEn.length) ? spellsDataEn[ukIdx] : spell;
        }
        const exists  = mySpells.some((s) => s.name === enSpell.name);
        const updated = exists
            ? mySpells.filter((s) => s.name !== enSpell.name)
            : [...mySpells, enSpell];
        setMySpells(updated);
        updateField('my_spells', updated.map((s) => s.name));
    };

    /** Marks a spell slot bubble as used/unused and saves the full slots object. */
    const toggleSlotUsage = (lvl, index) => {
        setSpellSlots((prev) => {
            const slot    = prev[lvl] ?? { max: 0, used: 0 };
            const newUsed = (index + 1) === slot.used ? index : index + 1;
            const updated = { ...prev, [lvl]: { ...slot, used: newUsed } };
            updateField('spell_slots', updated);
            return updated;
        });
    };

    const toggleSpellExpand      = (name) => setExpandedSpells((prev) => ({ ...prev, [name]: !prev[name] }));
    const openSpellModalForLevel = (lvl)  => { setModalLevelFilter(lvl); toggleModal('spells', true); };

    // ── Spell tier renderer ───────────────────────────────────────────────────

    /**
     * Renders one spell tier block (cantrips or a numbered level).
     * Non-cantrip tiers with zero slots and no spells are hidden entirely.
     */
    const renderSpellTier = (level) => {
        // mySpells stores English objects — map to current display language
        const displaySpells = mySpells.map((enSpell) => {
            if (language !== 'uk') return enSpell;
            const idx = spellsDataEn.findIndex((s) => s.name === enSpell.name);
            return (idx >= 0 && idx < spellsDataUk.length) ? spellsDataUk[idx] : enSpell;
        });
        const tierSpells = displaySpells.filter((s) => s.level === level);
        const slots      = spellSlots[level];
        const isCantrip  = level === 0;

        if (!isCantrip && (!slots || slots.max === 0) && tierSpells.length === 0) return null;

        return (
            <div className="cs-tier" key={level}>
                <div className="cs-tier-head">
                    <span className="cs-badge">{isCantrip ? 'C' : level}</span>
                    <span className="cs-tier-title">{isCantrip ? t('cantrips') : `${t('level')} ${level}`}</span>
                    {!isCantrip && (
                        <div className="cs-slots">
                            {Array.from({ length: 4 }).map((_, i) => (
                                <button
                                    key={i}
                                    className={`cs-slot ${i < (slots?.used || 0) ? 'used' : ''}`}
                                    onClick={() => toggleSlotUsage(level, i)}
                                    aria-label="spell slot"
                                />
                            ))}
                        </div>
                    )}
                    <button className="cs-btn" onClick={() => openSpellModalForLevel(level)}>+</button>
                </div>

                {tierSpells.length === 0
                    ? <div className="cs-empty">{t('noSpells')}</div>
                    : tierSpells.map((spell) => {
                        const isExpanded = expandedSpells[spell.name];
                        const spellStats = getSpellStats(spell);
                        return (
                            <div key={spell.name} className={`cs-spell ${isExpanded ? 'open' : ''}`}>
                                <div className="cs-spell-head" onClick={() => toggleSpellExpand(spell.name)}>
                                    <span className="cs-spell-name">{spell.name}</span>
                                    <span className={`cs-chip ${spellStats.className}`}>{spellStats.value}</span>
                                    <span className="cs-spell-info">{spell.duration || 'Instant'}</span>
                                    <span className="cs-spell-info">{spell.range || 'Touch'}</span>
                                </div>
                                {isExpanded && (
                                    <div className="cs-spell-body">
                                        <div className="cs-meta">
                                            <span>{capitalize(spell.school)}</span>
                                            <span>{spell.components?.join(', ').toUpperCase()}</span>
                                            <span>{spell.actionType}</span>
                                        </div>
                                        <p>{spell.description}</p>
                                        <button className="cs-btn cs-wide" onClick={() => toggleSpell(spell)}>
                                            {t('unprepare')}
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })
                }
            </div>
        );
    };

    // ── Long rest: full HP, all spell slots back, -1 exhaustion ──────────────
    const longRest = () => {
        if (!char) return;
        const resetSlots = Object.fromEntries(
            Object.entries(spellSlots).map(([k, v]) => [k, { ...v, used: 0 }]),
        );
        setSpellSlots(resetSlots);
        patch({
            hp_current:  char.hpMax,
            exhaustion:  Math.max(0, (parseInt(char.exhaustion, 10) || 0) - 1),
            spell_slots: resetSlots,
        });
        notify(t('restDone'));
    };

    // ── Derived values ────────────────────────────────────────────────────────

    // XP bar fill as a percentage, capped at 100
    const xpPerc = Math.min(((char?.xp ?? 0) / (char?.maxXp || 300)) * 100, 100);

    const hpPct   = char?.hpMax > 0 ? char.hpCurrent / char.hpMax : 0;
    const hpState = hpPct <= 0.25 ? 'crit' : hpPct <= 0.5 ? 'low' : '';

    // Passive scores = 10 + the skill's total bonus (server already adds proficiency)
    const passive = (skillName) => 10 + (parseInt(skills.find((s) => s.n === skillName)?.v, 10) || 0);

    const skillLabel = (s) => t(SKILL_NAME_TO_KEY[s.n] ?? s.n);

    const TABS = [
        { id: 'attacks',    label: t('tabAttacks') },
        { id: 'skills',     label: t('skillsTitle') },
        { id: 'inventory',  label: t('tabItems')   },
        { id: 'appearance', label: t('tabLook')    },
        { id: 'goals',      label: t('tabGoals')   },
        { id: 'notes',      label: t('tabNotes')   },
        { id: 'spells',     label: t('tabSpells')  },
    ];

    // Values edited through the generic modal live either in `char` (ac, speed…)
    // or on the character itself (name, race, class_type)
    const genericValue = char?.[genericData.key] ?? character?.[genericData.key];

    // ── Loading guard ─────────────────────────────────────────────────────────

    if (!character || !char || !stats.length) return <p>Loading...</p>;

    // ── Ability block ─────────────────────────────────────────────────────────

    const renderAbility = (abilityId) => {
        const stat = stats.find((s) => s.id === abilityId);
        if (!stat) return null;
        const abilitySkills = skills.filter((s) => s.id === abilityId);
        return (
            <section className="ability" key={stat.id}>
                <div className="ability-head">
                    <h2>{t(statKey(stat.id))}</h2>
                    <hr />
                    <div className="score" {...press(() => openStat(stat))}>{stat.val}</div>
                </div>

                <div className="row">
                    <div className="chk" {...press(() => openStat(stat))}>
                        <span>{t('check')}</span>
                        <b>{fmt(stat.mod)}</b>
                    </div>
                    <div className="chk save" {...press(() => openStat(stat))}>
                        <i className="dot"></i>
                        <span>{t('savingThrow')}</span>
                        <b>{fmt(stat.save)}</b>
                    </div>
                </div>

                {abilitySkills.map((skill) => (
                    <div className="skill" key={skill.n} {...press(() => toggleSkillProficiency(skill.n))}>
                        <i className={`dot ${skill.proof ? 'on' : ''}`}></i>
                        <span>{skillLabel(skill)}</span>
                        <b>{fmt(skill.v)}</b>
                    </div>
                ))}
            </section>
        );
    };

    // ── Render ────────────────────────────────────────────────────────────────

    return (
        <div className={`char-info-wrapper ${language === 'uk' ? 'lang-uk' : ''}`}>
            <Header />

            <div className="fit-plain">
                {/* ── Character strip ── */}
                <div className="top" ref={setTopEl}>
                    <div
                        className="avatar" role="button" tabIndex={0}
                        onClick={() => fileInputRef.current.click()}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current.click(); } }}
                    >
                        <input type="file" accept="image/*" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImageUpload}/>
                        <img
                            src={character.avatar || '/assets/icons/profile.svg'} alt="Avatar"
                            onError={(e) => { e.target.src = '/assets/icons/profile.svg'; }}
                        />
                    </div>

                    <div className="who">
                        <h1 {...press(() => openGeneric('name', t('characterName')))}>{character.name}</h1>
                        <p>
                            <span {...press(() => openGeneric('race', t('race')))}>{character.race || t('race')}</span>
                            {' - '}
                            <span {...press(() => openGeneric('class_type', t('charClass')))}>{character.class_type || t('charClass')}</span>
                        </p>
                        <div className="xp" {...press(() => toggleModal('xp', true))}>
                            <span className="lvl">{character.level}{t('lvl')}</span>
                            <span className="bar" style={{ background: `linear-gradient(90deg, rgba(224,48,43,.6) ${xpPerc}%, transparent ${xpPerc}%)` }}>
                                {char.xp}/{char.maxXp}
                            </span>
                        </div>
                    </div>

                    <div className="armor" {...press(() => openGeneric('ac', t('armorClass')))} title={t('armorClass')}>{char.ac}</div>
                    <div className="stat" {...press(() => openGeneric('speed', t('speed')))}><b>{char.speed}</b><span>{t('speed')}</span></div>
                    <div className="stat" {...press(() => openGeneric('prof', t('proficiency')))}><b>{fmt(char.prof)}</b><span>{t('proficiency')}</span></div>
                    <div className="coin" {...press(() => toggleModal('money', true))}><i>$</i><span>{char.wallet?.gp ?? 0}</span></div>
                    <button className="rest" onClick={longRest} title={t('longRest')} aria-label={t('longRest')}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /><path d="M17 3v4M15 5h4" /></svg>
                    </button>
                    <div className={`hp ${hpState}`} {...press(() => toggleModal('hp', true))}>
                        <img src="/assets/icons/Hp.svg" alt="HP" />
                        <span>{char.hpCurrent} / {char.hpMax}</span>
                    </div>
                </div>

                <main>
                    {/* Column 1 */}
                    <div className="col">
                        {ABILITY_COLUMNS[0].map(renderAbility)}
                    </div>

                    {/* Column 2 */}
                    <div className="col">
                        {ABILITY_COLUMNS[1].map(renderAbility)}

                        <section className="passive">
                            <h3>{t('passiveSenses')}</h3>
                            <div className="p-row"><b>{passive('Perception')}</b><span>{t('passivePerception')}</span></div>
                            <div className="p-row"><b>{passive('Insight')}</b><span>{t('passiveInsight')}</span></div>
                            <div className="p-row"><b>{passive('Investigation')}</b><span>{t('passiveInvestigation')}</span></div>
                        </section>
                    </div>

                    {/* Right panel */}
                    <div className="right">
                        <div className="quick quick-3">
                            <div className="q" {...press(() => openGeneric('initiative', t('initiative')))}><b>{fmt(char.initiative)}</b>{t('initiative')}</div>
                            <div className="q" {...press(() => openGeneric('inspiration', t('inspiration')))}><b>{char.inspiration}</b>{t('inspiration')}</div>
                            <div className="q" {...press(() => openGeneric('exhaustion', t('exhaustion')))}>
                                <b style={{ color: char.exhaustion > 0 ? '#ef5350' : undefined }}>{char.exhaustion}</b>{t('exhaustion')}
                            </div>
                        </div>

                        <nav className="tabs" role="tablist">
                            {TABS.map(({ id: tabId, label }) => (
                                <button key={tabId} role="tab" aria-selected={activeTab === tabId} onClick={() => setActiveTab(tabId)}>
                                    {label}
                                </button>
                            ))}
                        </nav>

                        <div className="panel">

                            {/* Attacks */}
                            {activeTab === 'attacks' && (
                                <>
                                    <div className="cs-atk-grid cs-atk-grid-4 cs-head">
                                        <span>{t('atkName')}</span>
                                        <span className="cs-center">{t('atkBonus')}</span>
                                        <span>{t('atkDamage')}</span>
                                        <button className="cs-btn" onClick={addAttack}>+</button>
                                    </div>
                                    {attacks.map((att) => (
                                        <AttackRow key={att.id} attack={att} onUpdate={updateAttack} onCommit={saveAttacks} onRemove={removeAttack}/>
                                    ))}

                                    {/* Saved on blur — avoids a PATCH request on every keystroke */}
                                    <h4>{t('atkAndSpellcasting')}</h4>
                                    <textarea className="cs-textarea" value={attackNotes}
                                        onChange={(e) => setAttackNotes(e.target.value)}
                                        onBlur={() => updateField('attack_notes', attackNotes)}/>

                                    <h5>{t('featuresAndTraits')}</h5>
                                    <textarea className="cs-textarea" value={featuresNotes}
                                        onChange={(e) => setFeaturesNotes(e.target.value)}
                                        onBlur={() => updateField('features_notes', featuresNotes)}/>
                                </>
                            )}

                            {/* Skills (all in one list) */}
                            {activeTab === 'skills' && (
                                <div className="cs-list">
                                    {skills.map((s) => (
                                        <div className="cs-skill" key={s.n} {...press(() => toggleSkillProficiency(s.n))}>
                                            <i className={`dot ${s.proof ? 'on' : ''}`}></i>
                                            <span className="cs-skill-name">{skillLabel(s)}</span>
                                            <span className="cs-skill-ab">{t(statKey(s.id)).slice(0, 3).toUpperCase()}</span>
                                            <b>{fmt(s.v)}</b>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Items */}
                            {activeTab === 'inventory' && (
                                <>
                                    <div className="cs-top-row">
                                        <div className="cs-field">
                                            <label>{t('carryingCapacity')}</label>
                                            <input type="text" className="cs-input" value={inventoryCapacity}
                                                placeholder={t('carryingCapacity')}
                                                onChange={(e) => setInventoryCapacity(e.target.value)}
                                                onBlur={() => updateField('inventory_capacity', inventoryCapacity)}/>
                                        </div>
                                        <div className="cs-field">
                                            <label>{t('size')}</label>
                                            <select className="cs-select" value={creatureSize}
                                                onChange={(e) => { setCreatureSize(e.target.value); updateField('creature_size', e.target.value); }}
                                            >
                                                {CREATURE_SIZES.map(({ value, key }) => (
                                                    <option key={value} value={value}>{t(key)}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <h4>{t('equipment')}</h4>
                                    <textarea className="cs-textarea cs-mid" value={inventory}
                                        placeholder={t('phEquipment')}
                                        onChange={(e) => setInventory(e.target.value)}
                                        onBlur={() => updateField('inventory', inventory)}/>

                                    <h4>{t('treasures')}</h4>
                                    <textarea className="cs-textarea cs-mid" value={treasure}
                                        placeholder={t('phTreasures')}
                                        onChange={(e) => setTreasure(e.target.value)}
                                        onBlur={() => updateField('treasure', treasure)}/>
                                </>
                            )}

                            {/* Appearance */}
                            {activeTab === 'appearance' && (
                                <textarea className="cs-textarea cs-tall" value={appearance} placeholder={t('phLook')}
                                    onChange={(e) => setAppearance(e.target.value)}
                                    onBlur={() => updateField('appearance', appearance)}/>
                            )}

                            {/* Goals */}
                            {activeTab === 'goals' && (
                                <textarea className="cs-textarea cs-tall" value={goals} placeholder={t('phGoals')}
                                    onChange={(e) => setGoals(e.target.value)}
                                    onBlur={() => updateField('goals', goals)}/>
                            )}

                            {/* Notes */}
                            {activeTab === 'notes' && (
                                <textarea className="cs-textarea cs-tall" value={notes} placeholder={t('phNotes')}
                                    onChange={(e) => setNotes(e.target.value)}
                                    onBlur={() => updateField('notes', notes)}/>
                            )}

                            {/* Spells */}
                            {activeTab === 'spells' && (
                                <>
                                    {SPELL_TIER_LEVELS.map((lvl) => renderSpellTier(lvl))}
                                    <button className="cs-btn cs-wide" onClick={() => openSpellModalForLevel('All')}>
                                        {t('openGrimoire')}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </main>
            </div>

            {/* Sticky mini-bar: shows once the character strip has scrolled away */}
            <div className={`mini-bar ${stuck ? 'on' : ''}`} aria-hidden={!stuck}>
                <div className="mini-who">
                    <img src={character.avatar || '/assets/icons/profile.svg'} alt="" />
                    <b>{character.name}</b>
                    <span>{character.race} · {character.class_type} · {character.level}{t('lvl')}</span>
                </div>
                <div className="mini-stats">
                    <button className="mini-pill" tabIndex={stuck ? 0 : -1} onClick={() => openGeneric('ac', t('armorClass'))} title={t('armorClass')}>{t('ac')} {char.ac}</button>
                    <button className={`mini-pill mini-hp ${hpState}`} tabIndex={stuck ? 0 : -1} onClick={() => toggleModal('hp', true)} title="HP">♥ {char.hpCurrent}/{char.hpMax}</button>
                    <span className="mini-pill mini-static">{t('initiative')} {fmt(char.initiative)}</span>
                    <span className="mini-pill mini-static">{t('speed')} {char.speed}</span>
                    <button className="mini-pill" tabIndex={stuck ? 0 : -1} onClick={longRest} title={t('longRest')} aria-label={t('longRest')}>☾</button>
                </div>
            </div>

            {toast && <div className="cs-toast" role="status">{toast}</div>}

            {/* ── Modals ── */}
            <StatModal
                isOpen={modals.stat} onClose={() => toggleModal('stat', false)}
                stat={selectedStat}  onSave={updateStat} t={t}
            />
            <HPCalculatorModal
                isOpen={modals.hp} onClose={() => toggleModal('hp', false)}
                currentHP={char.hpCurrent} maxHP={char.hpMax} t={t}
                onSave={(hpCurrent, hpMax) => updateBulk({ hp_current: hpCurrent, hp_max: hpMax })}
            />
            <XPCalculatorModal
                isOpen={modals.xp} onClose={() => toggleModal('xp', false)}
                xp={char.xp} maxXp={char.maxXp} level={char.level} t={t}
                onSave={(xp, max_xp, level) => updateBulk({ xp, max_xp, level })}
            />
            <MoneyCalculatorModal
                isOpen={modals.money} onClose={() => toggleModal('money', false)}
                wallet={char.wallet} t={t} onSave={(wallet) => updateField('wallet', wallet)}
            />
            <GenericEditModal
                isOpen={modals.generic} onClose={() => toggleModal('generic', false)}
                title={genericData.title} value={genericValue} t={t}
                onSave={(v) => updateField(genericData.key, v)}
            />
            <SpellSettingsModal
                isOpen={modals.spells}
                onClose={() => toggleModal('spells', false)}
                learnedSpells={mySpells}
                onToggleSpell={toggleSpell}
                initialLevelFilter={modalLevelFilter}
                t={t}
                currentSpellsData={activeSpellsDatabase}
                toEnglishName={(name) => {
                    if (spellsDataEn.some((s) => s.name === name)) return name;
                    const ukIdx = spellsDataUk.findIndex((s) => s.name === name);
                    return (ukIdx >= 0 && ukIdx < spellsDataEn.length) ? spellsDataEn[ukIdx].name : name;
                }}
            />

            <Footer />
        </div>
    );
};

export default Character_info;
