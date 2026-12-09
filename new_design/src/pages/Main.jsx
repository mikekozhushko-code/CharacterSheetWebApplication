import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/Home_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';

// Читаємо збереженого персонажа (його пише сторінка Character_info)
const readSavedCharacter = () => {
    try {
        const raw = localStorage.getItem('dnd:v1:char');
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
};

const Home = () => {
    const { t, language } = useLanguage();
    const bgRef = useRef(null);
    const [savedChar] = useState(readSavedCharacter);

    // t() для ключів, яких ще немає у словнику, повертає запасний текст
    const tr = (key, fallback) => {
        const v = t(key);
        return v && v !== key ? v : fallback;
    };

    // Паралакс фонового фото (як було), але через ref і requestAnimationFrame.
    // Вимкнений, якщо в системі ввімкнено "зменшити рух".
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
        { value: '5e', label: tr('heroStat1', 'Rules') },
        { value: '0–9', label: tr('heroStat2', 'Spell levels') },
        { value: tr('heroStat3Value', 'Auto'), label: tr('heroStat3', 'Modifiers and bonuses') },
    ];

    return (
        <div className={`home-wrapper ${language === 'uk' ? 'lang-uk' : ''}`}>
            <Header />

            <section className="hero-section">
                <div className="hero-bg-layer" ref={bgRef}></div>
                <div className="hero-overlay"></div>

                <div className="hero-content">
                    <span className="hero-badge">{tr('heroBadge', 'D&D 5e Character Sheet')}</span>

                    <h2 className="hero-subtitle">{t('heroSubtitle')}</h2>
                    <h1 className="hero-title">
                        <span>{t('heroTitle1')}</span> <br />
                        <span className="text-highlight">{t('heroTitle2')}</span>
                    </h1>
                    <p className="hero-description">{t('heroDesc')}</p>

                    <div className="hero-actions">
                        <Link to="/character-info" className="cta-button-main">
                            <span className="btn-text">{t('btnCreate')}</span>
                            <div className="btn-glow"></div>
                        </Link>

                        {savedChar && (
                            <Link to="/character-info" className="cta-button-secondary">
                                <span>{tr('btnContinue', 'Continue')}: {savedChar.name}</span>
                                <small>{savedChar.charClass} · {savedChar.level}{t('lvl')}</small>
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

                    <p className="hero-note">
                        {tr('heroNote', 'Free · No sign-up · Saved in your browser')}
                    </p>
                </div>
            </section>

            <Footer />
        </div>
    );
};

export default Home;
