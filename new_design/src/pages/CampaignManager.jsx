import React, { useState, useEffect } from 'react';
import { 
    Search, MapPin, Users, ChevronRight, FileText, 
    Home, Globe, Sword, Edit3, Settings, Plus, X, 
    Hash, Link as LinkIcon, BookOpen, Eye, Trash2,
    MoreHorizontal
} from 'lucide-react';
import { campaignCategories } from '../data/campaignSchema';
import '../styles/Campaign_style.css';

const CampaignManager = () => {
    // --- 1. СТАН ДАНИХ (LocalStorage) ---
    const [entries, setEntries] = useState(() => {
        const saved = localStorage.getItem('rubizhzhia_v5_full');
        return saved ? JSON.parse(saved) : [
            { 
                id: 1, 
                title: 'Квест Невідомою леді', 
                categoryId: 'quests', 
                description: 'Королева Олена Світлоносна шукає спосіб знищити Малкієля, не зруйнувавши державу. Вона знає, що у відкритому бою проти "Голосу Аури" вона програє народну підтримку. Їй потрібні агенти, які знають систему зсередини, але були відкинуті нею.', 
                image: 'https://i.ibb.co/L9p8y5k/book-cover.jpg', 
                aliases: ['Шпигунська Лінія'],
                content: { legend: 'Легенда про Світлоносну', status: 'В процесі', difficulty: 'Висока' } 
            },
            { 
                id: 2, 
                title: 'Королева Олена', 
                categoryId: 'characters', 
                description: 'Правителька Золотоверху, яка володіє магією світла.', 
                content: { race: 'Людина', class: 'Паладін' } 
            },
            { 
                id: 3, 
                title: 'Мирослав', 
                categoryId: 'characters', 
                description: 'Колишній Інквізитор, який знає шифри організації.', 
                content: { race: 'Напів-ельф', class: 'Шпигун' } 
            }
        ];
    });

    // --- 2. СТАН ІНТЕРФЕЙСУ ---
    const [currentEntry, setCurrentEntry] = useState(entries[0]);
    const [isEditing, setIsEditing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isPropModalOpen, setIsPropModalOpen] = useState(false);
    const [newPropName, setNewPropName] = useState('');

    useEffect(() => {
        localStorage.setItem('rubizhzhia_v5_full', JSON.stringify(entries));
    }, [entries]);

    // --- 3. ФУНКЦІЇ КЕРУВАННЯ ДАНИМИ ---
    const saveEntry = (updated) => {
        setCurrentEntry(updated);
        setEntries(entries.map(ent => ent.id === updated.id ? updated : ent));
    };

    const createNewRecord = (catId) => {
        const newRecord = {
            id: Date.now(),
            title: 'Новий запис',
            categoryId: catId,
            description: '',
            image: '',
            aliases: [],
            content: { status: 'New' }
        };
        const updatedEntries = [...entries, newRecord];
        setEntries(updatedEntries);
        setCurrentEntry(newRecord);
        setIsEditing(true);
    };

    const deleteEntry = (id, e) => {
        e.stopPropagation();
        if (window.confirm('Видалити цей запис назавжди?')) {
            const filtered = entries.filter(e => e.id !== id);
            setEntries(filtered);
            if (currentEntry?.id === id) {
                setCurrentEntry(filtered[0] || null);
            }
        }
    };

    const updateContentField = (key, value) => {
        const updated = {
            ...currentEntry,
            content: { ...currentEntry.content, [key]: value }
        };
        saveEntry(updated);
    };

    const addAlias = () => {
        const alias = prompt("Введіть псевдонім (Alias):");
        if (alias) {
            const updated = { 
                ...currentEntry, 
                aliases: [...(currentEntry.aliases || []), alias] 
            };
            saveEntry(updated);
        }
    };

    const removeAlias = (aliasToRemove) => {
        const updated = { 
            ...currentEntry, 
            aliases: currentEntry.aliases.filter(a => a !== aliasToRemove) 
        };
        saveEntry(updated);
    };

    const addNewProperty = () => {
        if (!newPropName.trim()) return;
        const key = newPropName.toLowerCase().replace(/\s+/g, '_');
        const updated = {
            ...currentEntry,
            content: { ...currentEntry.content, [key]: '' }
        };
        saveEntry(updated);
        setNewPropName('');
        setIsPropModalOpen(false);
    };

    // --- 4. МЕХАНІКА SMART RENDER (WIKI-TAGS) ---
    const renderSmartLore = (text) => {
        if (!text) return <p className="vvd-empty-text">Опис порожній. Натисніть Edit, щоб додати текст.</p>;
        
        let html = text;
        entries.forEach(item => {
            if (item.id === currentEntry.id) return;
            const regex = new RegExp(`\\b${item.title}\\b`, 'gi');
            
            let tagClass = 'tag-quest';
            if (item.categoryId === 'characters') tagClass = 'tag-char';
            if (item.categoryId === 'locations') tagClass = 'tag-loc';
            
            html = html.replace(regex, `<span class="vvd-wiki-tag ${tagClass}" data-id="${item.id}">${item.title}</span>`);
        });

        return (
            <div className="vvd-wiki-render" 
                dangerouslySetInnerHTML={{ __html: html }} 
                onClick={(e) => {
                    if (e.target.classList.contains('vvd-wiki-tag')) {
                        const targetId = parseInt(e.target.dataset.id);
                        const target = entries.find(ent => ent.id === targetId);
                        if (target) {
                            setCurrentEntry(target);
                            setIsEditing(false);
                        }
                    }
                }} 
            />
        );
    };

    return (
        <div className="vvd-root">
            {/* ВЕРХНЯ ПАНЕЛЬ НАВІГАЦІЇ */}
            <header className="vvd-top-nav">
                <div className="vvd-nav-left">
                    <div className="vvd-logo-box">📜 РУБІЖЖЯ</div>
                    <div className="vvd-nav-links">
                        <button className="nav-link active"><Home size={14}/> Home</button>
                        <button className="nav-link"><Globe size={14}/> World</button>
                        <button className="nav-link"><Sword size={14}/> Combat</button>
                    </div>
                </div>
                <div className="vvd-nav-right">
                    <button className={`vvd-btn-edit ${isEditing ? 'active' : ''}`} onClick={() => setIsEditing(!isEditing)}>
                        <Edit3 size={14}/> {isEditing ? 'Save Changes' : 'Edit Mode'}
                    </button>
                    <MoreHorizontal size={18} className="vvd-more-icon" />
                </div>
            </header>

            <div className="vvd-workspace">
                {/* ЛІВИЙ САЙДБАР (ПРОВІДНИК) */}
                <aside className="vvd-sidebar">
                    <div className="vvd-search-bar">
                        <Search size={14} />
                        <input 
                            type="text" 
                            placeholder="Пошук у літописі..." 
                            value={searchQuery} 
                            onChange={e => setSearchQuery(e.target.value)} 
                        />
                    </div>
                    
                    <div className="vvd-tree-container">
                        {campaignCategories.map(cat => (
                            <details key={cat.id} className="vvd-tree-group" open>
                                <summary><ChevronRight size={14} className="vvd-arrow"/> {cat.label}</summary>
                                <div className="vvd-tree-list">
                                    {entries
                                        .filter(e => e.categoryId === cat.id && e.title.toLowerCase().includes(searchQuery.toLowerCase()))
                                        .map(entry => (
                                            <div 
                                                key={entry.id} 
                                                className={`vvd-tree-item ${currentEntry?.id === entry.id ? 'active' : ''}`} 
                                                onClick={() => {setCurrentEntry(entry); setIsEditing(false);}}
                                            >
                                                <FileText size={12} />
                                                <span className="vvd-item-title">{entry.title}</span>
                                                <Trash2 size={12} className="vvd-item-del" onClick={e => deleteEntry(entry.id, e)} />
                                            </div>
                                        ))
                                    }
                                    <button className="vvd-tree-add" onClick={() => createNewRecord(cat.id)}>
                                        <Plus size={10}/> Add Entry
                                    </button>
                                </div>
                            </details>
                        ))}
                    </div>
                </aside>

                {/* ГОЛОВНА ОБЛАСТЬ СТАТТІ */}
                <main className="vvd-article-view">
                    {currentEntry ? (
                        <div className="vvd-article-wrapper">
                            
                            {/* ЗАГОЛОВОК СТАТТІ */}
                            <div className="vvd-article-header">
                                <div className="vvd-title-section">
                                    <h1 className="vvd-main-title">
                                        {isEditing ? (
                                            <input 
                                                className="vvd-title-input" 
                                                value={currentEntry.title} 
                                                onChange={e => saveEntry({...currentEntry, title: e.target.value})} 
                                            />
                                        ) : currentEntry.title}
                                    </h1>
                                    <div className="vvd-article-type">
                                        <BookOpen size={12} /> {currentEntry.categoryId.toUpperCase()} • ID: {currentEntry.id}
                                    </div>
                                </div>

                                {/* МЕТАДАНІ ТА МЕДІА (КАРТИНКА) */}
                                <div className="vvd-meta-grid">
                                    <div className="vvd-meta-fields">
                                        {/* Aliases Section */}
                                        <div className="vvd-meta-row">
                                            <span className="vvd-meta-label"><LinkIcon size={12}/> Aliases</span>
                                            <div className="vvd-meta-values">
                                                {currentEntry.aliases?.map(a => (
                                                    <span key={a} className="vvd-tag-alias">
                                                        {a} {isEditing && <X size={10} onClick={() => removeAlias(a)} />}
                                                    </span>
                                                ))}
                                                {isEditing && (
                                                    <button className="vvd-btn-add-mini" onClick={addAlias}>+ Add</button>
                                                )}
                                            </div>
                                        </div>
                                        
                                        {/* Properties Section */}
                                        {Object.entries(currentEntry.content).map(([key, val]) => (
                                            <div className="vvd-meta-row" key={key}>
                                                <span className="vvd-meta-label"><Hash size={12}/> {key}</span>
                                                <div className="vvd-meta-values">
                                                    {isEditing ? (
                                                        <input 
                                                            className="vvd-meta-input" 
                                                            value={val} 
                                                            onChange={e => updateContentField(key, e.target.value)} 
                                                        />
                                                    ) : (
                                                        <span className="vvd-meta-text">{val || '—'}</span>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                        {isEditing && (
                                            <button className="vvd-btn-add-prop" onClick={() => setIsPropModalOpen(true)}>
                                                + Add Property
                                            </button>
                                        )}
                                    </div>

                                    {/* МЕДІА-КАРТКА (КАРТИНКА) */}
                                    <div className="vvd-article-media">
                                        <div className="vvd-media-card">
                                            {currentEntry.image ? (
                                                <img src={currentEntry.image} alt="Art Cover" />
                                            ) : (
                                                <div className="vvd-media-placeholder">No Image Available</div>
                                            )}
                                            {isEditing && (
                                                <div className="vvd-img-edit-box">
                                                    <input 
                                                        className="vvd-img-url-input" 
                                                        placeholder="Вставте URL зображення..." 
                                                        value={currentEntry.image || ''} 
                                                        onChange={e => saveEntry({...currentEntry, image: e.target.value})} 
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ТЕКСТОВА СЕКЦІЯ (LORE) */}
                            <div className="vvd-text-section">
                                <div className="vvd-section-divider">Text Content</div>
                                {isEditing ? (
                                    <textarea 
                                        className="vvd-main-editor" 
                                        placeholder="Почніть писати історію..."
                                        value={currentEntry.description}
                                        onChange={e => saveEntry({...currentEntry, description: e.target.value})}
                                    />
                                ) : (
                                    renderSmartLore(currentEntry.description)
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="vvd-no-data">
                            <div className="vvd-empty-state">
                                <BookOpen size={48} />
                                <p>Оберіть запис із лівого меню або створіть новий.</p>
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* МОДАЛЬНЕ ВІКНО ДОДАВАННЯ ПАРАМЕТРІВ */}
            {isPropModalOpen && (
                <div className="vvd-modal-overlay" onClick={() => setIsPropModalOpen(false)}>
                    <div className="vvd-modal-card" onClick={e => e.stopPropagation()}>
                        <h3>Нова властивість</h3>
                        <p>Додайте поле для запису "{currentEntry.title}"</p>
                        <div className="vvd-modal-input-group">
                            <input 
                                type="text" 
                                placeholder="Назва (напр. Difficulty)" 
                                value={newPropName} 
                                onChange={(e) => setNewPropName(e.target.value)} 
                                onKeyDown={e => e.key === 'Enter' && addNewProperty()} 
                                autoFocus
                            />
                            <button onClick={addNewProperty}>Додати</button>
                        </div>
                        <button className="vvd-modal-close" onClick={() => setIsPropModalOpen(false)}>Скасувати</button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CampaignManager;