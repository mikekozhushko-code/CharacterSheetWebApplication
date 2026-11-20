import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/Home_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';
import { authApi } from '../Api.jsx';

const Home = () => {
    const { t, language } = useLanguage();
    const bgRef = useRef(null);
    const [lastChar, setLastChar] = useState(null);

    // Most recently created character -> "Continue" button
    useEffect(() => {
        authApi.get('/characters/')
            .then(res => {
                const list = Array.isArray(res.data) ? res.data : [];
                if (list.length) setLastChar(list.reduce((a, b) => (b.id > a.id ? b : a)));
            })
            .catch(() => {});
    }, []);

    // Background parallax via ref + rAF; disabled for "reduce motion"
    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        let frame = 0;
        const handleMouseMove = (e) => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                if (!bgRef.current) return;
                const moveX = e.clientX * -0.02;
                const moveY = e.clientY * -0.02;
                bgRef.current.style.transform = `translate(${moveX}px, ${moveY}px) scale(1.1)`;
            });
        };
        window.addEventListener('mousemove', handleMouseMove);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('mousemove', handleMouseMove);
        };
    }, []);

    const stats = [
        { value: '5e', label: t('heroStat1') },
        { value: '0–9', label: t('heroStat2') },
        { value: t('heroStat3Value'), label: t('heroStat3') },
    ];

    return (
        <div className={`home-wrapper ${language === 'uk' ? 'lang-uk' : ''}`}>
            <Header />

            <section className="hero-section">
                <div className="hero-bg-layer" ref={bgRef}></div>
                <div className="hero-overlay"></div>

                <div className="hero-content">
                    <span className="hero-badge">{t('heroBadge')}</span>

                    <h2 className="hero-subtitle">{t('heroSubtitle')}</h2>
                    <h1 className="hero-title">
                        <span>{t('heroTitle1')}</span> <br />
                        <span className="text-highlight">{t('heroTitle2')}</span>
                    </h1>
                    <p className="hero-description">{t('heroDesc')}</p>

                    <div className="hero-actions">
                        <Link to="/character" className="cta-button-main">
                            <span className="btn-text">{t('btnCreate')}</span>
                            <div className="btn-glow"></div>
                        </Link>

                        {lastChar && (
                            <Link to={`/character-info/${lastChar.id}/edit`} className="cta-button-secondary">
                                <span>{t('btnContinue')}: {lastChar.name}</span>
                                <small>{t(lastChar.class_type?.toLowerCase())} · {lastChar.level} {t('lvl')}</small>
                            </Link>
                        )}
                    </div>

                    <ul className="hero-stats">
                        {stats.map((s) => (
                            <li className="hero-stat" key={s.label}>
                                <b>{s.value}</b>
                                <span>{s.label}</span>
                            </li>
                        ))}
                    </ul>

                    <p className="hero-note">{t('heroNote')}</p>
                </div>
            </section>

            <Footer />
        </div>
    );
};

export default Home;
