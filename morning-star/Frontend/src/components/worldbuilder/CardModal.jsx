import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { useWorldBuilder } from "../../context/WorldBuilderContext";
import DnDSheetForm from "./DnDSheetForm";
import CardBlocks from "./CardBlocks";

const CARD_TYPE_OPTIONS = [
  { value: "character", label: "👤 Персонаж" },
  { value: "location",  label: "📍 Локація" },
  { value: "map",       label: "🗺️ Карта" },
  { value: "creature",  label: "🐉 Істота" },
  { value: "weapon",    label: "⚔️ Зброя" },
  { value: "item",      label: "🎒 Предмет" },
  { value: "faction",   label: "⚑ Фракція" },
  { value: "event",     label: "📅 Подія" },
  { value: "other",     label: "📄 Інше" },
];

export default function CardModal({ worldId, folders }) {
  const { activeCard, updateCard } = useWorldBuilder();
  const [draft,     setDraft]     = useState(null);
  const [dirty,     setDirty]     = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [saved,     setSaved]     = useState(false);
  const [showSheet, setShowSheet] = useState(false);
  const imageRef = useRef();
  const descRef  = useRef();

  useEffect(() => {
    if (activeCard) {
      setDraft({
        name:               activeCard.name,
        card_type:          activeCard.card_type,
        description:        activeCard.description || "",
        folder:             activeCard.folder ?? null,
        is_visible_in_wiki: activeCard.is_visible_in_wiki,
      });
      setDirty(false);
      setSaved(false);
      setShowSheet(false);
      document.querySelector(".wb-editor-main")?.scrollTo({ top: 0 });
    }
  }, [activeCard?.id]);

  useLayoutEffect(() => {
    if (descRef.current) {
      descRef.current.style.height = "auto";
      descRef.current.style.height = descRef.current.scrollHeight + "px";
    }
  }, [draft?.description]);

  if (!activeCard || !draft) {
    return (
      <div className="wb-page-empty">
        <span>← Відкрий картку зі списку або створи нову</span>
      </div>
    );
  }

  const update = (field, value) => {
    setDraft(prev => ({ ...prev, [field]: value }));
    setDirty(true);
    setSaved(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = { ...draft };
      if (imageRef.current?.files[0]) payload.image = imageRef.current.files[0];
      await updateCard(worldId, activeCard.id, payload);
      setDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const isCharacter = draft.card_type === "character";

  // D&D sheet view — dark container, no parchment
  if (showSheet && isCharacter) {
    return (
      <div className="wb-dnd-container">
        <div className="wb-dnd-back">
          <button className="wb-btn-ghost" onClick={() => setShowSheet(false)}>
            ← {activeCard.name}
          </button>
        </div>
        <DnDSheetForm sheet={activeCard.dnd_sheet} worldId={worldId} cardId={activeCard.id} />
      </div>
    );
  }

  // Book page view
  return (
    <div className="wb-book-page">
      {/* ── Верхня смуга: мета + дії ── */}
      <div className="wb-page-topstrip">
        <select
          className="wb-page-select"
          value={draft.card_type}
          onChange={e => update("card_type", e.target.value)}
        >
          {CARD_TYPE_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <span className="wb-page-strip-sep">·</span>

        <select
          className="wb-page-select"
          value={draft.folder || ""}
          onChange={e => update("folder", e.target.value || null)}
        >
          <option value="">Без папки</option>
          {folders?.map(f => (
            <option key={f.id} value={f.id}>{"  ".repeat(f._depth || 0)}{f.name}</option>
          ))}
        </select>

        <span className="wb-page-strip-sep">·</span>

        <label className="wb-page-wiki-lbl">
          <input
            type="checkbox"
            checked={draft.is_visible_in_wiki}
            onChange={e => update("is_visible_in_wiki", e.target.checked)}
          />
          📖 Вікі
        </label>

        <div className="wb-page-strip-right">
          <label className="wb-page-img-btn" title="Зображення картки">
            <input
              type="file"
              accept="image/*"
              ref={imageRef}
              style={{ display: "none" }}
              onChange={() => setDirty(true)}
            />
            🖼
          </label>

          {isCharacter && (
            <button
              className="wb-page-sheet-btn"
              onClick={() => setShowSheet(true)}
            >
              D&D
            </button>
          )}

          {dirty && (
            <button className="wb-page-save-btn" onClick={handleSave} disabled={saving}>
              {saving ? "…" : "Зберегти"}
            </button>
          )}
          {saved && !dirty && (
            <span className="wb-page-saved-mark">✓ Збережено</span>
          )}
        </div>
      </div>

      {/* ── Тіло сторінки ── */}
      <div className="wb-page-body">
        {activeCard.image && (
          <div className="wb-page-image-block">
            <img src={activeCard.image} alt={activeCard.name} className="wb-page-image" />
          </div>
        )}

        <input
          className="wb-page-title"
          value={draft.name}
          onChange={e => update("name", e.target.value)}
          placeholder="Назва..."
        />

        <div className="wb-page-ornament">— ◆ —</div>

        <textarea
          ref={descRef}
          className="wb-page-desc"
          value={draft.description}
          onChange={e => {
            update("description", e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = e.target.scrollHeight + "px";
          }}
          placeholder="Опис..."
          rows={1}
        />

        <CardBlocks
          worldId={worldId}
          cardId={activeCard.id}
          blocks={activeCard.blocks || []}
        />
      </div>
    </div>
  );
}
