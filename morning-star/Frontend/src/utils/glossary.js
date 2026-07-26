// Знаходить у тексті згадки термінів глосарію і розбиває рядок на масив
// шматків (звичайний текст + позначені терміни), який React вміє рендерити.
// Unicode-безпечні межі слова (\p{L}\p{N} замість \w) — щоб коректно
// працювало і з кирилицею, і з латиницею.
export function splitGlossaryText(text, glossary) {
    if (!text || !glossary || glossary.length === 0) return [text];

    const candidates = [];
    for (const entry of glossary) {
        for (const m of entry.match) {
            candidates.push({ match: m, entry });
        }
    }
    if (candidates.length === 0) return [text];

    // Найдовші рядки — першими, щоб "Захист союзників" не розбивався на
    // окреме "Захист" всередині довшої фрази.
    candidates.sort((a, b) => b.match.length - a.match.length);

    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(
        `(?<![\\p{L}\\p{N}])(${candidates.map((c) => escapeRegex(c.match)).join('|')})(?![\\p{L}\\p{N}])`,
        'gu'
    );

    const matchToEntry = new Map(candidates.map((c) => [c.match, c.entry]));
    const parts = text.split(pattern);

    return parts.map((part, i) => {
        const entry = matchToEntry.get(part);
        if (entry) {
            return { term: entry, text: part, key: `t${i}` };
        }
        return part;
    });
}
