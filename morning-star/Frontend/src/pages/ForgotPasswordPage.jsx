import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/Login_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { api } from "../Api.jsx";

const ForgotPasswordPage = () => {
    const [email, setEmail] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setIsLoading(true);
        try {
            await api.post("/password-reset/", { email });
            setSent(true);
        } catch {
            setError("Something went wrong. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            <Header isAuthPage={true} btnText="signIn" btnLink="/" />
            <main>
                <div className="login">
                    <div className="login-form">
                        {sent ? (
                            <div style={{ textAlign: 'center', color: 'white' }}>
                                <p>If an account with that email exists, we've sent a password reset link to it.</p>
                                <Link to="/" className="register-link">Back to Sign In</Link>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit}>
                                <div className="enter">
                                    <label className="login-form-text" htmlFor="email"><b>Email</b></label>
                                    <input
                                        className="input-login"
                                        type="email"
                                        name="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>

                                {error && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{error}</p>}

                                <button className="button-login" type="submit" disabled={isLoading}>
                                    {isLoading ? "Sending..." : "Send reset link"}
                                </button>

                                <div className="register-redirect">
                                    <Link to="/" className="register-link">Back to Sign In</Link>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </main>
            <Footer />
        </>
    );
};

export default ForgotPasswordPage;
