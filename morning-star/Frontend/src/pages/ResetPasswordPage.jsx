import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import '../styles/Login_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { api } from "../Api.jsx";

const ResetPasswordPage = () => {
    const { uid, token } = useParams();
    const navigate = useNavigate();
    const [form, setForm] = useState({ new_password1: "", new_password2: "" });
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [done, setDone] = useState(false);

    const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (form.new_password1 !== form.new_password2) {
            setError("Passwords do not match");
            return;
        }
        setError("");
        setIsLoading(true);
        try {
            await api.post("/password-reset-confirm/", { uid, token, ...form });
            setDone(true);
            setTimeout(() => navigate("/"), 2000);
        } catch (err) {
            const data = err.response?.data;
            const msg = data?.new_password1 || data?.non_field_errors || data?.detail
                || "This reset link is invalid or has expired.";
            setError(Array.isArray(msg) ? msg.join(" ") : msg);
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
                        {done ? (
                            <div style={{ textAlign: 'center', color: 'white' }}>
                                <p>Your password has been reset. Redirecting to sign in...</p>
                                <Link to="/" className="register-link">Sign in now</Link>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit}>
                                <div className="enter">
                                    <label className="login-form-text" htmlFor="new_password1"><b>New Password</b></label>
                                    <input
                                        className="input-login"
                                        type="password"
                                        name="new_password1"
                                        onChange={handleChange}
                                        required
                                    />
                                </div>
                                <div className="enter">
                                    <label className="login-form-text" htmlFor="new_password2"><b>Repeat Password</b></label>
                                    <input
                                        className="input-login"
                                        type="password"
                                        name="new_password2"
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                {error && <p className="error" style={{ color: '#e57373', fontSize: '13px', margin: '4px 0' }}>{error}</p>}

                                <button className="button-login" type="submit" disabled={isLoading}>
                                    {isLoading ? "Saving..." : "Set new password"}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            </main>
            <Footer />
        </>
    );
};

export default ResetPasswordPage;
