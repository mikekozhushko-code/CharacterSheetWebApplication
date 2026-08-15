import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';
import '../styles/guide.css';

import racesEn from '../data/races.json';
import racesUk from '../data/races-ukr.json';
import classesEn from '../data/classes.json';
import classesUk from '../data/classes-ukr.json';
import backgroundsEn from '../data/backgrounds.json';
import backgroundsUk from '../data/backgrounds-ukr.json';
import glossaryEn from '../data/glossary.json';
import glossaryUk from '../data/glossary-ukr.json';
import { splitGlossaryText } from '../utils/glossary';

const STEP_COUNT = 9;

const CharacterGuide = () => {
    const { language } = useLanguage();
    const uk = language === 'uk';

    const races       = uk ? racesUk       : racesEn;
    const classes     = uk ? classesUk     : classesEn;
    const backgrounds = uk ? backgroundsUk : backgroundsEn;
    const glossary    = uk ? glossaryUk    : glossaryEn;

    const [tab, setTab] = useState('wizard'); // 'wizard' | 'reference'
    const [step, setStep] = useState(0);

    const [expandedRace, setExpandedRace] = useState(null);
    const [expandedClass, setExpandedClass] = useState(null);
    const [expandedBackground, setExpandedBackground] = useState(null);

    const [refCategory, setRefCategory] = useState('races'); // 'races' | 'classes' | 'backgrounds'
    const [refExpanded, setRefExpanded] = useState(null);

    const stepTitles = uk
        ? ['Вступ', 'Раса', 'Клас', 'Передісторія', 'Характеристики', 'Похідні параметри', 'Останні штрихи', 'Приклад', 'Готово!']
        : ['Intro', 'Race', 'Class', 'Background', 'Ability Scores', 'Derived Stats', 'Finishing Touches', 'Example', 'Ready!'];

    const next = () => setStep(s => Math.min(STEP_COUNT - 1, s + 1));
    const prev = () => setStep(s => Math.max(0, s - 1));

    return (
        <div className="guide-wrapper">
            <Header />

            <main className="guide-main">
                <h1 className="guide-title">📖 {uk ? 'Гайд для новачків: Створення персонажа' : "Beginner's Guide: Character Creation"}</h1>
                <p className="guide-subtitle">
                    {uk
                        ? 'Покроковий гайд плюс повний довідник по базових расах, класах і передісторіях D&D 5e.'
                        : 'A step-by-step walkthrough plus a full reference for the core D&D 5e races, classes, and backgrounds.'}
                </p>

                <div className="guide-tabs">
                    <button className={`guide-tab ${tab === 'wizard' ? 'active' : ''}`} onClick={() => setTab('wizard')}>
                        🧭 {uk ? 'Покроковий гайд' : 'Step-by-Step Guide'}
                    </button>
                    <button className={`guide-tab ${tab === 'reference' ? 'active' : ''}`} onClick={() => setTab('reference')}>
                        📚 {uk ? 'Довідник' : 'Reference'}
                    </button>
                    <button className={`guide-tab ${tab === 'leveling' ? 'active' : ''}`} onClick={() => setTab('leveling')}>
                        📈 {uk ? 'Прокачка' : 'Leveling Up'}
                    </button>
                </div>

                {tab === 'wizard' && (
                    <div className="guide-wizard">
                        <div className="guide-steps-nav">
                            {stepTitles.map((title, i) => (
                                <button
                                    key={i}
                                    className={`guide-step-dot ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`}
                                    onClick={() => setStep(i)}
                                    title={title}
                                >
                                    <span className="dot-num">{i + 1}</span>
                                    <span className="dot-label">{title}</span>
                                </button>
                            ))}
                        </div>

                        <div className="guide-step-content">

                            {step === 0 && (
                                <section>
                                    <h2>{uk ? '1. З чого почати' : '1. Where to start'}</h2>
                                    <p>
                                        {uk
                                            ? 'Створення персонажа D&D 5e складається з кількох кроків. Цей гайд проведе вас через кожен з них по черзі: раса, клас, передісторія, характеристики, похідні параметри (HP, AC та інше) і останні штрихи. Наприкінці ви отримаєте посилання, щоб перейти безпосередньо до створення персонажа в застосунку.'
                                            : "Creating a D&D 5e character comes down to a handful of steps. This guide walks you through each one in order: race, class, background, ability scores, derived stats (HP, AC, etc.), and finishing touches. At the end you'll get a link straight to the character creator in the app."}
                                    </p>
                                    <ul className="guide-checklist">
                                        <li>{uk ? 'Раса — визначає вроджені риси та бонуси характеристик' : 'Race — defines innate traits and ability score bonuses'}</li>
                                        <li>{uk ? 'Клас — визначає бойову роль, здібності та заклинання' : 'Class — defines combat role, abilities, and spellcasting'}</li>
                                        <li>{uk ? 'Передісторія — минуле персонажа, навички та спорядження' : 'Background — your character’s past, skills, and gear'}</li>
                                        <li>{uk ? 'Характеристики — шість базових чисел, що описують тіло і розум' : 'Ability scores — the six core numbers describing body and mind'}</li>
                                        <li>{uk ? 'Похідні параметри — HP, КЗ, ініціатива, бонус майстерності' : 'Derived stats — HP, AC, initiative, proficiency bonus'}</li>
                                        <li>{uk ? 'Останні штрихи — характер, спорядження, ім’я та зовнішність' : 'Finishing touches — personality, equipment, name, and appearance'}</li>
                                    </ul>
                                    <p className="guide-tip">
                                        💡 {uk
                                            ? 'Порада: не існує "неправильного" вибору. Обирайте те, що звучить цікаво для вас — механіка підлаштується.'
                                            : "Tip: there's no \"wrong\" choice. Pick whatever sounds fun to you — the mechanics will follow."}
                                    </p>
                                </section>
                            )}

                            {step === 1 && (
                                <section>
                                    <h2>{uk ? '2. Оберіть расу' : '2. Choose a race'}</h2>
                                    <p>{uk
                                        ? 'Раса дає бонуси до характеристик, швидкість руху, розмір і особливі вроджені здібності (наприклад, темнозір чи стійкість до магії). Натисніть на картку, щоб побачити повні деталі.'
                                        : 'Your race grants ability score bonuses, walking speed, size, and special innate traits (like darkvision or resistance to magic). Click a card to see full details.'}</p>
                                    <div className="guide-card-grid">
                                        {races.map(r => (
                                            <div
                                                key={r.id}
                                                className={`guide-card ${expandedRace === r.id ? 'expanded' : ''}`}
                                                onClick={() => setExpandedRace(expandedRace === r.id ? null : r.id)}
                                            >
                                                <div className="guide-card-head">
                                                    <span className="guide-card-emoji">{r.emoji}</span>
                                                    <span className="guide-card-name">{r.name}</span>
                                                </div>
                                                <div className="guide-card-sub">{r.abilityScoreIncrease}</div>
                                                {expandedRace === r.id && <RaceDetail race={r} uk={uk} glossary={glossary} />}
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {step === 2 && (
                                <section>
                                    <h2>{uk ? '3. Оберіть клас' : '3. Choose a class'}</h2>
                                    <p>{uk
                                        ? 'Клас — це ваша професія і бойова роль: воїн, чарівник, розбійник тощо. Він визначає ваш максимум здоров’я, володіння зброєю й обладунками, а також ключові здібності. Натисніть на картку для деталей.'
                                        : 'Your class is your profession and combat role: fighter, wizard, rogue, and so on. It determines your hit points, weapon and armor proficiencies, and key abilities. Click a card for details.'}</p>
                                    <div className="guide-card-grid">
                                        {classes.map(c => (
                                            <div
                                                key={c.id}
                                                className={`guide-card ${expandedClass === c.id ? 'expanded' : ''}`}
                                                onClick={() => setExpandedClass(expandedClass === c.id ? null : c.id)}
                                            >
                                                <div className="guide-card-head">
                                                    <span className="guide-card-emoji">{c.emoji}</span>
                                                    <span className="guide-card-name">{c.name}</span>
                                                </div>
                                                <div className="guide-card-sub">{c.hitDie} · {c.primaryAbility}</div>
                                                {expandedClass === c.id && <ClassDetail cls={c} uk={uk} glossary={glossary} />}
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {step === 3 && (
                                <section>
                                    <h2>{uk ? '4. Оберіть передісторію' : '4. Choose a background'}</h2>
                                    <p>{uk
                                        ? 'Передісторія розповідає, ким ви були до того, як стали пригодником. Вона дає володіння навичками, інструментами, мовами і стартове спорядження, а також особливу властивість.'
                                        : 'Your background tells the story of who you were before becoming an adventurer. It grants skill proficiencies, tools, languages, starting equipment, and a special feature.'}</p>
                                    <div className="guide-card-grid">
                                        {backgrounds.map(b => (
                                            <div
                                                key={b.id}
                                                className={`guide-card ${expandedBackground === b.id ? 'expanded' : ''}`}
                                                onClick={() => setExpandedBackground(expandedBackground === b.id ? null : b.id)}
                                            >
                                                <div className="guide-card-head">
                                                    <span className="guide-card-emoji">{b.emoji}</span>
                                                    <span className="guide-card-name">{b.name}</span>
                                                </div>
                                                <div className="guide-card-sub">{b.skillProficiencies.join(', ')}</div>
                                                {expandedBackground === b.id && <BackgroundDetail bg={b} uk={uk} glossary={glossary} />}
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {step === 4 && <AbilityScoresStep uk={uk} />}
                            {step === 5 && <DerivedStatsStep uk={uk} />}
                            {step === 6 && <FinishingTouchesStep uk={uk} />}
                            {step === 7 && <WorkedExampleStep uk={uk} />}

                            {step === 8 && (
                                <section className="guide-ready">
                                    <h2>🎉 {uk ? 'Готово!' : 'Ready!'}</h2>
                                    <p>
                                        {uk
                                            ? 'Тепер у вас є все необхідне: раса, клас, передісторія, характеристики і трохи характеру. Час втілити персонажа в застосунку!'
                                            : "You now have everything you need: race, class, background, ability scores, and a bit of personality. Time to bring your character to life in the app!"}
                                    </p>
                                    <Link to="/character" className="guide-cta-btn">
                                        {uk ? '➕ Перейти до створення персонажа' : '➕ Go create your character'}
                                    </Link>
                                </section>
                            )}
                        </div>

                        <div className="guide-nav-buttons">
                            <button className="guide-nav-btn" onClick={prev} disabled={step === 0}>
                                ← {uk ? 'Назад' : 'Back'}
                            </button>
                            <span className="guide-step-indicator">{step + 1} / {STEP_COUNT}</span>
                            <button className="guide-nav-btn" onClick={next} disabled={step === STEP_COUNT - 1}>
                                {uk ? 'Далі' : 'Next'} →
                            </button>
                        </div>
                    </div>
                )}

                {tab === 'reference' && (
                    <div className="guide-reference">
                        <div className="guide-ref-tabs">
                            <button className={`guide-ref-tab ${refCategory === 'races' ? 'active' : ''}`} onClick={() => { setRefCategory('races'); setRefExpanded(null); }}>
                                🧬 {uk ? 'Раси' : 'Races'} ({races.length})
                            </button>
                            <button className={`guide-ref-tab ${refCategory === 'classes' ? 'active' : ''}`} onClick={() => { setRefCategory('classes'); setRefExpanded(null); }}>
                                ⚔️ {uk ? 'Класи' : 'Classes'} ({classes.length})
                            </button>
                            <button className={`guide-ref-tab ${refCategory === 'backgrounds' ? 'active' : ''}`} onClick={() => { setRefCategory('backgrounds'); setRefExpanded(null); }}>
                                📜 {uk ? 'Передісторії' : 'Backgrounds'} ({backgrounds.length})
                            </button>
                        </div>

                        <div className="guide-accordion">
                            {refCategory === 'races' && races.map(r => (
                                <div key={r.id} className="guide-accordion-item">
                                    <button className="guide-accordion-head" onClick={() => setRefExpanded(refExpanded === r.id ? null : r.id)}>
                                        <span>{r.emoji} {r.name}</span>
                                        <span className="guide-accordion-arrow">{refExpanded === r.id ? '▲' : '▼'}</span>
                                    </button>
                                    {refExpanded === r.id && <div className="guide-accordion-body"><RaceDetail race={r} uk={uk} glossary={glossary} /></div>}
                                </div>
                            ))}
                            {refCategory === 'classes' && classes.map(c => (
                                <div key={c.id} className="guide-accordion-item">
                                    <button className="guide-accordion-head" onClick={() => setRefExpanded(refExpanded === c.id ? null : c.id)}>
                                        <span>{c.emoji} {c.name}</span>
                                        <span className="guide-accordion-arrow">{refExpanded === c.id ? '▲' : '▼'}</span>
                                    </button>
                                    {refExpanded === c.id && <div className="guide-accordion-body"><ClassDetail cls={c} uk={uk} glossary={glossary} /></div>}
                                </div>
                            ))}
                            {refCategory === 'backgrounds' && backgrounds.map(b => (
                                <div key={b.id} className="guide-accordion-item">
                                    <button className="guide-accordion-head" onClick={() => setRefExpanded(refExpanded === b.id ? null : b.id)}>
                                        <span>{b.emoji} {b.name}</span>
                                        <span className="guide-accordion-arrow">{refExpanded === b.id ? '▲' : '▼'}</span>
                                    </button>
                                    {refExpanded === b.id && <div className="guide-accordion-body"><BackgroundDetail bg={b} uk={uk} glossary={glossary} /></div>}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {tab === 'leveling' && <LevelingTab uk={uk} classes={classes} glossary={glossary} />}
            </main>

            <Footer />
        </div>
    );
};

// ─── Detail renderers ───────────────────────────────────────────────────────

const RaceDetail = ({ race, uk, glossary }) => (
    <div className="guide-detail" onClick={e => e.stopPropagation()}>
        <div className="guide-detail-row"><b>{uk ? 'Розмір' : 'Size'}:</b> {race.size} · <b>{uk ? 'Швидкість' : 'Speed'}:</b> {race.speed} ft</div>
        <div className="guide-detail-row"><b>{uk ? 'Характеристики' : 'Ability Scores'}:</b> {race.abilityScoreIncrease}</div>
        <div className="guide-detail-row"><b>{uk ? 'Мови' : 'Languages'}:</b> {race.languages}</div>
        <div className="guide-traits">
            {race.traits.map((t, i) => (
                <div key={i} className="guide-trait"><b>{t.name}.</b> <GlossaryText text={t.description} glossary={glossary} /></div>
            ))}
        </div>
        {race.draconicAncestry && (
            <table className="guide-table">
                <thead><tr><th>{uk ? 'Дракон' : 'Dragon'}</th><th>{uk ? 'Тип шкоди' : 'Damage'}</th><th>{uk ? 'Зброя подиху' : 'Breath Weapon'}</th></tr></thead>
                <tbody>
                    {race.draconicAncestry.map((d, i) => (
                        <tr key={i}><td>{d.dragon}</td><td>{d.damageType}</td><td>{d.breathWeapon}</td></tr>
                    ))}
                </tbody>
            </table>
        )}
        {race.subraces.length > 0 && (
            <div className="guide-subraces">
                <h4>{uk ? 'Підраси' : 'Subraces'}</h4>
                {race.subraces.map((s, i) => (
                    <div key={i} className="guide-subrace">
                        <div className="guide-subrace-name">{s.name} — {s.abilityScoreIncrease}</div>
                        {s.traits.map((t, j) => (
                            <div key={j} className="guide-trait"><b>{t.name}.</b> <GlossaryText text={t.description} glossary={glossary} /></div>
                        ))}
                    </div>
                ))}
            </div>
        )}
    </div>
);

const ClassDetail = ({ cls, uk, glossary }) => (
    <div className="guide-detail" onClick={e => e.stopPropagation()}>
        <p className="guide-flavor">{cls.description}</p>
        <div className="guide-detail-row"><b>{uk ? 'Кубик здоров’я' : 'Hit Die'}:</b> {cls.hitDie} · <b>{uk ? 'Основна характеристика' : 'Primary Ability'}:</b> {cls.primaryAbility}</div>
        <div className="guide-detail-row"><b>{uk ? 'Рятівні кидки' : 'Saving Throws'}:</b> {cls.savingThrows.join(', ')}</div>
        <div className="guide-detail-row"><b>{uk ? 'Обладунки' : 'Armor'}:</b> {cls.armorProficiencies}</div>
        <div className="guide-detail-row"><b>{uk ? 'Зброя' : 'Weapons'}:</b> {cls.weaponProficiencies}</div>
        <div className="guide-detail-row"><b>{uk ? 'Інструменти' : 'Tools'}:</b> {cls.toolProficiencies}</div>
        <div className="guide-detail-row"><b>{uk ? 'Навички' : 'Skills'}:</b> {cls.skillChoices}</div>
        {cls.spellcasting && (
            <div className="guide-detail-row"><b>{uk ? 'Заклинання' : 'Spellcasting'}:</b> {cls.spellcasting.note}</div>
        )}
        <div className="guide-equipment">
            <h4>{uk ? 'Стартове спорядження' : 'Starting Equipment'}</h4>
            <ul>{cls.startingEquipment.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
        <div className="guide-features">
            <h4>{uk ? 'Ключові властивості' : 'Key Features'}</h4>
            {cls.features.map((f, i) => (
                <FeatureLine key={i} f={f} uk={uk} glossary={glossary} />
            ))}
        </div>

        <div className="guide-subclasses">
            <h4>{cls.subclassName} ({uk ? 'обирається на рівні' : 'chosen at level'} {cls.subclassLevel})</h4>
            {cls.subclasses.map((sc, i) => (
                <SubclassBlock key={i} sc={sc} uk={uk} glossary={glossary} />
            ))}
        </div>
    </div>
);

const SubclassBlock = ({ sc, uk, glossary }) => {
    const [open, setOpen] = useState(false);
    return (
        <div className="guide-subclass" onClick={e => e.stopPropagation()}>
            <button className="guide-subclass-head" onClick={() => setOpen(o => !o)}>
                <span>{sc.name}</span>
                <span className="guide-accordion-arrow">{open ? '▲' : '▼'}</span>
            </button>
            {open && (
                <div className="guide-subclass-body">
                    <p className="guide-flavor">{sc.description}</p>
                    {sc.features.map((f, j) => (
                        <FeatureLine key={j} f={f} uk={uk} glossary={glossary} />
                    ))}
                </div>
            )}
        </div>
    );
};

// A feature line; if it carries an `options` array (a long enumerated list,
// e.g. all 16 Battle Master maneuvers), those render as a wrapped grid of
// chips instead of being crammed into one run-on sentence.
const FeatureLine = ({ f, uk, glossary }) => (
    <div className="guide-trait">
        <b>{uk ? 'Рів.' : 'Lvl'} {f.level} — {f.name}.</b> <GlossaryText text={f.description} glossary={glossary} />
        {f.options && (
            <div className="guide-options-grid">
                {f.options.map((opt, i) => (
                    <span key={i} className="guide-option-chip">
                        <GlossaryText text={opt} glossary={glossary} />
                    </span>
                ))}
            </div>
        )}
        {f.outro && <div className="guide-options-outro"><GlossaryText text={f.outro} glossary={glossary} /></div>}
    </div>
);

// ─── Glossary tooltip (click/tap to reveal definition) ─────────────────────

const GlossaryText = ({ text, glossary }) => {
    const parts = splitGlossaryText(text, glossary);
    return parts.map((part, i) =>
        typeof part === 'string'
            ? <React.Fragment key={i}>{part}</React.Fragment>
            : <GlossaryTerm key={part.key} term={part.term} label={part.text} />
    );
};

const GlossaryTerm = ({ term, label }) => {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState({ top: 0, left: 0 });
    const ref = React.useRef(null);

    const toggle = (e) => {
        e.stopPropagation();
        if (!open && ref.current) {
            const rect = ref.current.getBoundingClientRect();
            const left = Math.min(Math.max(8, rect.left), window.innerWidth - 288 - 8);
            setPos({ top: rect.top - 8, left });
        }
        setOpen((o) => !o);
    };

    React.useEffect(() => {
        if (!open) return;
        const close = () => setOpen(false);
        const onDocClick = (e) => {
            if (ref.current && !ref.current.contains(e.target)) setOpen(false);
        };
        document.addEventListener('click', onDocClick, true);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('click', onDocClick, true);
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
        };
    }, [open]);

    return (
        <span className="glossary-term" ref={ref} onClick={toggle}>
            {label}
            {open && createPortal(
                <span
                    className="glossary-popover"
                    style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <b>{term.title}</b>
                    <span>{term.description}</span>
                </span>,
                document.body
            )}
        </span>
    );
};

const BackgroundDetail = ({ bg, uk, glossary }) => (
    <div className="guide-detail" onClick={e => e.stopPropagation()}>
        <p className="guide-flavor">{bg.description}</p>
        <div className="guide-detail-row"><b>{uk ? 'Навички' : 'Skills'}:</b> {bg.skillProficiencies.join(', ')}</div>
        <div className="guide-detail-row"><b>{uk ? 'Інструменти' : 'Tools'}:</b> {bg.toolProficiencies}</div>
        <div className="guide-detail-row"><b>{uk ? 'Мови' : 'Languages'}:</b> {bg.languages}</div>
        <div className="guide-detail-row"><b>{uk ? 'Спорядження' : 'Equipment'}:</b> {bg.equipment}</div>
        <div className="guide-trait"><b>{bg.feature.name}.</b> <GlossaryText text={bg.feature.description} glossary={glossary} /></div>

        {bg.personalityTraits && (
            <div className="guide-persona-grid">
                <PersonaList title={uk ? 'Риси характеру' : 'Personality Traits'} items={bg.personalityTraits} />
                <PersonaList title={uk ? 'Ідеали' : 'Ideals'} items={bg.ideals} />
                <PersonaList title={uk ? 'Зв’язки' : 'Bonds'} items={bg.bonds} />
                <PersonaList title={uk ? 'Вади' : 'Flaws'} items={bg.flaws} />
            </div>
        )}
    </div>
);

const PersonaList = ({ title, items }) => (
    <div className="guide-persona-col">
        <h4>{title}</h4>
        <ol>{items.map((it, i) => <li key={i}>{it}</li>)}</ol>
    </div>
);

// ─── Wizard steps 4-6 (static content) ──────────────────────────────────────

const AbilityScoresStep = ({ uk }) => (
    <section>
        <h2>{uk ? '5. Характеристики' : '5. Ability Scores'}</h2>
        <p>{uk
            ? 'Шість характеристик описують фізичні й розумові можливості персонажа. Оберіть один із трьох способів визначити їх:'
            : 'Six ability scores describe your character’s physical and mental capabilities. Pick one of three ways to generate them:'}</p>

        <div className="guide-method-grid">
            <div className="guide-method">
                <h4>{uk ? 'Стандартний масив' : 'Standard Array'}</h4>
                <p className="guide-method-values">15, 14, 13, 12, 10, 8</p>
                <p>{uk ? 'Розподіліть ці шість чисел між характеристиками як забажаєте. Найпростіший і найзбалансованіший спосіб.' : 'Assign these six numbers to your abilities however you like. The simplest and most balanced option.'}</p>
            </div>
            <div className="guide-method">
                <h4>{uk ? 'Купівля очок (Point Buy)' : 'Point Buy'}</h4>
                <p>{uk ? 'Кожна характеристика починається з 8. У вас є 27 очок на "купівлю" підвищень:' : 'Each ability starts at 8. You have 27 points to spend raising them:'}</p>
                <table className="guide-table small">
                    <thead><tr><th>{uk ? 'Значення' : 'Score'}</th><th>8</th><th>9</th><th>10</th><th>11</th><th>12</th><th>13</th><th>14</th><th>15</th></tr></thead>
                    <tbody><tr><th>{uk ? 'Вартість' : 'Cost'}</th><td>0</td><td>1</td><td>2</td><td>3</td><td>4</td><td>5</td><td>7</td><td>9</td></tr></tbody>
                </table>
            </div>
            <div className="guide-method">
                <h4>4d6 {uk ? '(кидок кубиків)' : '(dice roll)'}</h4>
                <p>{uk
                    ? 'Киньте 4к6 шість разів, щоразу відкидаючи найменший кубик і сумуючи решту три. Розподіліть отримані шість чисел як забажаєте. Найбільш непередбачуваний спосіб — уточніть у майстра, чи дозволений він.'
                    : 'Roll 4d6 six times, dropping the lowest die each time and summing the rest. Assign the six results as you like. The most random method — check with your DM if it’s allowed.'}</p>
            </div>
        </div>

        <p>{uk ? 'Не забудьте додати расові бонуси характеристик після розподілу базових значень!' : "Don't forget to add your race's ability score bonuses after assigning your base values!"}</p>

        <div className="guide-ability-grid">
            <div className="guide-ability"><b>STR</b> {uk ? 'Сила' : 'Strength'} — {uk ? 'ближній бій, перенесення ваги, Атлетика' : 'melee attacks, carrying capacity, Athletics'}</div>
            <div className="guide-ability"><b>DEX</b> {uk ? 'Спритність' : 'Dexterity'} — {uk ? 'КЗ, ініціатива, дальні атаки, Акробатика/Непомітність' : 'AC, initiative, ranged attacks, Acrobatics/Stealth'}</div>
            <div className="guide-ability"><b>CON</b> {uk ? 'Статура' : 'Constitution'} — {uk ? 'очки здоров’я' : 'hit points'}</div>
            <div className="guide-ability"><b>INT</b> {uk ? 'Інтелект' : 'Intelligence'} — {uk ? 'заклинання чарівника, Розслідування/Магія/Історія' : 'wizard spellcasting, Investigation/Arcana/History'}</div>
            <div className="guide-ability"><b>WIS</b> {uk ? 'Мудрість' : 'Wisdom'} — {uk ? 'Сприйняття, Проникливість, заклинання клірика/друїда/рейнджера' : 'Perception, Insight, cleric/druid/ranger spellcasting'}</div>
            <div className="guide-ability"><b>CHA</b> {uk ? 'Харизма' : 'Charisma'} — {uk ? 'Переконання/Обман/Виступ, заклинання барда/чаклуна/паладина' : 'Persuasion/Deception/Performance, bard/sorcerer/warlock/paladin spellcasting'}</div>
        </div>

        <h3 style={{ marginTop: 24 }}>{uk ? '18 навичок і їхні характеристики' : 'The 18 skills and their abilities'}</h3>
        <p>{uk
            ? 'Кожна навичка прив’язана до однієї характеристики. Якщо ви володієте навичкою (від класу чи передісторії), додаєте бонус майстерності до перевірки цієї характеристики.'
            : 'Each skill is tied to one ability score. If you’re proficient in a skill (from class or background), you add your proficiency bonus to that ability check.'}</p>
        <table className="guide-table">
            <thead><tr><th>{uk ? 'Характеристика' : 'Ability'}</th><th>{uk ? 'Навички' : 'Skills'}</th></tr></thead>
            <tbody>
                <tr><td>STR</td><td>Athletics</td></tr>
                <tr><td>DEX</td><td>Acrobatics, Sleight of Hand, Stealth</td></tr>
                <tr><td>INT</td><td>Arcana, History, Investigation, Nature, Religion</td></tr>
                <tr><td>WIS</td><td>Animal Handling, Insight, Medicine, Perception, Survival</td></tr>
                <tr><td>CHA</td><td>Deception, Intimidation, Performance, Persuasion</td></tr>
            </tbody>
        </table>
    </section>
);

const DerivedStatsStep = ({ uk }) => (
    <section>
        <h2>{uk ? '6. Похідні параметри' : '6. Derived Stats'}</h2>
        <p>{uk ? 'З базових характеристик і класу виводяться ключові бойові параметри:' : 'From your ability scores and class, you derive the key combat numbers:'}</p>
        <div className="guide-formula-list">
            <div className="guide-formula">
                <h4>{uk ? 'Модифікатор характеристики' : 'Ability Modifier'}</h4>
                <p>(Score − 10) ÷ 2, {uk ? 'округлено вниз' : 'rounded down'}. {uk ? 'Наприклад, 14 → +2, 8 → −1.' : 'E.g. 14 → +2, 8 → −1.'}</p>
            </div>
            <div className="guide-formula">
                <h4>{uk ? 'Очки здоров’я (рівень 1)' : 'Hit Points (level 1)'}</h4>
                <p>{uk ? 'Максимум кубика здоров’я вашого класу + модифікатор Статури.' : 'Your class’s hit die maximum + your Constitution modifier.'} {uk ? 'Наприклад, Воїн (к10) з CON +2 → 12 HP.' : 'E.g. a Fighter (d10) with CON +2 → 12 HP.'}</p>
            </div>
            <div className="guide-formula">
                <h4>{uk ? 'Клас захисту (КЗ)' : 'Armor Class (AC)'}</h4>
                <p>{uk ? 'Без обладунків: 10 + модифікатор Спритності. З обладунком — базове значення обладунку (+ обмежений модифікатор Спритності залежно від типу обладунку).' : 'Unarmored: 10 + Dexterity modifier. In armor: the armor’s base value (+ a limited Dex modifier depending on armor type).'}</p>
            </div>
            <div className="guide-formula">
                <h4>{uk ? 'Ініціатива' : 'Initiative'}</h4>
                <p>{uk ? 'Дорівнює модифікатору Спритності.' : 'Equal to your Dexterity modifier.'}</p>
            </div>
            <div className="guide-formula">
                <h4>{uk ? 'Бонус майстерності' : 'Proficiency Bonus'}</h4>
                <p>+2 {uk ? 'на 1 рівні, зростає до +3 на 5, +4 на 9, +5 на 13 і +6 на 17 рівні. Додається до атак, рятівних кидків і навичок, у яких ви маєте володіння.' : 'at level 1, rising to +3 at 5, +4 at 9, +5 at 13, and +6 at 17. Added to attacks, saves, and skills you’re proficient in.'}</p>
            </div>
            <div className="guide-formula">
                <h4>{uk ? 'Швидкість' : 'Speed'}</h4>
                <p>{uk ? 'Визначається расою (зазвичай 30 футів, 25 для малих рас на кшталт галфлінгів і гномів).' : "Determined by your race (usually 30 ft, 25 ft for Small races like halflings and gnomes)."}</p>
            </div>
        </div>
    </section>
);

const FinishingTouchesStep = ({ uk }) => (
    <section>
        <h2>{uk ? '7. Останні штрихи' : '7. Finishing Touches'}</h2>

        <h3>{uk ? 'Світогляд (Alignment)' : 'Alignment'}</h3>
        <p>{uk
            ? 'Опціональний орієнтир поведінки персонажа за двома осями: Законний/Нейтральний/Хаотичний та Добрий/Нейтральний/Злий. Разом вони дають 9 варіантів:'
            : 'An optional behavioral compass along two axes: Lawful/Neutral/Chaotic and Good/Neutral/Evil. Together they give 9 combinations:'}</p>
        <table className="guide-table">
            <thead><tr><th></th><th>{uk ? 'Добрий' : 'Good'}</th><th>{uk ? 'Нейтральний' : 'Neutral'}</th><th>{uk ? 'Злий' : 'Evil'}</th></tr></thead>
            <tbody>
                <tr>
                    <th>{uk ? 'Законний' : 'Lawful'}</th>
                    <td>{uk ? 'Законно добрий — діє за правилами, щоб робити добро' : 'Lawful Good — acts within the rules to do good'}</td>
                    <td>{uk ? 'Законно нейтральний — цінує порядок понад усе' : 'Lawful Neutral — values order above all else'}</td>
                    <td>{uk ? 'Законно злий — методично використовує систему для власної вигоди' : 'Lawful Evil — methodically exploits the system for personal gain'}</td>
                </tr>
                <tr>
                    <th>{uk ? 'Нейтральний' : 'Neutral'}</th>
                    <td>{uk ? 'Нейтрально добрий — робить добро без догми' : 'Neutral Good — does the best good without bias for or against order'}</td>
                    <td>{uk ? 'Істинно нейтральний — уникає крайнощів, тримає баланс' : 'True Neutral — avoids extremes, favors balance'}</td>
                    <td>{uk ? 'Нейтрально злий — робить усе для власної вигоди без вагань' : 'Neutral Evil — does whatever it can get away with for personal gain'}</td>
                </tr>
                <tr>
                    <th>{uk ? 'Хаотичний' : 'Chaotic'}</th>
                    <td>{uk ? 'Хаотично добрий — слідує власному сумлінню, не правилам' : 'Chaotic Good — follows their own conscience, not rules'}</td>
                    <td>{uk ? 'Хаотично нейтральний — цінує особисту свободу понад усе' : 'Chaotic Neutral — values personal freedom above all else'}</td>
                    <td>{uk ? 'Хаотично злий — діє зі свавільною жорстокістю' : 'Chaotic Evil — acts with arbitrary violence and self-interest'}</td>
                </tr>
            </tbody>
        </table>

        <h3>{uk ? 'Риси характеру, ідеали, зв’язки, вади' : 'Personality Traits, Ideals, Bonds, Flaws'}</h3>
        <p>{uk
            ? 'Ваша передісторія пропонує таблиці для кожного з цих чотирьох елементів — або придумайте власні. Вони перетворюють набір чисел на живого персонажа: як він поводиться, у що вірить, кого/що любить, і яка його слабкість.'
            : 'Your background offers tables for each of these four elements — or make up your own. They turn a stat block into a living character: how they act, what they believe in, who or what they love, and what their weakness is.'}</p>

        <h3>{uk ? 'Спорядження' : 'Equipment'}</h3>
        <p>{uk
            ? 'Складіть стартове спорядження класу і передісторії. Більшість класів пропонують вибір між кількома пакетами предметів або стартовим золотом для купівлі власного спорядження.'
            : 'Combine your class’s and background’s starting equipment. Most classes offer a choice between a few equipment packages or starting gold to buy your own gear.'}</p>

        <h3>{uk ? 'Ім’я і зовнішність' : "Name and Appearance"}</h3>
        <p>{uk
            ? 'Наостанок — ім’я, вік, зріст, вага та коротка зовнішність. Раса часто підказує культурні імена (ельфійські, дворфійські тощо), але це повністю ваш вибір.'
            : "Finally — a name, age, height, weight, and a short physical description. Your race often suggests naming conventions (elvish, dwarvish, etc.), but it's entirely your call."}</p>
    </section>
);

const WorkedExampleStep = ({ uk }) => (
    <section>
        <h2>{uk ? '8. Приклад: зберемо персонажа разом' : '8. Worked Example: putting it all together'}</h2>
        <p>{uk
            ? 'Подивимось, як усі попередні кроки складаються в одного готового персонажа рівня 1 — Кіру, лісового ельфа-рейнджера.'
            : "Let's see how all the previous steps combine into one finished level 1 character — Kira, a Wood Elf Ranger."}</p>

        <div className="guide-example">
            <div className="guide-example-row"><b>{uk ? 'Раса' : 'Race'}:</b> {uk ? 'Лісовий ельф — +2 Спритність, +1 Мудрість (підраса), швидкість 35 футів, темнозір, Маска дикої природи.' : 'Wood Elf — +2 Dexterity, +1 Wisdom (subrace), 35 ft speed, darkvision, Mask of the Wild.'}</div>
            <div className="guide-example-row"><b>{uk ? 'Клас' : 'Class'}:</b> {uk ? 'Рейнджер — кубик здоров’я к10, основні характеристики Спритність і Мудрість.' : 'Ranger — d10 hit die, primary abilities Dexterity and Wisdom.'}</div>
            <div className="guide-example-row"><b>{uk ? 'Передісторія' : 'Background'}:</b> {uk ? 'Чужинець — навички Атлетика і Виживання, властивість "Мандрівник".' : 'Outlander — Athletics and Survival skills, the "Wanderer" feature.'}</div>
            <div className="guide-example-row">
                <b>{uk ? 'Характеристики (стандартний масив 15,14,13,12,10,8 + расові бонуси)' : 'Ability scores (standard array 15,14,13,12,10,8 + racial bonuses)'}:</b>
                <div className="guide-example-scores">
                    <span>STR 12 (+1)</span><span>DEX 15+2=17 (+3)</span><span>CON 13 (+1)</span>
                    <span>INT 8 (−1)</span><span>WIS 10+1=11 (+0)</span><span>CHA 10 (+0)</span>
                </div>
            </div>
            <div className="guide-example-row"><b>{uk ? 'Очки здоров’я' : 'Hit Points'}:</b> {uk ? '10 (максимум к10) + 1 (модифікатор CON) = 11 HP' : '10 (d10 max) + 1 (CON modifier) = 11 HP'}</div>
            <div className="guide-example-row"><b>{uk ? 'Клас захисту' : 'Armor Class'}:</b> {uk ? 'У шкіряному обладунку (11) + повний модифікатор Спритності (+3) = 14 КЗ' : 'In leather armor (11) + full Dexterity modifier (+3) = 14 AC'}</div>
            <div className="guide-example-row"><b>{uk ? 'Ініціатива' : 'Initiative'}:</b> +3 ({uk ? 'модифікатор DEX' : 'DEX modifier'})</div>
            <div className="guide-example-row"><b>{uk ? 'Бонус майстерності' : 'Proficiency Bonus'}:</b> +2 ({uk ? 'рівень 1' : 'level 1'})</div>
            <div className="guide-example-row"><b>{uk ? 'Особистість' : 'Personality'}:</b> {uk
                ? 'Риса: "Мене жене жага мандрів". Ідеал: Спільне благо. Зв’язок: "Родина — найважливіше в житті". Вада: "Надто захоплена елем". Світогляд: Нейтрально добрий.'
                : 'Trait: "Driven by wanderlust." Ideal: Greater Good. Bond: "Family is the most important thing." Flaw: "Too enamored of ale." Alignment: Neutral Good.'}</div>
        </div>

        <p className="guide-tip">
            💡 {uk
                ? 'Помітьте: кожен вибір із попередніх кроків прямо перетворюється на конкретне число чи речення в аркуші персонажа. Саме так і працює вся система.'
                : 'Notice how every choice from the earlier steps turns directly into a concrete number or sentence on the character sheet. That’s the whole system in action.'}
        </p>
    </section>
);

// ─── Leveling Up tab (levels 1-20) ─────────────────────────────────────────

const LevelingTab = ({ uk, classes, glossary }) => {
    const [selectedClassId, setSelectedClassId] = useState(classes[0].id);
    const cls = classes.find(c => c.id === selectedClassId) || classes[0];
    const sortedFeatures = [...cls.features].sort((a, b) => a.level - b.level);

    return (
        <div className="guide-step-content guide-leveling">
            <section>
                <h2>📈 {uk ? 'Прокачка: рівні 1–20' : 'Leveling Up: Levels 1–20'}</h2>
                <p>{uk
                    ? 'Персонаж отримує новий рівень, коли майстер вирішує, що ви заробили достатньо — за очками досвіду (XP) або через «віхи» (milestone leveling). На кожному новому рівні ви завжди отримуєте більше очок здоров’я (кидок кубика здоров’я вашого класу, або фіксоване середнє значення округлене вгору, + модифікатор Статури), а на певних рівнях — вищий бонус майстерності (+2 на 1 рівні, +3 з 5-го, +4 з 9-го, +5 з 13-го, +6 з 17-го).'
                    : "Your character levels up when the DM decides you've earned it — either through XP or milestone leveling. Every new level you always gain more hit points (roll your class's hit die, or take the fixed average rounded up, plus your Constitution modifier), and at certain levels a higher proficiency bonus (+2 at level 1, +3 from 5th, +4 from 9th, +5 from 13th, +6 from 17th)."}</p>
            </section>

            <section>
                <h3>{uk ? 'Коли обирається підклас' : 'When you pick a subclass'}</h3>
                <p>{uk
                    ? 'Підклас (архетип, шкільна традиція, бойовий стиль тощо) визначає другу половину унікальних властивостей вашого класу. У більшості класів він обирається на 3 рівні, але Клірик, Чаклун і Чародій обирають його вже на 1 рівні, а Друїд і Чарівник — на 2. Повний перелік властивостей кожного підкласу на всіх його рівнях дивись у вкладці «Довідник»:'
                    : 'Your subclass (archetype, tradition, path, etc.) determines the second half of your class’s unique features. Most classes choose it at 3rd level, but Cleric, Sorcerer, and Warlock choose it at 1st level, while Druid and Wizard choose it at 2nd. See the full list of each subclass’s features at every level in the "Reference" tab:'}</p>
                <table className="guide-table">
                    <thead>
                        <tr>
                            <th>{uk ? 'Клас' : 'Class'}</th>
                            <th>{uk ? 'Підклас обирається на рівні' : 'Subclass chosen at level'}</th>
                            <th>{uk ? 'Назва вибору' : 'Choice name'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {classes.map(c => (
                            <tr key={c.id}>
                                <td>{c.emoji} {c.name}</td>
                                <td>{c.subclassLevel}{c.subclassLevel < 3 ? ` (${uk ? 'вже обрано на цей момент' : 'already chosen by now'})` : ''}</td>
                                <td>{c.subclassName}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>

            <section>
                <h3>{uk ? 'Підвищення характеристик або Черта' : 'Ability Score Improvement or a Feat'}</h3>
                <p>{uk
                    ? 'На кількох рівнях (найчастіше 4, 8, 12, 16 і 19 — Воїн отримує додаткові на 6 і 14, Розбійник на 10) ви отримуєте Підвищення характеристик. Обирається один з двох варіантів — і саме це відображено як «Підвищення характеристик» у таблиці нижче для кожного класу:'
                    : 'At several levels (typically 4th, 8th, 12th, 16th, and 19th — Fighters get extras at 6th and 14th, Rogues at 10th) you gain an Ability Score Improvement. Pick one of two options — this is what "Ability Score Improvement" refers to in the per-class table below:'}</p>
                <ul className="guide-checklist">
                    <li>{uk ? '+2 до однієї характеристики (максимум 20), або +1 до двох різних характеристик (кожна не вище 20).' : '+2 to one ability score (max 20), or +1 to two different ability scores (each capped at 20).'}</li>
                    <li>{uk
                        ? 'Якщо ваш стіл використовує опціональне правило Черт (Feats) — можна замість цього взяти одну черту: особливу здібність, зазвичай сильнішу за просте число, хоча не всі черти дають бонус до характеристики.'
                        : "If your table uses the optional Feats rule, you can take a feat instead: a special ability that's usually stronger than a flat number, though not every feat grants an ability score bonus."}</li>
                </ul>
                <p className="guide-tip">
                    💡 {uk
                        ? 'Черти — не базове правило, а офіційна варіація з Книги Гравця. Уточніть у майстра на самому початку, чи дозволені вони у вашій грі.'
                        : "Feats aren't a core rule — they're an official variant from the Player's Handbook. Check with your DM early on whether they're allowed in your game."}
                </p>
            </section>

            <section>
                <h3>{uk ? 'Повна прогресія класу' : 'Full class progression'}</h3>
                <p>{uk
                    ? 'Обери клас, щоб побачити всі його базові властивості з 1 по 20 рівень (без підкласу — той дивись окремо у «Довіднику»):'
                    : "Pick a class to see all of its base features from level 1 to 20 (subclass features aren't included here — see those separately in the \"Reference\" tab):"}</p>
                <div className="guide-leveling-class-picker">
                    {classes.map(c => (
                        <button
                            key={c.id}
                            className={`guide-leveling-class-btn ${selectedClassId === c.id ? 'active' : ''}`}
                            onClick={() => setSelectedClassId(c.id)}
                        >{c.emoji} {c.name}</button>
                    ))}
                </div>
                <div className="guide-leveling-timeline">
                    {sortedFeatures.map((f, i) => (
                        <div key={i} className="guide-leveling-row">
                            <div className="guide-leveling-lvl">{uk ? 'Рів.' : 'Lvl'} {f.level}</div>
                            <div className="guide-leveling-feat"><FeatureLine f={f} uk={uk} glossary={glossary} /></div>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
};

export default CharacterGuide;
