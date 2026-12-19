import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Wardrob_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { authApi } from "../Api.jsx";

/** Saving throw as "+N"/"-N", computed by the server (modifier + proficiency if proficient). */
const fmtSave = (char, abilityId) => {
    const v = char.stats?.find((s) => s.id === abilityId)?.save ?? 0;
    return v >= 0 ? `+${v}` : String(v);
};

const Characters = () => {
    const [characters, setCharacters] = useState([]);
    const navigate = useNavigate();

    useEffect(() => {
        authApi.get("/characters/")
            .then(res => setCharacters(res.data))
            .catch(err => console.error(err));
    }, []);

    const handleCreateCharacter = async () => {
        try {
            const res = await authApi.post("/characters/create/", { name: "New Character" });
            navigate(`/character-info/${res.data.id}/edit`);
        } catch (error) {
            console.error("Create character error:", error);
        }
    };

    const handleClick = (id) => navigate(`/character-info/${id}/edit`);

    const handleDelete = async (e, id) => {
        e.stopPropagation();
        if (!confirm("Видалити цього персонажа? Це неможливо скасувати.")) return;
        try {
            await authApi.delete(`/character-info/${id}/`);
            setCharacters(prev => prev.filter(c => c.id !== id));
        } catch (error) {
            console.error("Delete character error:", error);
        }
    };

    return (
        <div className="wardrobe-wrapper">
            <Header />
            <main>
                <div className="characters">
                    <a className='cc-btn' href='#' onClick={handleCreateCharacter}>Create Character</a>
                    <div className='wardrobe-characters'>
                        {characters.map(char => (
                            <div className="character" key={char.id} onClick={() => handleClick(char.id)}>
                                <button className="character-del" onClick={e => handleDelete(e, char.id)}>×</button>
                                <div className="projection-container">
                                    <img className="projection-image" src={char.avatar} alt="Projection" />
                                    <div className="projection-stats">
                                        <div className="stat-block">
                                            <span className="stat-label">STR</span>
                                            <span className="stat-value">{char.str}</span>
                                            <span className="stat-modifier">({fmtSave(char, 'str')})</span>
                                        </div>
                                        <div className="stat-block highlight">
                                            <span className="stat-label">DEX</span>
                                            <span className="stat-value">{char.dex}</span>
                                            <span className="stat-modifier">({fmtSave(char, 'dex')})</span>
                                        </div>
                                        <div className="stat-block">
                                            <span className="stat-label">CON</span>
                                            <span className="stat-value">{char.con}</span>
                                            <span className="stat-modifier">({fmtSave(char, 'con')})</span>
                                        </div>
                                        <div className="stat-block">
                                            <span className="stat-label">INT</span>
                                            <span className="stat-value">{char.int}</span>
                                            <span className="stat-modifier">({fmtSave(char, 'int')})</span>
                                        </div>
                                        <div className="stat-block">
                                            <span className="stat-label">WIS</span>
                                            <span className="stat-value">{char.wis}</span>
                                            <span className="stat-modifier">({fmtSave(char, 'wis')})</span>
                                        </div>
                                        <div className="stat-block">
                                            <span className="stat-label">CHA</span>
                                            <span className="stat-value">{char.chr}</span>
                                            <span className="stat-modifier">({fmtSave(char, 'chr')})</span>
                                        </div>
                                    </div>
                                </div>
                                <img className="character-img" src="/assets/icons/profile.svg" alt="icon" />
                                <div className='character-text'>
                                    <p className='character-name'>{char.name}</p>
                                    <div className='class'>
                                        <p className='character-class'>{char.class_type}</p>
                                        <p className='character-lvl'>{char.level} lvl</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
};

export default Characters;
