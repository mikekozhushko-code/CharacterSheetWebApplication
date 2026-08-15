import React, { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';

const BORDER_COLORS = ['#ffc400', '#ff6b35', '#e74c3c', '#64b5f6', '#81c784', '#ba68c8', '#ffffff', '#555555'];
const STAT_KEYS = [['str', 'СИЛ'], ['dex', 'СПР'], ['con', 'ТІЛ'], ['int', 'ІНТ'], ['wis', 'МУД'], ['chr', 'ХАР']];

function getCroppedImg(imageSrc, cropPixels) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width  = cropPixels.width;
            canvas.height = cropPixels.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(
                img,
                cropPixels.x, cropPixels.y, cropPixels.width, cropPixels.height,
                0, 0, cropPixels.width, cropPixels.height
            );
            canvas.toBlob((blob) => {
                if (!blob) { reject(new Error('Crop failed')); return; }
                resolve(blob);
            }, 'image/jpeg', 0.9);
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = imageSrc;
    });
}

const emptyForm = (t) => ({
    name:         t?.name ?? 'Новий токен',
    border_color: t?.border_color ?? BORDER_COLORS[0],
    str: t?.str ?? 10, dex: t?.dex ?? 10, con: t?.con ?? 10,
    int: t?.int ?? 10, wis: t?.wis ?? 10, chr: t?.chr ?? 10,
    str_save: t?.str_save ?? 0, dex_save: t?.dex_save ?? 0, con_save: t?.con_save ?? 0,
    int_save: t?.int_save ?? 0, wis_save: t?.wis_save ?? 0, chr_save: t?.chr_save ?? 0,
    ac: t?.ac ?? 10, speed: t?.speed ?? 30, prof: t?.prof ?? 2, hp_max: t?.hp_max ?? 10,
    attacks: t?.attacks ?? [],
    notes:   t?.notes ?? '',
});

const TokenTemplateModal = ({ initialTemplate, onSave, onClose }) => {
    const [form, setForm] = useState(() => emptyForm(initialTemplate));
    const [avatarPreview, setAvatarPreview] = useState(initialTemplate?.avatar || null);
    const [avatarBlob, setAvatarBlob]       = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError]   = useState('');

    // Cropper state
    const [cropSrc, setCropSrc]       = useState(null); // raw uploaded image, while cropping
    const [crop, setCrop]             = useState({ x: 0, y: 0 });
    const [zoom, setZoom]             = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

    const set = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

    const onFileSelect = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';
        setCropSrc(URL.createObjectURL(file));
        setCrop({ x: 0, y: 0 });
        setZoom(1);
    };

    const onCropComplete = useCallback((_, pixels) => setCroppedAreaPixels(pixels), []);

    const confirmCrop = async () => {
        if (!cropSrc || !croppedAreaPixels) return;
        const blob = await getCroppedImg(cropSrc, croppedAreaPixels);
        setAvatarBlob(blob);
        setAvatarPreview(URL.createObjectURL(blob));
        URL.revokeObjectURL(cropSrc);
        setCropSrc(null);
    };

    const cancelCrop = () => {
        URL.revokeObjectURL(cropSrc);
        setCropSrc(null);
    };

    const addAttack = () => set('attacks', [...form.attacks, { id: Date.now(), name: 'Атака', bonus: '+0', damage: '1d6' }]);
    const updateAttack = (id, field, value) => set('attacks', form.attacks.map(a => a.id === id ? { ...a, [field]: value } : a));
    const removeAttack = (id) => set('attacks', form.attacks.filter(a => a.id !== id));

    const handleSubmit = async () => {
        setSaving(true);
        setError('');
        try {
            const fd = new FormData();
            Object.entries(form).forEach(([key, value]) => {
                fd.append(key, key === 'attacks' ? JSON.stringify(value) : value);
            });
            if (avatarBlob) fd.append('avatar', avatarBlob, 'avatar.jpg');
            await onSave(fd);
        } catch (err) {
            setError(err.response?.data ? JSON.stringify(err.response.data) : 'Помилка збереження');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div style={overlayStyle} onMouseDown={onClose}>
            <div style={panelStyle} onMouseDown={e => e.stopPropagation()}>
                <div style={headerStyle}>
                    <span style={{ color: '#ffc400', fontWeight: 'bold', fontSize: 15 }}>
                        {initialTemplate ? '✎ Редагувати токен' : '+ Створити токен'}
                    </span>
                    <button style={closeBtnStyle} onClick={onClose}>✕</button>
                </div>

                {cropSrc ? (
                    <div style={{ padding: 16 }}>
                        <div style={{ position: 'relative', width: '100%', height: 320, background: '#000' }}>
                            <Cropper
                                image={cropSrc}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                cropShape="round"
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={onCropComplete}
                            />
                        </div>
                        <input type="range" min={1} max={3} step={0.05} value={zoom}
                            onChange={e => setZoom(+e.target.value)}
                            style={{ width: '100%', marginTop: 12, accentColor: '#ffc400' }} />
                        <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
                            <button style={secondaryBtnStyle} onClick={cancelCrop}>Скасувати</button>
                            <button style={primaryBtnStyle} onClick={confirmCrop}>Обрізати</button>
                        </div>
                    </div>
                ) : (
                    <div style={{ padding: 16, overflowY: 'auto' }}>
                        {/* Avatar + name + border color */}
                        <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16 }}>
                            <div style={{ position: 'relative', flexShrink: 0 }}>
                                <div style={{
                                    width: 72, height: 72, borderRadius: '50%', overflow: 'hidden',
                                    border: `3px solid ${form.border_color}`, background: '#2a1f00',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                    {avatarPreview
                                        ? <img src={avatarPreview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        : <span style={{ fontSize: 24, opacity: 0.4 }}>?</span>}
                                </div>
                                <label style={uploadBtnStyle}>
                                    📷
                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={onFileSelect} />
                                </label>
                            </div>
                            <div style={{ flex: 1 }}>
                                <input
                                    value={form.name} onChange={e => set('name', e.target.value)}
                                    placeholder="Ім'я" style={{ ...inputStyle, fontSize: 14, marginBottom: 8 }}
                                />
                                <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                                    {BORDER_COLORS.map(c => (
                                        <div key={c} onClick={() => set('border_color', c)} style={{
                                            width: 16, height: 16, borderRadius: 3, cursor: 'pointer', background: c,
                                            border: form.border_color === c ? '2px solid #ffc400' : '1px solid #555',
                                        }} />
                                    ))}
                                    <input type="color" value={form.border_color}
                                        onChange={e => set('border_color', e.target.value)}
                                        style={{ width: 22, height: 18, padding: 0, border: '1px solid #555', borderRadius: 4, background: 'none', cursor: 'pointer' }} />
                                </div>
                            </div>
                        </div>

                        {/* Ability scores */}
                        <div style={sectionLabelStyle}>Характеристики</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6, marginBottom: 12 }}>
                            {STAT_KEYS.map(([key, label]) => (
                                <div key={key} style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 10, color: '#888', marginBottom: 2 }}>{label}</div>
                                    <input type="number" value={form[key]}
                                        onChange={e => set(key, +e.target.value)}
                                        style={{ ...inputStyle, textAlign: 'center', padding: '4px 2px' }} />
                                    <input type="number" value={form[`${key}_save`]}
                                        onChange={e => set(`${key}_save`, +e.target.value)}
                                        title="Бонус рятівного кидка"
                                        style={{ ...inputStyle, textAlign: 'center', padding: '2px 2px', marginTop: 3, fontSize: 10, color: '#999' }} />
                                </div>
                            ))}
                        </div>

                        {/* Battle stats */}
                        <div style={sectionLabelStyle}>Бойові параметри</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, marginBottom: 12 }}>
                            {[['ac', 'КБ'], ['speed', 'Швидкість'], ['prof', 'Майстерність'], ['hp_max', 'HP']].map(([key, label]) => (
                                <div key={key} style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 10, color: '#888', marginBottom: 2 }}>{label}</div>
                                    <input type="number" value={form[key]}
                                        onChange={e => set(key, +e.target.value)}
                                        style={{ ...inputStyle, textAlign: 'center' }} />
                                </div>
                            ))}
                        </div>

                        {/* Attacks */}
                        <div style={{ ...sectionLabelStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Атаки</span>
                            <button style={{ ...secondaryBtnStyle, padding: '2px 8px', fontSize: 11 }} onClick={addAttack}>+ Додати</button>
                        </div>
                        {form.attacks.map(a => (
                            <div key={a.id} style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                                <input value={a.name} onChange={e => updateAttack(a.id, 'name', e.target.value)} placeholder="Назва" style={{ ...inputStyle, flex: 2 }} />
                                <input value={a.bonus} onChange={e => updateAttack(a.id, 'bonus', e.target.value)} placeholder="+0" style={{ ...inputStyle, flex: 1 }} />
                                <input value={a.damage} onChange={e => updateAttack(a.id, 'damage', e.target.value)} placeholder="1d6" style={{ ...inputStyle, flex: 1 }} />
                                <button style={{ ...closeBtnStyle, fontSize: 13 }} onClick={() => removeAttack(a.id)}>✕</button>
                            </div>
                        ))}

                        {/* Notes */}
                        <div style={sectionLabelStyle}>Нотатки / риси</div>
                        <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
                            rows={3} style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', resize: 'vertical' }} />

                        {error && <div style={{ color: '#e57373', fontSize: 12, marginTop: 8 }}>{error}</div>}

                        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
                            <button style={secondaryBtnStyle} onClick={onClose}>Скасувати</button>
                            <button style={primaryBtnStyle} onClick={handleSubmit} disabled={saving}>
                                {saving ? 'Збереження...' : 'Зберегти'}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const overlayStyle = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
};
const panelStyle = {
    width: 460, maxHeight: '86vh', display: 'flex', flexDirection: 'column',
    background: '#150f08', border: '1px solid #5e3a03', borderRadius: 10,
    boxShadow: '0 12px 40px rgba(0,0,0,0.7)',
};
const headerStyle = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '12px 16px', borderBottom: '1px solid #2a2015',
};
const closeBtnStyle = { background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: 15 };
const sectionLabelStyle = { color: '#c8a030', fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase', margin: '10px 0 6px' };
const inputStyle = {
    background: '#0d0d0d', border: '1px solid #3a2e1e', borderRadius: 4,
    color: '#e0d6c8', fontSize: 12, padding: '5px 7px', outline: 'none',
    width: '100%', minWidth: 0, boxSizing: 'border-box',
};
const primaryBtnStyle = {
    background: '#835F0A', border: '1px solid #ffc400', borderRadius: 5,
    color: '#fff5dc', fontSize: 12, padding: '7px 16px', cursor: 'pointer', fontWeight: 600,
};
const secondaryBtnStyle = {
    background: 'transparent', border: '1px solid #3a2e1e', borderRadius: 5,
    color: '#ccc', fontSize: 12, padding: '7px 16px', cursor: 'pointer',
};
const uploadBtnStyle = {
    position: 'absolute', bottom: -2, right: -2, width: 22, height: 22, borderRadius: '50%',
    background: '#1a1208', border: '1px solid #5e3a03', display: 'flex', alignItems: 'center',
    justifyContent: 'center', fontSize: 11, cursor: 'pointer',
};

export default TokenTemplateModal;
