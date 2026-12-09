import React, { useState, useEffect } from 'react';

/**
 * @param {Object} category - Поточна обрана категорія (напр. "locations")
 * @param {Array} allEntries - Усі існуючі записи кампанії для створення зв'язків
 * @param {Function} onSave - Функція збереження даних
 * @param {Function} onCancel - Закриття форми
 */
const CampaignEntryForm = ({ category, allEntries, onSave, onCancel }) => {
    // Початковий стан форми
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        image: null,
        content: {} // Тут зберігаються специфічні поля категорії
    });

    // Очищуємо форму при зміні категорії
    useEffect(() => {
        setFormData({
            title: '',
            description: '',
            image: null,
            content: {}
        });
    }, [category]);

    // Обробка текстових полів
    const handleChange = (e) => {
        const { name, value } = e.target;
        
        // Якщо поле належить до специфічних полів категорії (з campaignSchema)
        if (category.fields.includes(name)) {
            setFormData(prev => ({
                ...prev,
                content: { ...prev.content, [name]: value }
            }));
        } else {
            // Загальні поля (назва, опис)
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    // Обробка завантаження зображення (перетворення в Base64 для localStorage)
    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 1024 * 1024) { // Обмеження 1МБ для localStorage
                alert("Зображення занадто велике! Оберіть файл до 1МБ.");
                return;
            }
            const reader = new FileReader();
            reader.onloadend = () => {
                setFormData(prev => ({ ...prev, image: reader.result }));
            };
            reader.readAsDataURL(file);
        }
    };

    // Рендер конкретного поля (вхідний текст або випадаючий список)
    const renderField = (fieldName) => {
        const refCategory = category.references?.[fieldName];

        if (refCategory) {
            // Якщо поле є посиланням на іншу категорію (напр. "locations")
            const availableOptions = allEntries.filter(e => e.categoryId === refCategory);

            return (
                <div key={fieldName} className="form-group">
                    <label>{fieldName.replace('_', ' ')} (Зв'язок з {refCategory})</label>
                    <select 
                        name={fieldName} 
                        value={formData.content[fieldName] || ""} 
                        onChange={handleChange}
                        className="epic-select"
                    >
                        <option value="">-- Оберіть зі списку --</option>
                        {availableOptions.map(opt => (
                            <option key={opt.id} value={opt.title}>{opt.title}</option>
                        ))}
                    </select>
                </div>
            );
        }

        // Звичайне текстове поле
        return (
            <div key={fieldName} className="form-group">
                <label>{fieldName.replace('_', ' ')}</label>
                <input 
                    type="text" 
                    name={fieldName} 
                    value={formData.content[fieldName] || ""} 
                    onChange={handleChange} 
                    className="epic-input"
                    placeholder={`Введіть ${fieldName}...`}
                />
            </div>
        );
    };

    return (
        <div className="entry-form-overlay">
            <div className="entry-form-card">
                <header className="form-header">
                    <h2>{category.icon} Новий запис: {category.label}</h2>
                    <p>Додайте деталі до вашого світу</p>
                </header>
                
                <div className="form-body">
                    {/* Базові поля */}
                    <div className="form-group">
                        <label>Назва (буде використовуватись для посилань)</label>
                        <input 
                            type="text" 
                            name="title" 
                            value={formData.title} 
                            onChange={handleChange} 
                            placeholder="Наприклад: Золотоверх"
                            className="epic-input title-input"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Короткий опис (бачитимуть усі)</label>
                        <textarea 
                            name="description" 
                            value={formData.description} 
                            onChange={handleChange} 
                            placeholder="Напишіть вступне слово..."
                            className="epic-textarea"
                        />
                    </div>

                    {/* Завантаження зображення */}
                    <div className="form-group image-upload-group">
                        <label>🖼️ Ілюстрація (Портрет, Карта, Герб)</label>
                        <div className="image-preview-area">
                            {formData.image && (
                                <img src={formData.image} alt="Preview" className="form-img-preview" />
                            )}
                            <input 
                                type="file" 
                                accept="image/*" 
                                onChange={handleImageUpload} 
                                className="file-input" 
                            />
                        </div>
                    </div>

                    {/* Динамічні поля з campaignSchema */}
                    <div className="dynamic-fields-grid">
                        {category.fields.map(field => renderField(field))}
                    </div>
                </div>

                <div className="form-footer">
                    <button className="btn-cancel" onClick={onCancel}>Скасувати</button>
                    <button 
                        className="btn-primary-epic" 
                        onClick={() => {
                            if (!formData.title) return alert("Назва обов'язкова!");
                            onSave(formData);
                        }}
                    >
                        Записати в історію
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CampaignEntryForm;