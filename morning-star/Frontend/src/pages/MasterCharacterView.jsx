import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { authApi } from '../Api.jsx';
import Header from '../components/Header';
import Footer from '../components/Footer';
import ReadOnlySheet from '../components/ReadOnlySheet';

/** DM-only, read-only view of a player's character sheet inside a session. */
const MasterCharacterView = () => {
    const { code, characterId } = useParams();
    const [data, setData]       = useState(null);
    const [error, setError]     = useState(null);

    useEffect(() => {
        authApi.get(`/table/${code}/character/${characterId}/`)
            .then((res) => setData(res.data))
            .catch((err) => setError(err.response?.status === 403 ? 'forbidden' : 'invalid'));
    }, [code, characterId]);

    if (error === 'forbidden') return (
        <div><Header />
            <div style={{ textAlign: 'center', padding: '100px 20px' }}>
                <div style={{ fontSize: '64px' }}>🔒</div>
                <h2 style={{ color: '#ffc400', marginTop: '16px' }}>Доступ заборонено</h2>
                <p style={{ color: '#888', marginTop: '8px' }}>Тільки майстер сесії може переглядати листи гравців.</p>
            </div>
        <Footer /></div>
    );

    if (error) return (
        <div><Header />
            <div style={{ textAlign: 'center', padding: '100px 20px' }}>
                <div style={{ fontSize: '64px' }}>❌</div>
                <h2 style={{ color: '#ffc400', marginTop: '16px' }}>Не знайдено</h2>
            </div>
        <Footer /></div>
    );

    if (!data) return <p style={{ color: '#e0d6c8', padding: '40px', textAlign: 'center' }}>Loading...</p>;

    const { character } = data;
    return (
        <ReadOnlySheet
            character={character}
            banner={`👑 Майстер · Перегляд листа персонажа — ${character.name}`}
        />
    );
};

export default MasterCharacterView;
