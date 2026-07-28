import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import '../styles/Login_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { api } from "../Api.jsx";

const VerifyEmailPage = () => {
    const { uid, token } = useParams();
    const [status, setStatus] = useState("loading"); // loading | success | error

    useEffect(() => {
        let cancelled = false;
        api.post("/verify-email/", { uid, token })
            .then(() => { if (!cancelled) setStatus("success"); })
            .catch(() => { if (!cancelled) setStatus("error"); });
        return () => { cancelled = true; };
    }, [uid, token]);

    return (
        <>
            <Header isAuthPage={true} btnText="signIn" btnLink="/" />
            <main>
                <div className="login">
                    <div className="login-form">
                        <div style={{ textAlign: 'center', color: 'white' }}>
                            {status === "loading" && <p>Verifying your email...</p>}
                            {status === "success" && (
                                <>
                                    <p>Your email has been verified. You can now sign in.</p>
                                    <Link to="/" className="button-login" style={{ display: 'inline-block', textDecoration: 'none' }}>
                                        Go to Sign In
                                    </Link>
                                </>
                            )}
                            {status === "error" && (
                                <>
                                    <p className="error" style={{ color: '#e57373' }}>
                                        This verification link is invalid or has expired.
                                    </p>
                                    <Link to="/" className="register-link">Back to Sign In</Link>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </main>
            <Footer />
        </>
    );
};

export default VerifyEmailPage;
