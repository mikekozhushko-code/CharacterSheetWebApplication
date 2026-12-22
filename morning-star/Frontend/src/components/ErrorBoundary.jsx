import React from 'react';

export default class ErrorBoundary extends React.Component {
    state = { hasError: false, error: null };

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, info) {
        console.error('ErrorBoundary:', error, info.componentStack);
    }

    render() {
        if (!this.state.hasError) return this.props.children;

        return (
            <div style={wrapStyle}>
                <div style={boxStyle}>
                    <h2 style={titleStyle}>Something went wrong</h2>
                    <p style={msgStyle}>{this.state.error?.message}</p>
                    <button style={btnStyle} onClick={() => { window.location.href = '/'; }}>
                        Back to Home
                    </button>
                    <button style={retryStyle} onClick={() => this.setState({ hasError: false, error: null })}>
                        Try Again
                    </button>
                </div>
            </div>
        );
    }
}

const wrapStyle  = { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', padding: '20px', boxSizing: 'border-box', background: 'radial-gradient(ellipse at 50% 30%, rgba(255,177,0,0.08), transparent 60%), var(--bg-deep)' };
const boxStyle   = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px', padding: '40px 36px', backgroundColor: 'var(--card)', border: '1px solid var(--card-border)', borderTop: '2px solid var(--gold)', borderRadius: 'var(--radius)', maxWidth: '420px', width: '100%', textAlign: 'center', boxShadow: '0 18px 40px rgba(0,0,0,0.5)' };
const titleStyle = { color: 'var(--text)', margin: 0, fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '34px', lineHeight: 1.1 };
const msgStyle   = { color: 'var(--muted)', fontFamily: 'var(--font-body)', fontStyle: 'italic', fontSize: '15px', margin: '0 0 8px', wordBreak: 'break-word' };
const btnStyle   = { backgroundColor: 'transparent', color: 'var(--text)', border: '2px solid var(--gold)', borderRadius: 0, padding: '10px 24px', cursor: 'pointer', fontFamily: 'var(--font-display)', fontSize: '22px', width: '100%' };
const retryStyle = { backgroundColor: 'transparent', color: 'var(--muted)', border: '1px solid var(--line-soft)', borderRadius: 0, padding: '8px 24px', cursor: 'pointer', fontFamily: 'var(--font-display)', fontSize: '19px', width: '100%' };
