import React, { useState, useEffect } from 'react';
import { Edit3, Save, X, Info, ExternalLink } from 'lucide-react';

const WikiView = ({ entry, allEntries, onSave, onNavigate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [text, setText] = useState(entry?.description || "");

    // Оновлюємо внутрішній стейт тексту, коли змінюється обраний запис
    useEffect(() => {
        setText(entry?.description || "");
        setIsEditing(false);
    }, [entry]);

    if (!entry) {
        return (
            <div className="vvd-no-data">
                <Info size={48} opacity={0.2} />
                <p>Оберіть запис у бібліотеці ліворуч</p>
            </div>
        );
    }

    const handleSave = () => {
        onSave({ ...entry, description: text });
        setIsEditing(false);
    };

    // --- МЕХАНІКА ВІКІ-ЗВ'ЯЗКІВ ---
    const renderContentWithLinks = (content) => {
        if (!content) return "Опис відсутній...";

        let html = content;
        // Сортуємо записи за довжиною назви (від довших до коротших), 
        // щоб "Золотоверх" не перетворився на посилання "Золото" + "верх"
        const sortedEntries = [...allEntries].sort((a, b) => b.title.length - a.title.length);

        sortedEntries.forEach(item => {
            if (item.id === entry.id) return; // Не лінкуємо на самого себе

            // Створюємо регулярний вираз для пошуку назви (цілим словом, без врахування регістру)
            const regex = new RegExp(`\\b${item.title}\\b`, 'gi');
            
            // Визначаємо колір тегу залежно від категорії
            const tagClass = 
                item.categoryId === 'character' ? 'tag-char' : 
                item.categoryId === 'city' ? 'tag-loc' : 'tag-quest';

            // Замінюємо текст на інтерактивний спан
            html = html.replace(regex, (match) => 
                `<span class="vvd-wiki-tag ${tagClass}" data-id="${item.id}">${match}</span>`
            );
        });

        return (
            <div 
                className="vvd-wiki-render" 
                dangerouslySetInnerHTML={{ __html: html }} 
                onClick={(e) => {
                    // Обробка кліку по динамічно створених тегах
                    if (e.target.classList.contains('vvd-wiki-tag')) {
                        const targetId = Number(e.target.dataset.id);
                        onNavigate(targetId);
                    }
                }}
            />
        );
    };

    return (
        <div className="vvd-article-wrapper">
            {/* ВЕРХНЯ ПАНЕЛЬ СТАТТІ */}
            <div className="wiki-top-nav">
                <div className="vvd-breadcrumbs">
                    Worlds / {entry.categoryId} / <strong>{entry.title}</strong>
                </div>
                <div className="actions">
                    {isEditing ? (
                        <>
                            <button className="vvd-btn-secondary" onClick={() => setIsEditing(false)}>
                                <X size={14}/> Скасувати
                            </button>
                            <button className="vvd-btn-primary-epic" onClick={handleSave}>
                                <Save size={14}/> Зберегти
                            </button>
                        </>
                    ) : (
                        <button className="vvd-btn-edit" onClick={() => setIsEditing(true)}>
                            <Edit3 size={14}/> Редагувати
                        </button>
                    )}
                </div>
            </div>

            {/* ОСНОВНИЙ КОНТЕНТ */}
            <div className="vvd-meta-grid">
                <div className="vvd-text-column">
                    <h1 className="vvd-main-title">{entry.title}</h1>
                    
                    <div className="vvd-text-section">
                        <div className="vvd-section-divider">Опис та Історія</div>
                        {isEditing ? (
                            <textarea 
                                className="vvd-main-editor"
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                                placeholder="Пишіть історію тут. Згадуйте назви інших міст чи героїв для створення посилань..."
                            />
                        ) : (
                            renderContentWithLinks(entry.description)
                        )}
                    </div>
                </div>

                {/* ПАНЕЛЬ ВЛАСТИВОСТЕЙ (ПРАВОРУЧ) */}
                <aside className="vvd-meta-fields">
                    <div className="vvd-media-card">
                        {entry.image ? (
                            <img src={entry.image} alt={entry.title} />
                        ) : (
                            <div className="vvd-media-placeholder">Немає зображення</div>
                        )}
                    </div>

                    <div className="vvd-section-divider" style={{ marginTop: '20px' }}>Відомості</div>
                    {Object.entries(entry.content || {}).map(([k, v]) => (
                        <div className="vvd-meta-row" key={k}>
                            <span className="vvd-meta-label">{k}</span>
                            <span className="vvd-meta-text">{v || "—"}</span>
                        </div>
                    ))}
                    
                    {/* Кнопка швидкого переходу */}
                    {!isEditing && (
                        <button className="vvd-tree-add" style={{ width: '100%', marginTop: '10px' }}>
                            <ExternalLink size={12} /> Поділитися
                        </button>
                    )}
                </aside>
            </div>
        </div>
    );
};

export default WikiView;