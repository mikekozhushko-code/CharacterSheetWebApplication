import React, { useState, useRef, useEffect } from 'react';
import '../styles/Profile_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';

/* ---------- Іконки ---------- */
const MailIcon = () => (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round">
        <rect x="2" y="4" width="22" height="18" rx="3" />
        <path d="M3 7l10 8 10-8" />
    </svg>
);

const GoogleIcon = () => <span className="pf-google-icon">G</span>;

const AppleIcon = () => (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="#fff">
        <path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9s-1.8-.8-3-.8c-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7 2-1.1 2.8-2.2c.9-1.3 1.2-2.5 1.3-2.6-.1 0-2.5-1-2.5-3.9zM14.1 5.7c.6-.8 1.1-1.8.9-2.9-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1 .1 2.1-.5 2.8-1.3z" />
    </svg>
);

const PenButton = ({ onClick, title }) => (
    <button type="button" className="pf-pen" onClick={onClick} title={title} aria-label={title}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffb02e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 20l4-1 11-11a2.5 2.5 0 00-4-4L4 15l-1 4z" />
            <path d="M13 6l4 4" />
        </svg>
    </button>
);

/* ---------- Рядок з можливістю редагування ---------- */
const InfoRow = ({ icon, label, value, fallback, editable = true, onSave, type = 'text' }) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value || '');
    const inputRef = useRef(null);

    useEffect(() => {
        if (editing && inputRef.current) inputRef.current.focus();
    }, [editing]);

    const commit = () => {
        if (draft.trim() && draft !== value) onSave && onSave(draft.trim());
        setEditing(false);
    };

    return (
        <div className="pf-row">
            <div className="pf-row-icon">{icon}</div>
            <div className="pf-row-text">
                <span className="pf-row-label">{label}</span>
                {editing ? (
                    <input
                        ref={inputRef}
                        type={type}
                        className="pf-row-input"
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onBlur={commit}
                        onKeyDown={e => {
                            if (e.key === 'Enter') commit();
                            if (e.key === 'Escape') { setDraft(value || ''); setEditing(false); }
                        }}
                    />
                ) : (
                    <span className="pf-row-value">{value || fallback}</span>
                )}
            </div>
            {editable && (
                <PenButton
                    title={label}
                    onClick={() => { setDraft(value || ''); setEditing(true); }}
                />
            )}
        </div>
    );
};

/* ---------- Модалка створення кімнати ---------- */
const CreateRoomModal = ({ isOpen, onClose, onCreate, tr }) => {
    const [name, setName] = useState('');
    const [isPrivate, setIsPrivate] = useState(false);
    const [bgPreview, setBgPreview] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const fileRef = useRef(null);

    if (!isOpen) return null;

    const reset = () => {
        setName('');
        setIsPrivate(false);
        setBgPreview(null);
        setDragOver(false);
    };

    const close = () => { reset(); onClose(); };

    const handleFile = (file) => {
        if (!file || !file.type.startsWith('image/')) return;
        setBgPreview(URL.createObjectURL(file));
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        handleFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    };

    const submit = () => {
        if (!name.trim()) return;
        onCreate({ name: name.trim(), img: bgPreview, isPrivate });
        reset();
        onClose();
    };

    return (
        <div className="pf-overlay" onClick={close}>
            <div className="pf-modal" onClick={e => e.stopPropagation()}>
                <h2 className="pf-modal-title">{tr('createRoom', 'Create Room')}</h2>

                <label className="pf-modal-label" htmlFor="room-name">{tr('roomName', 'Room name')}</label>
                <input
                    id="room-name"
                    className="pf-modal-input"
                    type="text"
                    placeholder="DeadValley"
                    value={name}
                    onChange={e => setName(e.target.value)}
                />

                <span className="pf-modal-label">{tr('background', 'Background')}</span>
                <div
                    className={`pf-dropzone ${dragOver ? 'drag-over' : ''}`}
                    style={bgPreview ? { backgroundImage: `url(${bgPreview})` } : undefined}
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                >
                    {!bgPreview && <p className="pf-dropzone-text">{tr('dragDropBg', 'Drag & Drop Background')}</p>}
                    <button type="button" className="pf-upload-btn" onClick={() => fileRef.current.click()}>
                        {tr('upload', 'Upload')}
                    </button>
                    <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={e => handleFile(e.target.files[0])}
                    />
                </div>

                <div className="pf-toggle-row">
                    <span className="pf-modal-label pf-toggle-label">{tr('private', 'Private')}</span>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={isPrivate}
                        className={`pf-toggle ${isPrivate ? 'on' : ''}`}
                        onClick={() => setIsPrivate(v => !v)}
                    >
                        <span className="pf-toggle-knob" />
                    </button>
                </div>

                <button type="button" className="pf-btn-big" onClick={submit}>
                    {tr('create', 'Create')}
                </button>
            </div>
        </div>
    );
};

/* ---------- Сторінка ---------- */
const Profile = () => {
    const { t } = useLanguage();

    // Якщо ключа немає в перекладах — показуємо запасний текст
    const tr = (key, fallback) => {
        const v = t(key);
        return v && v !== key ? v : fallback;
    };

    const [activeTab, setActiveTab] = useState('your'); // 'your' | 'connect'
    const [isRoomModalOpen, setRoomModalOpen] = useState(false);

    const [user, setUser] = useState({
        email: 'mikekozhushko@gmail.com',
        google: 'mikekozhushko@gmail.com',
        apple: '',
        name: 'Mike Kozhushko',
        nickname: 'Samusill'
    });

    const [rooms, setRooms] = useState([
        { id: 1, name: 'DeadValley Campaing', img: '/assets/images/room_deadvalley.jpg', isPrivate: false }
    ]);

    // Кімнати, до яких можна приєднатися
    const [publicRooms] = useState([
        { id: 101, name: 'DeadValley Campaing', img: '/assets/images/room_deadvalley.jpg' }
    ]);

    const characters = [
        { id: 1, name: 'MacCormac', img: '/assets/images/maccormac.jpg' }
    ];

    const updateUser = (field) => (value) => setUser(prev => ({ ...prev, [field]: value }));

    const addRoom = ({ name, img, isPrivate }) => {
        setRooms(prev => [...prev, { id: Date.now(), name, img, isPrivate }]);
    };

    const visibleRooms = activeTab === 'your' ? rooms : publicRooms;

    return (
        <div className="pf-page">
            <Header />

            <main className="pf-container">
                <div className="pf-top-grid">
                    {/* Ліва колонка */}
                    <div className="pf-left-col">
                        <section className="pf-card">
                            <h2 className="pf-card-title">{tr('account', 'Account')}</h2>

                            <InfoRow
                                icon={<MailIcon />}
                                label="Email"
                                value={user.email}
                                type="email"
                                onSave={updateUser('email')}
                            />
                            <InfoRow
                                icon={<GoogleIcon />}
                                label="Google"
                                value={user.google}
                                type="email"
                                onSave={updateUser('google')}
                            />
                            <InfoRow
                                icon={<AppleIcon />}
                                label="Apple"
                                value={user.apple}
                                fallback={tr('notConnected', 'Not connected')}
                                onSave={updateUser('apple')}
                            />

                            <button type="button" className="pf-btn-outline pf-center-btn">
                                {tr('signOut', 'Sign Out')}
                            </button>
                        </section>

                        <section className="pf-card">
                            <h2 className="pf-card-title">{tr('profile', 'Profile')}</h2>

                            <InfoRow
                                icon={<MailIcon />}
                                label={tr('name', 'Name')}
                                value={user.name}
                                onSave={updateUser('name')}
                            />
                            <InfoRow
                                icon={<GoogleIcon />}
                                label={tr('nickname', 'Nickname')}
                                value={user.nickname}
                                onSave={updateUser('nickname')}
                            />

                            <button type="button" className="pf-btn-outline pf-center-btn">
                                {tr('signOut', 'Sign Out')}
                            </button>
                        </section>
                    </div>

                    {/* Права колонка: столи */}
                    <section className="pf-card pf-tables-card">
                        <h2 className="pf-card-title">{tr('tables', 'Tables')}</h2>

                        <div className="pf-tables-box">
                            <div className="pf-tabs" role="tablist">
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'your'}
                                    className={`pf-tab ${activeTab === 'your' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('your')}
                                >
                                    {tr('yourTables', 'Your Tables')}
                                </button>
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'connect'}
                                    className={`pf-tab ${activeTab === 'connect' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('connect')}
                                >
                                    {tr('connectToTables', 'Connect to tables')}
                                </button>
                            </div>

                            <div className="pf-rooms-list">
                                {visibleRooms.map(room => (
                                    <div
                                        key={room.id}
                                        className="pf-room"
                                        style={room.img ? { backgroundImage: `url(${room.img})` } : undefined}
                                    >
                                        <span className="pf-room-name">{room.name}</span>
                                        {activeTab === 'your' && (
                                            <PenButton title={tr('edit', 'Edit')} onClick={() => {}} />
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            className="pf-btn-big pf-tables-btn"
                            onClick={() => activeTab === 'your' ? setRoomModalOpen(true) : null}
                        >
                            {activeTab === 'your'
                                ? tr('createNewRoom', 'Create new Room')
                                : tr('connectToRoom', 'Connect to Room')}
                        </button>
                    </section>
                </div>

                {/* Персонажі */}
                <section className="pf-card pf-characters-card">
                    <h2 className="pf-card-title">{tr('characters', 'Characters')}</h2>
                    <div className="pf-characters-box">
                        {characters.map(char => (
                            <div
                                key={char.id}
                                className="pf-char"
                                style={{ backgroundImage: `url(${char.img})` }}
                            >
                                <div className="pf-char-footer">
                                    <span className="pf-char-name">{char.name}</span>
                                    <PenButton title={tr('edit', 'Edit')} onClick={() => {}} />
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <button type="button" className="pf-delete">{tr('deleteAccount', 'Delete Account')}</button>
            </main>

            <CreateRoomModal
                isOpen={isRoomModalOpen}
                onClose={() => setRoomModalOpen(false)}
                onCreate={addRoom}
                tr={tr}
            />

            <Footer />
        </div>
    );
};

export default Profile;
