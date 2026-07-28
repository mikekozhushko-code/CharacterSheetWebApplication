import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import '../styles/Login_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { api } from "../Api.jsx";

const GOOGLE_ENABLED = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

const LoginPage = () => {
    const [form, setForm]       = useState({ username: "", password: "" });
    const [error, setError]     = useState("");
    const [notVerified, setNotVerified] = useState(false);
    const [resendStatus, setResendStatus] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const navigate = useNavigate();

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
        setNotVerified(false);
        setResendStatus("");
    };

    const storeTokensAndGo = (data) => {
        localStorage.setItem("token", data.access);
        localStorage.setItem("refresh", data.refresh);
        navigate("/profile");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setNotVerified(false);
        setResendStatus("");
        setIsLoading(true);
        try {
            const res = await api.post("/token/", form);
            storeTokensAndGo(res.data);
        } catch (err) {
            const data = err.response?.data;
            if (data?.code === "email_not_verified") {
                setNotVerified(true);
                setError("Please verify your email before signing in.");
            } else {
                setError(data?.detail || "Invalid username or password");
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse) => {
        setError("");
        try {
            const res = await api.post("/google/", { credential: credentialResponse.credential });
            storeTokensAndGo(res.data);
        } catch {
            setError("Google sign in failed. Please try again.");
        }
    };

    const handleResend = async () => {
        setResendStatus("Sending...");
        try {
            await api.post("/resend-verification/", { username: form.username });
            setResendStatus("Verification email sent — check your inbox.");
        } catch {
            setResendStatus("Could not send email. Please try again.");
        }
    };

    return (
        <>
            <Header isAuthPage={true} btnText="signUp" btnLink="/registration" />

            <main>
                <div className="login">
                    <img
                        className="emblem"
                        src="/assets/images/Pass.svg"
                        alt="Pass"
                        width="379"
                        height="569"
                        style={{ transform: 'scale(0.95)' }}
                    />

                    <div className="login-form">
                        <form onSubmit={handleSubmit}>
                            <div className="enter">
                                <label className="login-form-text" htmlFor="username"><b>Login</b></label>
                                <input
                                    className="input-login"
                                    type="text"
                                    name="username"
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="enter">
                                <label className="login-form-text" htmlFor="password"><b>Password</b></label>
                                <input
                                    className="input-login"
                                    type="password"
                                    name="password"
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div style={{ textAlign: 'right', margin: '2px 0 4px' }}>
                                <Link to="/forgot-password" className="register-link" style={{ fontSize: '13px' }}>
                                    Forgot password?
                                </Link>
                            </div>

                            {error && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{error}</p>}
                            {notVerified && (
                                <button
                                    type="button"
                                    className="button-login"
                                    onClick={handleResend}
                                    style={{ marginBottom: '8px' }}
                                >
                                    Resend verification email
                                </button>
                            )}
                            {resendStatus && <p style={{ color: '#ffc400', fontSize: '13px', margin: '4px 0' }}>{resendStatus}</p>}

                            <button className="button-login" type="submit" disabled={isLoading}>
                                {isLoading ? "Signing in..." : "Sign in"}
                            </button>
                        </form>

                        <div className="google-login-wrapper" style={{ marginTop: '8px', display: 'flex', justifyContent: 'center' }}>
                            {GOOGLE_ENABLED ? (
                                <GoogleLogin
                                    onSuccess={handleGoogleSuccess}
                                    onError={() => setError("Google sign in failed. Please try again.")}
                                />
                            ) : (
                                <button
                                    className="button-login"
                                    type="button"
                                    disabled
                                    title="Coming soon"
                                >
                                    Sign in by Google (soon)
                                    <img className="google-icon" src="/assets/icons/google.svg" style={{ transform: 'translateY(4px)', width: "30px", height: "30px", opacity: 0.5 }} alt="Google" />
                                </button>
                            )}
                        </div>

                        <div className="register-redirect">
                            <span style={{ color: 'white', marginRight: '5px' }}>Don't have an account?</span>
                            <Link to="/registration" className="register-link">
                                Sign Up
                            </Link>
                        </div>
                    </div>
                </div>
            </main>
            <Footer />
        </>
    );
};

export default LoginPage;
