// Helpers for the 3D dice tray (DiceTray.jsx).

export const DICE_COLORS = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad', '#ecf0f1', '#2c2c2c'];

const isLight = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
};

export const colorset = (hex) => ({
    name: `gt-${hex}`,
    foreground: isLight(hex) ? '#1a1a1a' : '#ffffff',
    background: hex,
    outline: isLight(hex) ? '#1a1a1a' : '#000000',
    texture: 'none',
    material: 'plastic',
});

// pool: [{ sides, value }] -> notation with forced results, e.g. "1d20+2d6@14,3,5".
// The library's d100 die shows only the tens, so a d100 is thrown as a tens die
// plus a d10 for the ones (00 + 0 = 100).
export function poolToNotation(pool) {
    const parts = [];
    const values = [];
    for (const { sides, value } of pool) {
        if (sides === 100) {
            const tens = Math.floor((value % 100) / 10) * 10;
            const ones = value % 10;
            parts.push('1d100', '1d10');
            values.push(tens === 0 ? 100 : tens, ones === 0 ? 10 : ones);
        } else {
            parts.push(`1d${sides}`);
            values.push(value);
        }
    }
    return `${parts.join('+')}@${values.join(',')}`;
}
