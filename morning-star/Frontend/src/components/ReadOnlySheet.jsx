import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import Header from './Header';
import Footer from './Footer';
import '../styles/Character_style.css';
import spellsDataEn from '../data/spells.json';
import spellsDataUk from '../data/spells-ukr.json';

/*
 * Read-only character sheet in the same layout as Character_info.
 * Used by SharedCharacter (public link) and MasterCharacterView (DM peeks at a player).
 * `character` is the CharacterSerializer payload (stats / skills / char + text fields).
 */

const SKILL_NAME_TO_KEY = {
    'Athletics': 'athletics', 'Acrobatics': 'acrobatics', 'Sleight of Hand': 'sleight',
    'Stealth': 'stealth', 'Arcana': 'arcana', 'History': 'history',
    'Investigation': 'investigation', 'Insight': 'insight', 'Medicine': 'medicine',
    'Perception': 'perception', 'Deception': 'deception', 'Persuasion': 'persuasion',
    'Nature': 'nature', 'Religion': 'religion', 'Animal Handling': 'animalHandling',
    'Survival': 'survival', 'Intimidation': 'intimidation', 'Performance': 'performance',
};

const ABILITY_COLUMNS = [['str', 'con', 'int', 'chr'], ['dex', 'wis']];

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const statKey    = (id) => (id === 'chr' ? 'cha' : id);
const fmt = (n) => {
    const v = parseInt(n, 10);
    if (Number.isNaN(v)) return String(n ?? '');
    return v >= 0 ? `+${v}` : `${v}`;
};

const ReadOnlyText = ({ text }) => (
    <p className="cs-readonly">{text || '—'}</p>
);

const ReadOnlySheet = ({ character, banner }) => {
    const { t, language } = useLanguage();
    const [activeTab, setActiveTab]           = useState('attacks');
    const [expandedSpells, setExpandedSpells] = useState({});

    const { char = {}, stats = [], skills = [] } = character;

    const xpPerc  = Math.min(((char.xp ?? 0) / (char.maxXp || 300)) * 100, 100);
    const hpPct   = char.hpMax > 0 ? char.hpCurrent / char.hpMax : 0;
    const hpState = hpPct <= 0.25 ? 'crit' : hpPct <= 0.5 ? 'low' : '';
    const passive = (name) => 10 + (parseInt(skills.find((s) => s.n === name)?.v, 10) || 0);
    const skillLabel = (s) => t(SKILL_NAME_TO_KEY[s.n] ?? s.n);

    // my_spells stores English names — match against EN db, then swap to UK if needed
    const resolvedSpells = spellsDataEn
        .filter((s) => (character.my_spells ?? []).includes(s.name))
        .map((enSpell) => {
            if (language !== 'uk') return enSpell;
            const idx = spellsDataEn.findIndex((s) => s.name === enSpell.name);
            return (idx >= 0 && idx < spellsDataUk.length) ? spellsDataUk[idx] : enSpell;
        });

    const renderAbility = (abilityId) => {
        const stat = stats.find((s) => s.id === abilityId);
        if (!stat) return null;
        return (
            <section className="ability" key={stat.id}>
                <div className="ability-head">
                    <h2>{t(statKey(stat.id))}</h2>
                    <hr />
                    <div className="score">{stat.val}</div>
                </div>
                <div className="row">
                    <div className="chk"><span>{t('check')}</span><b>{fmt(stat.mod)}</b></div>
                    <div className="chk save"><i className="dot"></i><span>{t('savingThrow')}</span><b>{fmt(stat.save)}</b></div>
                </div>
                {skills.filter((s) => s.id === abilityId).map((skill) => (
                    <div className="skill" key={skill.n}>
                        <i className={`dot ${skill.proof ? 'on' : ''}`}></i>
                        <span>{skillLabel(skill)}</span>
                        <b>{fmt(skill.v)}</b>
                    </div>
                ))}
            </section>
        );
    };

    const renderSpellTier = (level) => {
        const tierSpells = resolvedSpells.filter((s) => s.level === level);
        const slots      = (character.spell_slots ?? {})[level];
        const isCantrip  = level === 0;
        if (!isCantrip && (!slots || slots.max === 0) && tierSpells.length === 0) return null;
        return (
            <div className="cs-tier" key={level}>
                <div className="cs-tier-head">
                    <span className="cs-badge">{isCantrip ? 'C' : level}</span>
                    <span className="cs-tier-title">{isCantrip ? t('cantrips') : `${t('level')} ${level}`}</span>
                    {!isCantrip && slots && (
                        <div className="cs-slots">
                            {Array.from({ length: 4 }).map((_, i) => (
                                <span key={i} className={`cs-slot ${i < (slots.used || 0) ? 'used' : ''}`} />
                            ))}
                        </div>
                    )}
                </div>
                {tierSpells.length === 0
                    ? <div className="cs-empty">{t('noSpells')}</div>
                    : tierSpells.map((spell) => {
                        const isExpanded = expandedSpells[spell.name];
                        return (
                            <div key={spell.name} className={`cs-spell ${isExpanded ? 'open' : ''}`}>
                                <div className="cs-spell-head cs-spell-head-3"
                                    onClick={() => setExpandedSpells((p) => ({ ...p, [spell.name]: !p[spell.name] }))}>
                                    <span className="cs-spell-name">{spell.name}</span>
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
                                    </div>
                                )}
                            </div>
                        );
                    })}
            </div>
        );
    };

    const TABS = [
        { id: 'attacks',    label: t('tabAttacks') },
        { id: 'skills',     label: t('skillsTitle') },
        { id: 'inventory',  label: t('tabItems')   },
        { id: 'appearance', label: t('tabLook')    },
        { id: 'goals',      label: t('tabGoals')   },
        { id: 'notes',      label: t('tabNotes')   },
        { id: 'spells',     label: t('tabSpells')  },
    ];

    return (
        <div className={`char-info-wrapper cs-readonly-sheet ${language === 'uk' ? 'lang-uk' : ''}`}>
            <Header />

            {banner && <div className="cs-banner">{banner}</div>}

            <div className="fit-plain">
                <div className="top">
                    <div className="avatar">
                        <img
                            src={character.avatar || '/assets/icons/profile.svg'} alt="Avatar"
                            onError={(e) => { e.target.src = '/assets/icons/profile.svg'; }}
                        />
                    </div>
                    <div className="who">
                        <h1>{character.name}</h1>
                        <p><span>{character.race || '—'}</span>{' - '}<span>{character.class_type || '—'}</span></p>
                        <div className="xp">
                            <span className="lvl">{character.level}{t('lvl')}</span>
                            <span className="bar" style={{ background: `linear-gradient(90deg, rgba(224,48,43,.6) ${xpPerc}%, transparent ${xpPerc}%)` }}>
                                {char.xp}/{char.maxXp}
                            </span>
                        </div>
                    </div>
                    <div className="armor" title={t('armorClass')}>{char.ac}</div>
                    <div className="stat"><b>{char.speed}</b><span>{t('speed')}</span></div>
                    <div className="stat"><b>{fmt(char.prof)}</b><span>{t('proficiency')}</span></div>
                    <div className="coin"><i>$</i><span>{char.wallet?.gp ?? 0}</span></div>
                    <div className={`hp ${hpState}`}>
                        <img src="/assets/icons/Hp.svg" alt="HP" />
                        <span>{char.hpCurrent} / {char.hpMax}</span>
                    </div>
                </div>

                <main>
                    <div className="col">{ABILITY_COLUMNS[0].map(renderAbility)}</div>
                    <div className="col">
                        {ABILITY_COLUMNS[1].map(renderAbility)}
                        <section className="passive">
                            <h3>{t('passiveSenses')}</h3>
                            <div className="p-row"><b>{passive('Perception')}</b><span>{t('passivePerception')}</span></div>
                            <div className="p-row"><b>{passive('Insight')}</b><span>{t('passiveInsight')}</span></div>
                            <div className="p-row"><b>{passive('Investigation')}</b><span>{t('passiveInvestigation')}</span></div>
                        </section>
                    </div>

                    <div className="right">
                        <div className="quick quick-3">
                            <div className="q"><b>{fmt(char.initiative)}</b>{t('initiative')}</div>
                            <div className="q"><b>{char.inspiration}</b>{t('inspiration')}</div>
                            <div className="q"><b style={{ color: char.exhaustion > 0 ? '#ef5350' : undefined }}>{char.exhaustion}</b>{t('exhaustion')}</div>
                        </div>

                        <nav className="tabs" role="tablist">
                            {TABS.map(({ id, label }) => (
                                <button key={id} role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)}>
                                    {label}
                                </button>
                            ))}
                        </nav>

                        <div className="panel">
                            {activeTab === 'attacks' && (
                                <>
                                    <div className="cs-atk-grid cs-atk-grid-3 cs-head">
                                        <span>{t('atkName')}</span>
                                        <span className="cs-center">{t('atkBonus')}</span>
                                        <span>{t('atkDamage')}</span>
                                    </div>
                                    {(character.attacks ?? []).map((att) => (
                                        <div className="cs-atk" key={att.id}>
                                            <div className="cs-atk-grid cs-atk-grid-3">
                                                <span className="cs-box">{att.name}</span>
                                                <span className="cs-box cs-center">{att.bonus}</span>
                                                <span className="cs-box">{att.damage}</span>
                                            </div>
                                        </div>
                                    ))}
                                    <h4>{t('atkAndSpellcasting')}</h4>
                                    <ReadOnlyText text={character.attack_notes} />
                                    <h5>{t('featuresAndTraits')}</h5>
                                    <ReadOnlyText text={character.features_notes} />
                                </>
                            )}

                            {activeTab === 'skills' && (
                                <div className="cs-list">
                                    {skills.map((s) => (
                                        <div className="cs-skill" key={s.n}>
                                            <i className={`dot ${s.proof ? 'on' : ''}`}></i>
                                            <span className="cs-skill-name">{skillLabel(s)}</span>
                                            <span className="cs-skill-ab">{t(statKey(s.id)).slice(0, 3).toUpperCase()}</span>
                                            <b>{fmt(s.v)}</b>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {activeTab === 'inventory' && (
                                <>
                                    <h4>{t('equipment')}</h4>
                                    <ReadOnlyText text={character.inventory} />
                                    <h4>{t('treasures')}</h4>
                                    <ReadOnlyText text={character.treasure} />
                                </>
                            )}

                            {activeTab === 'appearance' && <ReadOnlyText text={character.appearance} />}
                            {activeTab === 'goals'      && <ReadOnlyText text={character.goals} />}
                            {activeTab === 'notes'      && <ReadOnlyText text={character.notes} />}

                            {activeTab === 'spells' && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => renderSpellTier(lvl))}
                        </div>
                    </div>
                </main>
            </div>

            <Footer />
        </div>
    );
};

export default ReadOnlySheet;
