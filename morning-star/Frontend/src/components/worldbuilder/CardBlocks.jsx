import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { authApi } from "../../Api";

export default function CardBlocks({ worldId, cardId, blocks: initialBlocks }) {
  const [blocks,   setBlocks]   = useState(initialBlocks || []);
  const [adding,   setAdding]   = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const inFlightRef  = useRef({});
  const chaptersRef  = useRef();

  useEffect(() => {
    setBlocks(initialBlocks || []);
    setNewTitle("");
  }, [cardId]);

  // Авто-ріст — після кожного оновлення blocks (включно з setBlocks після зміни картки)
  useLayoutEffect(() => {
    if (!chaptersRef.current) return;
    chaptersRef.current.querySelectorAll(".wb-chapter-body").forEach(el => {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    });
  }, [blocks]);

  const updateLocal = (id, field, value) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const saveBlock = async (block) => {
    if (inFlightRef.current[block.id]) return;
    inFlightRef.current[block.id] = true;
    try {
      await authApi.patch(`/worlds/${worldId}/cards/${cardId}/blocks/${block.id}/`, {
        title:              block.title,
        content:            block.content,
        is_visible_in_wiki: block.is_visible_in_wiki,
      });
    } finally {
      inFlightRef.current[block.id] = false;
    }
  };

  const handleToggleWiki = async (block) => {
    const newVal = !block.is_visible_in_wiki;
    updateLocal(block.id, "is_visible_in_wiki", newVal);
    await authApi.patch(`/worlds/${worldId}/cards/${cardId}/blocks/${block.id}/`, {
      is_visible_in_wiki: newVal,
    });
  };

  const handleDelete = async (id) => {
    if (!confirm("Видалити цей розділ?")) return;
    await authApi.delete(`/worlds/${worldId}/cards/${cardId}/blocks/${id}/`);
    setBlocks(prev => prev.filter(b => b.id !== id));
  };

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    setAdding(true);
    try {
      const res = await authApi.post(`/worlds/${worldId}/cards/${cardId}/blocks/`, {
        title: newTitle, content: "", is_visible_in_wiki: false,
      });
      setBlocks(prev => [...prev, res.data]);
      setNewTitle("");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="wb-chapters" ref={chaptersRef}>
      {blocks.map((block, i) => (
        <div key={block.id} className="wb-chapter">
          <div className="wb-chapter-hdr">
            <span className="wb-chapter-num">§ {i + 1}</span>
            <input
              className="wb-chapter-title-inp"
              value={block.title}
              onChange={e => updateLocal(block.id, "title", e.target.value)}
              onBlur={() => saveBlock(block)}
              placeholder="Назва розділу..."
            />
            <button
              className={`wb-chapter-wiki-btn ${block.is_visible_in_wiki ? "on" : ""}`}
              onClick={() => handleToggleWiki(block)}
              title={block.is_visible_in_wiki ? "Видно гравцям" : "Приховано"}
            >
              {block.is_visible_in_wiki ? "👁" : "🔒"}
            </button>
            <button className="wb-chapter-del-btn" onClick={() => handleDelete(block.id)}>✕</button>
          </div>
          <textarea
            className="wb-chapter-body"
            value={block.content}
            onChange={e => {
              updateLocal(block.id, "content", e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = e.target.scrollHeight + "px";
            }}
            onBlur={() => saveBlock(block)}
            placeholder="Текст розділу..."
            rows={1}
          />
        </div>
      ))}

      {/* Новий розділ */}
      <div className="wb-chapter-add">
        <input
          className="wb-chapter-new-input"
          value={newTitle}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleAdd()}
          placeholder="Новий розділ..."
        />
        {newTitle.trim() && (
          <button className="wb-chapter-add-btn" onClick={handleAdd} disabled={adding}>
            {adding ? "…" : "＋"}
          </button>
        )}
      </div>
    </div>
  );
}
