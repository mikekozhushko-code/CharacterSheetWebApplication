import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorldBuilder } from "../context/WorldBuilderContext";
import Header from "../components/Header";
import Footer from "../components/Footer";
import "../styles/worldbuilder.css";

const BOOK_PALETTES = [
    { bg: '#7d1c1c', text: '#f5d5a0' },
    { bg: '#1c407d', text: '#a0c5f5' },
    { bg: '#1c6e30', text: '#a0f0b5' },
    { bg: '#5a1c7d', text: '#d5a0f5' },
    { bg: '#7d4a1c', text: '#f5c5a0' },
    { bg: '#1c6e6e', text: '#a0eef5' },
    { bg: '#7d1c45', text: '#f5a0c0' },
    { bg: '#4a5e7d', text: '#b0c8e0' },
    { bg: '#3a7d1c', text: '#c5f5a0' },
    { bg: '#7d651c', text: '#f5e0a0' },
];

const SHELF_SIZE = 9;

function getBookDims(worldId) {
    const h = 155 + ((worldId * 37 + 11) % 65);
    const w = 52  + ((worldId * 23 +  7) % 22);
    return { h, w };
}

export default function WorldBuilder() {
    const navigate = useNavigate();
    const { worlds, loading, fetchWorlds, createWorld, deleteWorld } = useWorldBuilder();
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState({ name: "", description: "" });
    const [creating, setCreating] = useState(false);

    useEffect(() => { fetchWorlds(); }, []);

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) return;
        setCreating(true);
        try {
            const world = await createWorld(form);
            navigate(`/worldbuilder/${world.id}`);
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (e, id) => {
        e.stopPropagation();
        if (!confirm("Видалити цей світ? Всі карточки буде втрачено.")) return;
        await deleteWorld(id);
    };

    // Split worlds into shelf rows
    const shelves = [];
    const allItems = [...worlds, { __add: true }];
    for (let i = 0; i < allItems.length; i += SHELF_SIZE) {
        shelves.push(allItems.slice(i, i + SHELF_SIZE));
    }
    if (shelves.length === 0) shelves.push([{ __add: true }]);

    return (
        <div className="wb-list-wrapper">
            <Header />
            <div className="wb-list-page">
                <div className="wb-list-header">
                    <h1>Мої світи</h1>
                </div>

                {loading && <p className="wb-loading">Завантаження...</p>}

                {!loading && (
                    <div className="wb-bookcase">
                        <div className="wb-bookcase-top" />

                        {shelves.map((shelf, si) => (
                            <div key={si} className="wb-shelf">
                                <div className="wb-shelf-books">
                                    {shelf.map((item, bi) => {
                                        if (item.__add) return (
                                            <div key="add" className="wb-book wb-book--add" onClick={() => setShowCreate(true)} title="Новий світ">
                                                <span className="wb-book-title">+</span>
                                            </div>
                                        );
                                        const palette = BOOK_PALETTES[item.id % BOOK_PALETTES.length];
                                        const { h, w } = getBookDims(item.id);
                                        return (
                                            <div
                                                key={item.id}
                                                className="wb-book"
                                                style={{ '--book-color': palette.bg, '--book-text': palette.text, '--book-h': `${h}px`, '--book-w': `${w}px` }}
                                                onClick={() => navigate(`/worldbuilder/${item.id}`)}
                                                title={item.name}
                                            >
                                                <span className="wb-book-title">{item.name}</span>
                                                <button className="wb-book-del" onClick={e => handleDelete(e, item.id)}>×</button>
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="wb-shelf-plank" />
                            </div>
                        ))}

                        <div className="wb-bookcase-bottom" />
                    </div>
                )}
            </div>

            {showCreate && (
                <div className="wb-modal-overlay" onClick={() => setShowCreate(false)}>
                    <div className="wb-modal" onClick={e => e.stopPropagation()}>
                        <h2>Новий світ</h2>
                        <form onSubmit={handleCreate}>
                            <label>Назва
                                <input
                                    type="text"
                                    placeholder="Назва світу"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    autoFocus
                                />
                            </label>
                            <label>Опис
                                <textarea
                                    placeholder="Короткий опис..."
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                    rows={3}
                                />
                            </label>
                            <div className="wb-modal-actions">
                                <button type="button" className="wb-btn-ghost" onClick={() => setShowCreate(false)}>
                                    Скасувати
                                </button>
                                <button type="submit" className="wb-btn-primary" disabled={creating}>
                                    {creating ? "Створення..." : "Створити"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <Footer />
        </div>
    );
}
