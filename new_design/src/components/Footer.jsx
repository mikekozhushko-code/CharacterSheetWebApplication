import React from 'react';
import { Link } from 'react-router-dom';
import '../styles/Footer.css';
import { useLanguage } from '../context/LanguageContext';

// Куди веде кожне посилання — змініть шляхи під свій роутер
const NAV_LINKS = [
    { to: '/main', key: 'navHome', fallback: 'Home' },
    { to: '/character', key: 'navCharacter', fallback: 'Character' },
    { to: '/news', key: 'navNews', fallback: 'News' },
    { to: '/about', key: 'navAbout', fallback: 'About' },
    { to: '/profile', key: 'navProfile', fallback: 'Profile' },
];

const LEGAL_LINKS = [
    { to: '/terms', key: 'footerTerms', fallback: 'Terms' },
    { to: '/privacy', key: 'footerPrivacy', fallback: 'Privacy' },
];

const Footer = () => {
    const { t } = useLanguage();

    // t() для ключів, яких ще немає у словнику, повертає запасний текст
    const tr = (key, fallback) => {
        const v = t(key);
        return v && v !== key ? v : fallback;
    };

    return (
        <footer className="site-footer">
            <div className="footer-inner">
                <Link to="/main" className="footer-logo" aria-label="Tavern Near The River">
                    <svg width="30" height="34" viewBox="0 0 30 34" fill="none" aria-hidden="true">
                        <path d="M15 1.5 28 6v10.5c0 8.2-5.4 13.6-13 16-7.6-2.4-13-7.8-13-16V6L15 1.5Z"
                              fill="#3d1509" stroke="#ffb100" strokeWidth="2" strokeLinejoin="round" />
                        <circle cx="15" cy="15.5" r="4.2" fill="#ffb100" />
                        <path d="M15 7.5v2.2M15 21.3v2.2M7.5 15.5h2.2M20.3 15.5h2.2M9.7 10.2l1.5 1.5M18.8 19.3l1.5 1.5M20.3 10.2l-1.5 1.5M11.2 19.3l-1.5 1.5"
                              stroke="#ffb100" strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                </Link>

                <nav className="footer-nav" aria-label="Footer">
                    {NAV_LINKS.map((l) => (
                        <Link key={l.to} to={l.to} className="footer-link">
                            {tr(l.key, l.fallback)}
                        </Link>
                    ))}
                </nav>

                <div className="footer-legal">
                    {LEGAL_LINKS.map((l) => (
                        <Link key={l.to} to={l.to} className="footer-link">
                            {tr(l.key, l.fallback)}
                        </Link>
                    ))}
                </div>
            </div>

            <p className="footer-copy">@Morning Star 2026</p>
        </footer>
    );
};

export default Footer;
