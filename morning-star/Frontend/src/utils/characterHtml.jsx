/* eslint-disable react-refresh/only-export-components -- utility module loaded via import(), never hot-reloaded as a page */
/*
 * Builds a standalone, read-only HTML page for a character: one file with inline CSS,
 * the avatar embedded as a data URL and spell descriptions in <details> blocks, so it
 * opens anywhere (chat attachment, offline) without the site or JavaScript.
 *
 * Loaded with import() only when the player asks for the file, so the spell database
 * stays out of the Profile bundle.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import spellsDataEn from '../data/spells.json';
import spellsDataUk from '../data/spells-ukr.json';

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'chr'];
const statKey = (id) => (id === 'chr' ? 'cha' : id);

const SKILL_NAME_TO_KEY = {
    'Athletics': 'athletics', 'Acrobatics': 'acrobatics', 'Sleight of Hand': 'sleight',
    'Stealth': 'stealth', 'Arcana': 'arcana', 'History': 'history',
    'Investigation': 'investigation', 'Insight': 'insight', 'Medicine': 'medicine',
    'Perception': 'perception', 'Deception': 'deception', 'Persuasion': 'persuasion',
    'Nature': 'nature', 'Religion': 'religion', 'Animal Handling': 'animalHandling',
    'Survival': 'survival', 'Intimidation': 'intimidation', 'Performance': 'performance',
};

const SIZE_KEYS = { Tiny: 'sizeTiny', Small: 'sizeSmall', Medium: 'sizeMedium', Large: 'sizeLarge', Huge: 'sizeHuge', Gargantuan: 'sizeGargantuan' };

const fmt = (n) => {
    const v = parseInt(n, 10);
    if (Number.isNaN(v)) return String(n ?? '');
    return v >= 0 ? `+${v}` : `${v}`;
};

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#1b0b02;color:#f3e6d0;font:16px/1.45 Georgia,"Times New Roman",serif}
.page{max-width:980px;margin:0 auto;padding:28px 20px 40px}
h1,h2,h3,h4{font-weight:400;margin:0}
h2{color:#f5a50f;font-size:22px;letter-spacing:1px;text-transform:uppercase;border-bottom:1px solid #f5a50f55;padding-bottom:6px;margin:30px 0 14px}
h3{font-size:18px;text-transform:uppercase;letter-spacing:.5px;margin:18px 0 6px;color:#ffd08a}
.muted{color:#b99d7a}
.head{display:flex;gap:20px;align-items:center}
.avatar{width:110px;height:110px;border-radius:50%;object-fit:cover;border:2px solid #f5a50f;flex:none;background:#3d1509}
.head h1{font-size:38px;line-height:1.1}
.head .sub{font-size:18px;margin-top:4px}
.boxes{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:10px;margin-top:22px}
.box{border:1px solid #f5a50f;background:#2b1205;text-align:center;padding:8px 6px}
.box b{display:block;font-size:26px;font-weight:400}
.box span{font-size:13px;text-transform:uppercase;letter-spacing:.5px;color:#b99d7a}
.abilities{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.ability{border:1px solid #f5a50f88;background:#2b1205;padding:10px 12px}
.ability-top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #f5a50f44;padding-bottom:6px;margin-bottom:6px}
.ability-top h4{font-size:18px}
.ability-top .score{font-size:28px}
.row{display:flex;justify-content:space-between;gap:8px;padding:2px 0}
.row .v{min-width:34px;text-align:right}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;border:1px solid #f5a50f;margin-right:7px;vertical-align:middle}
.dot.on{background:#f5a50f}
.save{color:#ffd08a}
table{width:100%;border-collapse:collapse}
th{text-align:left;font-weight:400;color:#b99d7a;font-size:13px;text-transform:uppercase;border-bottom:1px solid #f5a50f55;padding:4px 6px}
td{border-bottom:1px solid #f5a50f22;padding:6px}
.text{white-space:pre-wrap;background:#2b1205;border:1px solid #f5a50f33;padding:8px 10px;min-height:20px}
.tier{margin-top:14px}
.tier-head{display:flex;align-items:center;gap:10px;border-bottom:1px solid #f5a50f55;padding-bottom:4px;margin-bottom:6px}
.tier-head h4{flex:1;font-size:18px}
.slot{display:inline-block;width:13px;height:13px;border-radius:50%;border:1.5px solid #f5a50f;background:#f5a50f;margin-left:4px}
.slot.used{background:transparent}
details{border:1px solid #f5a50f33;background:#2b1205;margin:5px 0;padding:6px 10px}
summary{cursor:pointer}
summary .meta{color:#b99d7a;font-size:14px;margin-left:8px}
details p{margin:8px 0 2px;white-space:pre-wrap}
.kv{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:10px}
.footer{margin-top:40px;text-align:center;font-size:13px;color:#b99d7a}
@media print{body{background:#fff;color:#000}.box,.ability,.text,details{background:#fff}h2,h3,.muted,.box span,th,summary .meta,.footer{color:#333}details{break-inside:avoid}}
`;

const Sections = ({ sections }) => (sections ?? []).map((sec) => (
    <div key={sec.id}>
        {sec.title && <h3>{sec.title}</h3>}
        <div className="text">{sec.content || '—'}</div>
    </div>
));

const CharacterDoc = ({ c, t, language, avatarDataUrl }) => {
    const ch      = c.char ?? {};
    const stats   = c.stats ?? [];
    const skills  = c.skills ?? [];
    const passive = (name) => 10 + (parseInt(skills.find((s) => s.n === name)?.v, 10) || 0);

    // my_spells holds English names; show the Ukrainian entry at the same index when needed
    const spells = spellsDataEn
        .map((s, idx) => ({ en: s, idx }))
        .filter(({ en }) => (c.my_spells ?? []).includes(en.name))
        .map(({ en, idx }) => (language === 'uk' && spellsDataUk[idx]) ? spellsDataUk[idx] : en);

    const slotLevels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((lvl) => {
        const max = c.spell_slots?.[lvl]?.max || 0;
        return spells.some((s) => s.level === lvl) || (lvl > 0 && max > 0);
    });
    const hasSpellcasting = !!ch.spellAbility || slotLevels.length > 0;

    return (
        <html lang={language === 'uk' ? 'uk' : 'en'}>
            <head>
                <meta charSet="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>{c.name || 'Character'}</title>
                <style dangerouslySetInnerHTML={{ __html: CSS }} />
            </head>
            <body>
                <div className="page">
                    <div className="head">
                        {avatarDataUrl && <img className="avatar" src={avatarDataUrl} alt="" />}
                        <div>
                            <h1>{c.name || '—'}</h1>
                            <div className="sub muted">
                                {[c.race, c.class_type].filter(Boolean).join(' · ')}
                                {' · '}{ch.level ?? c.level} {t('lvl')}
                                {ch.xp != null && <> · XP {ch.xp}/{ch.maxXp}</>}
                            </div>
                        </div>
                    </div>

                    <div className="boxes">
                        <div className="box"><b>{ch.ac}</b><span>{t('armorClass')}</span></div>
                        <div className="box"><b>{ch.hpCurrent}/{ch.hpMax}</b><span>HP</span></div>
                        <div className="box"><b>{ch.speed}</b><span>{t('speed')}</span></div>
                        <div className="box"><b>{fmt(ch.initiative)}</b><span>{t('initiative')}</span></div>
                        <div className="box"><b>{fmt(ch.prof)}</b><span>{t('proficiency')}</span></div>
                        <div className="box"><b>{ch.inspiration}</b><span>{t('inspiration')}</span></div>
                        <div className="box"><b>{ch.exhaustion}</b><span>{t('exhaustion')}</span></div>
                    </div>

                    <h2>{t('abilityScores')}</h2>
                    <div className="abilities">
                        {ABILITIES.map((id) => {
                            const st = stats.find((s) => s.id === id);
                            if (!st) return null;
                            return (
                                <div className="ability" key={id}>
                                    <div className="ability-top">
                                        <h4>{t(statKey(id))}</h4>
                                        <span className="score">{st.val}</span>
                                    </div>
                                    <div className="row"><span>{t('modifier')}</span><span className="v">{fmt(st.mod)}</span></div>
                                    <div className="row save">
                                        <span><i className={`dot ${st.proof ? 'on' : ''}`} />{t('savingThrow')}</span>
                                        <span className="v">{fmt(st.save)}</span>
                                    </div>
                                    {skills.filter((s) => s.id === id).map((s) => (
                                        <div className="row" key={s.n}>
                                            <span><i className={`dot ${s.proof ? 'on' : ''}`} />{t(SKILL_NAME_TO_KEY[s.n] ?? s.n)}</span>
                                            <span className="v">{fmt(s.v)}</span>
                                        </div>
                                    ))}
                                </div>
                            );
                        })}
                    </div>

                    <h2>{t('passiveSenses')}</h2>
                    <div className="kv">
                        <span>{t('passivePerception')}: <b>{passive('Perception')}</b></span>
                        <span>{t('passiveInsight')}: <b>{passive('Insight')}</b></span>
                        <span>{t('passiveInvestigation')}: <b>{passive('Investigation')}</b></span>
                    </div>

                    <h2>{t('tabAttacks')}</h2>
                    {(c.attacks ?? []).length > 0 && (
                        <table>
                            <thead><tr><th>{t('atkName')}</th><th>{t('atkBonus')}</th><th>{t('atkDamage')}</th></tr></thead>
                            <tbody>
                                {c.attacks.map((a) => (
                                    <tr key={a.id}><td>{a.name}</td><td>{a.bonus}</td><td>{a.damage}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <Sections sections={c.attack_sections} />

                    <h2>{t('tabItems')}</h2>
                    <div className="kv">
                        {c.inventory_capacity && <span>{t('carryingCapacity')}: <b>{c.inventory_capacity}</b></span>}
                        {c.creature_size && <span>{t('size')}: <b>{t(SIZE_KEYS[c.creature_size] ?? c.creature_size)}</b></span>}
                        {ch.wallet && (
                            <span>PP {ch.wallet.pp ?? 0} · GP {ch.wallet.gp ?? 0} · SP {ch.wallet.sp ?? 0} · CP {ch.wallet.cp ?? 0}</span>
                        )}
                    </div>
                    <Sections sections={c.inventory_sections} />

                    {hasSpellcasting && (
                        <>
                            <h2>{t('tabSpells')}</h2>
                            <div className="kv">
                                <span>{t('spellAbility')}: <b>{ch.spellAbility ? t(statKey(ch.spellAbility)) : '—'}</b></span>
                                <span>{t('spellSaveDc')}: <b>{ch.spellSaveDc ?? '—'}</b></span>
                                <span>{t('spellAttack')}: <b>{ch.spellAttack == null ? '—' : fmt(ch.spellAttack)}</b></span>
                            </div>
                            {slotLevels.map((lvl) => {
                                const slot = c.spell_slots?.[lvl];
                                return (
                                    <div className="tier" key={lvl}>
                                        <div className="tier-head">
                                            <h4>{lvl === 0 ? t('cantrips') : `${t('level')} ${lvl}`}</h4>
                                            {lvl > 0 && Array.from({ length: slot?.max || 0 }).map((_, i) => (
                                                <i key={i} className={`slot ${i < (slot.used || 0) ? 'used' : ''}`} />
                                            ))}
                                        </div>
                                        {spells.filter((s) => s.level === lvl).map((s) => (
                                            <details key={s.name}>
                                                <summary>{s.name}<span className="meta">{[s.range, s.duration].filter(Boolean).join(' · ')}</span></summary>
                                                <p className="muted">{[s.school, s.actionType].filter(Boolean).join(' · ')}</p>
                                                <p>{s.description}</p>
                                                {s.higherLevelSlot && <p className="muted">{s.higherLevelSlot}</p>}
                                                {s.cantripUpgrade && <p className="muted">{s.cantripUpgrade}</p>}
                                            </details>
                                        ))}
                                    </div>
                                );
                            })}
                        </>
                    )}

                    {(c.custom_tabs ?? []).map((tab) => (
                        <div key={tab.id}>
                            <h2>{tab.title || '—'}</h2>
                            {(tab.sections ?? []).length === 0 ? <div className="text">—</div> : <Sections sections={tab.sections} />}
                        </div>
                    ))}

                    <div className="footer">Morning Star · {new Date().toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-GB')}</div>
                </div>
            </body>
        </html>
    );
};

/** Returns the full HTML document as a string. */
export const buildCharacterHtml = (character, { t, language, avatarDataUrl }) =>
    '<!DOCTYPE html>' + renderToStaticMarkup(
        <CharacterDoc c={character} t={t} language={language} avatarDataUrl={avatarDataUrl} />,
    );
