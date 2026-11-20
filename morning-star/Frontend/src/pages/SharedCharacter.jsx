import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../Api.jsx';
import Header from '../components/Header';
import Footer from '../components/Footer';
import ReadOnlySheet from '../components/ReadOnlySheet';

const ErrorScreen = ({ icon, title, message }) => (
    <div>
        <Header />
        <div style={{ textAlign: 'center', padding: '100px 20px' }}>
            <div style={{ fontSize: '64px' }}>{icon}</div>
            <h2 style={{ color: '#ffc400', marginTop: '16px' }}>{title}</h2>
            <p style={{ color: '#888', marginTop: '8px' }}>{message}</p>
        </div>
        <Footer />
    </div>
);

/** Public, read-only view of a character opened through a share link. */
const SharedCharacter = () => {
    const { token }         = useParams();
    const [data, setData]   = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get(`/shared/${token}/`)
            .then((res) => setData(res.data))
            .catch((err) => setError(err.response?.status === 410 ? 'expired' : 'invalid'));
    }, [token]);

    if (error === 'expired') return (
        <ErrorScreen icon="⏳" title="Link Expired" message="This share link has expired. Ask the owner to generate a new one." />
    );
    if (error === 'invalid') return (
        <ErrorScreen icon="❌" title="Invalid Link" message="This share link does not exist or has been revoked." />
    );
    if (!data) return <p>Loading...</p>;

    return <ReadOnlySheet character={data.character} banner="👁️ View only — read-only character sheet" />;
};

export default SharedCharacter;
