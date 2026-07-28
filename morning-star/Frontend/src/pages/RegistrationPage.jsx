import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import '../styles/Login_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { api } from "../Api.jsx";

const GOOGLE_ENABLED = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

const RegistrationPage = () => {
    const [form, setForm] = useState({
        username: "",
        email: "",
        password1: "",
        password2: "",
    });
    const [errors, setErrors]       = useState({});
    const [submitError, setSubmitError] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [registeredEmail, setRegisteredEmail] = useState("");
    const [resendStatus, setResendStatus] = useState("");
    const navigate = useNavigate();

    const handleChange = async (e) => {
        const { name, value } = e.target;
        setForm(prev => ({ ...prev, [name]: value }));

        if (name === "username" || name === "email") {
            try {
                await api.get("/check-unique/", { params: { [name]: value } });
                setErrors(prev => ({ ...prev, [name]: "" }));
            } catch (err) {
                if (err.response?.data?.[name]) {
                    const msg = Array.isArray(err.response.data[name])
                        ? err.response.data[name].join(", ")
                        : err.response.data[name];
                    setErrors(prev => ({ ...prev, [name]: msg }));
                }
            }
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (form.password1 !== form.password2) {
            setErrors(prev => ({ ...prev, password2: "Passwords do not match" }));
            return;
        }
        setSubmitError("");
        setIsLoading(true);
        try {
            await api.post("/register/", form);
            setRegisteredEmail(form.email);
        } catch (err) {
            const data = err.response?.data;
            if (data && typeof data === 'object') {
                setErrors(prev => ({ ...prev, ...data }));
            } else {
                setSubmitError("Registration failed. Please try again.");
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse) => {
        setSubmitError("");
        try {
            const res = await api.post("/google/", { credential: credentialResponse.credential });
            localStorage.setItem("token", res.data.access);
            localStorage.setItem("refresh", res.data.refresh);
            navigate("/profile");
        } catch {
            setSubmitError("Google sign up failed. Please try again.");
        }
    };

    const handleResend = async () => {
        setResendStatus("Sending...");
        try {
            await api.post("/resend-verification/", { email: registeredEmail });
            setResendStatus("Verification email sent — check your inbox.");
        } catch {
            setResendStatus("Could not send email. Please try again.");
        }
    };

    return (
        <>
            <Header isAuthPage={true} btnText="signIn" btnLink="/" />

            <main>
                <div className="login">
                    <img
                        className="emblem"
                        src="/assets/images/Pass.svg"
                        alt="Pass"
                        width="379"
                        height="569"
                        style={{ transform: 'translateY(0.1px) scale(0.95)' }}
                    />

                    <div className="login-form">
                        {registeredEmail ? (
                            <div style={{ textAlign: 'center' }}>
                                <p style={{ color: 'white' }}>
                                    We've sent a confirmation link to <b>{registeredEmail}</b>.
                                    Please check your inbox to activate your account.
                                </p>
                                <button className="button-login" type="button" onClick={handleResend}>
                                    Resend email
                                </button>
                                {resendStatus && <p style={{ color: '#ffc400', fontSize: '13px', margin: '4px 0' }}>{resendStatus}</p>}
                                <div className="register-redirect">
                                    <Link to="/" className="register-link">Back to Sign In</Link>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit}>
                                <div className="enter">
                                    <label className="login-form-text" htmlFor="email"><b>Email</b></label>
                                    <input className="input-login" type="email" name="email" onChange={handleChange} required />
                                    {errors.email && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{errors.email}</p>}
                                </div>
                                <div className="enter">
                                    <label className="login-form-text" htmlFor="username"><b>Login</b></label>
                                    <input className="input-login" type="text" name="username" onChange={handleChange} required />
                                    {errors.username && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{errors.username}</p>}
                                </div>

                                <div className="enter">
                                    <label className="login-form-text" htmlFor="password1"><b>Password</b></label>
                                    <input className="input-login" type="password" name="password1" onChange={handleChange} required />
                                </div>
                                <div className="enter">
                                    <label className="login-form-text" htmlFor="password2"><b>Repeat Password</b></label>
                                    <input className="input-login" type="password" name="password2" onChange={handleChange} required />
                                    {errors.password2 && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{errors.password2}</p>}
                                </div>

                                {submitError && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{submitError}</p>}

                                <button className="button-login" type="submit" disabled={isLoading}>
                                    {isLoading ? "Signing up..." : "Sign up"}
                                </button>

                                <div className="google-login-wrapper" style={{ marginTop: '8px', display: 'flex', justifyContent: 'center' }}>
                                    {GOOGLE_ENABLED ? (
                                        <GoogleLogin
                                            onSuccess={handleGoogleSuccess}
                                            onError={() => setSubmitError("Google sign up failed. Please try again.")}
                                        />
                                    ) : (
                                        <button
                                            className="button-login"
                                            type="button"
                                            disabled
                                            title="Coming soon"
                                        >
                                            Sign up by Google (soon)
                                            <img className="google-icon" src="/assets/icons/google.svg" alt="Google" style={{ transform: 'translateY(4px)', width: "30px", height: "30px", opacity: 0.5 }} />
                                        </button>
                                    )}
                                </div>

                                <div className="register-redirect">
                                    <span style={{ color: 'white' }}>Already have an account?</span>
                                    <Link to="/" className="register-link">Sign In</Link>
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

export default RegistrationPage;
