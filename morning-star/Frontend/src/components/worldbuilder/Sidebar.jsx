import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useWorldBuilder } from "../../context/WorldBuilderContext";

const CARD_TYPE_ICONS = {
  character: "👤",
  location:  "📍",
  map:       "🗺️",
  creature:  "🐉",
  weapon:    "⚔️",
  item:      "🎒",
  faction:   "⚑",
  event:     "📅",
  other:     "📄",
};

const DRAG_MIME = "application/x-wb-move";

// Кожен id папки → Set id усіх її нащадків. Використовується, щоб не дати
// перетягнути папку всередину самої себе чи власного нащадка (цикл).
function buildDescendantMap(folders) {
  const map = {};
  const collect = (folder, set) => {
    folder.children?.forEach((child) => {
      set.add(child.id);
      collect(child, set);
    });
  };
  const walk = (list) => {
    list?.forEach((f) => {
      const set = new Set();
      collect(f, set);
      map[f.id] = set;
      walk(f.children);
    });
  };
  walk(folders);
  return map;
}

function CardItem({ card, worldId, isActive, onClick }) {
  const { deleteCard } = useWorldBuilder();
  const [hover, setHover] = useState(false);

  const handleDragStart = (e) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ type: "card", id: card.id }));
  };

  return (
    <div
      className={`wb-sidebar-card ${isActive ? "active" : ""}`}
      onClick={() => onClick(card)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      draggable
      onDragStart={handleDragStart}
      title={card.name}
    >
      <span className="wb-sidebar-icon">{CARD_TYPE_ICONS[card.card_type] || "📄"}</span>
      <span className="wb-sidebar-card-name">{card.name}</span>
      {hover && (
        <button
          className="wb-sidebar-delete"
          onClick={e => {
            e.stopPropagation();
            if (confirm(`Видалити "${card.name}"?`)) deleteCard(worldId, card.id);
          }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

function FolderItem({ folder, worldId, activeCard, onCardClick, descendantMap, closedIds, toggleFolder }) {
  const { deleteFolder, updateFolder, updateCard } = useWorldBuilder();
  const open = !closedIds.has(folder.id);
  const [editing,  setEditing]  = useState(false);
  const [name,     setName]     = useState(folder.name);
  const [hover,    setHover]    = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleRename = async (e) => {
    e?.preventDefault();
    if (name.trim() && name !== folder.name) await updateFolder(worldId, folder.id, { name });
    setEditing(false);
  };

  const handleDragStart = (e) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ type: "folder", id: folder.id }));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const raw = e.dataTransfer.getData(DRAG_MIME);
    if (!raw) return;
    const { type, id } = JSON.parse(raw);
    if (type === "card") {
      await updateCard(worldId, id, { folder: folder.id });
    } else if (type === "folder") {
      if (id === folder.id) return; // сама на себе
      if (descendantMap[id]?.has(folder.id)) return; // не можна в свого нащадка
      await updateFolder(worldId, id, { parent: folder.id });
    }
  };

  return (
    <div className="wb-sidebar-folder">
      <div
        className={`wb-sidebar-folder-header ${dragOver ? "drag-over" : ""}`}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        draggable={!editing}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <span className="wb-sidebar-folder-toggle" onClick={() => toggleFolder(folder.id)}>
          {open ? "▾" : "▸"}
        </span>

        {editing ? (
          <form onSubmit={handleRename} className="wb-sidebar-rename-form">
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              autoFocus
              onBlur={handleRename}
            />
          </form>
        ) : (
          <span
            className="wb-sidebar-folder-name"
            onDoubleClick={() => setEditing(true)}
            onClick={() => toggleFolder(folder.id)}
            title={folder.name}
          >
            📁 {folder.name}
          </span>
        )}

        {hover && !editing && (
          <button
            className="wb-sidebar-folder-delete"
            onClick={e => {
              e.stopPropagation();
              if (confirm(`Видалити папку "${folder.name}" і весь її вміст?`))
                deleteFolder(worldId, folder.id);
            }}
          >
            ✕
          </button>
        )}
      </div>

      {open && (
        <div className="wb-sidebar-folder-content">
          {folder.cards?.map(card => (
            <CardItem
              key={card.id}
              card={card}
              worldId={worldId}
              isActive={activeCard?.id === card.id}
              onClick={onCardClick}
            />
          ))}
          {folder.children?.map(child => (
            <FolderItem
              key={child.id}
              folder={child}
              worldId={worldId}
              activeCard={activeCard}
              onCardClick={onCardClick}
              descendantMap={descendantMap}
              closedIds={closedIds}
              toggleFolder={toggleFolder}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function collectAllFolderIds(folders, set = new Set()) {
  folders?.forEach((f) => {
    set.add(f.id);
    collectAllFolderIds(f.children, set);
  });
  return set;
}

const MIN_WIDTH = 200;
const MAX_WIDTH = 560;
const DEFAULT_WIDTH = 260;

export default function Sidebar({ world, onCardClick, onAddCard, onAddFolder }) {
  const { activeCard, updateCard, updateFolder } = useWorldBuilder();
  const [width, setWidth] = useState(() => Number(localStorage.getItem("wb-sidebar-width")) || DEFAULT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const [rootDragOver, setRootDragOver] = useState(false);
  const [closedIds, setClosedIds] = useState(() => new Set());
  const resizeStart = useRef(null);

  const descendantMap = useMemo(() => buildDescendantMap(world.folders), [world.folders]);
  const allFolderIds = useMemo(() => collectAllFolderIds(world.folders), [world.folders]);
  const allCollapsed = allFolderIds.size > 0 && [...allFolderIds].every((id) => closedIds.has(id));

  const toggleFolder = useCallback((id) => {
    setClosedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = () => setClosedIds(allCollapsed ? new Set() : new Set(allFolderIds));

  const onResizeMouseDown = (e) => {
    e.preventDefault();
    resizeStart.current = { x: e.clientX, width };
    setResizing(true);
  };

  useEffect(() => {
    if (!resizing) return;
    const onMove = (e) => {
      const delta = e.clientX - resizeStart.current.x;
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, resizeStart.current.width + delta));
      setWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      setWidth((w) => {
        localStorage.setItem("wb-sidebar-width", String(w));
        return w;
      });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing]);

  const handleRootDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!rootDragOver) setRootDragOver(true);
  };

  const handleRootDrop = useCallback(async (e) => {
    e.preventDefault();
    setRootDragOver(false);
    const raw = e.dataTransfer.getData(DRAG_MIME);
    if (!raw) return;
    const { type, id } = JSON.parse(raw);
    if (type === "card") await updateCard(world.id, id, { folder: null });
    else if (type === "folder") await updateFolder(world.id, id, { parent: null });
  }, [world.id, updateCard, updateFolder]);

  return (
    <aside className="wb-sidebar" style={{ width, minWidth: width }}>
      <div className="wb-sidebar-top">
        <h2 className="wb-sidebar-title">{world.name}</h2>
        {allFolderIds.size > 0 && (
          <button
            className="wb-sidebar-btn"
            onClick={toggleAll}
            title={allCollapsed ? "Розгорнути всі папки" : "Згорнути всі папки"}
          >
            {allCollapsed ? "⊞" : "⊟"}
          </button>
        )}
      </div>

      <div
        className={`wb-sidebar-tree ${rootDragOver ? "drag-over-root" : ""}`}
        onDragOver={handleRootDragOver}
        onDragLeave={() => setRootDragOver(false)}
        onDrop={handleRootDrop}
      >
        {world.loose_cards?.map(card => (
          <CardItem
            key={card.id}
            card={card}
            worldId={world.id}
            isActive={activeCard?.id === card.id}
            onClick={onCardClick}
          />
        ))}

        {world.folders?.map(folder => (
          <FolderItem
            key={folder.id}
            folder={folder}
            worldId={world.id}
            activeCard={activeCard}
            onCardClick={onCardClick}
            descendantMap={descendantMap}
            closedIds={closedIds}
            toggleFolder={toggleFolder}
          />
        ))}

        {world.loose_cards?.length === 0 && world.folders?.length === 0 && (
          <p className="wb-sidebar-empty">Порожньо.</p>
        )}
      </div>

      <div className="wb-sidebar-footer">
        <button className="wb-sidebar-footer-btn" onClick={onAddCard}>＋ Картка</button>
        <button className="wb-sidebar-footer-btn" onClick={onAddFolder}>📁 Папка</button>
      </div>

      <div
        className={`wb-sidebar-resize-handle ${resizing ? "active" : ""}`}
        onMouseDown={onResizeMouseDown}
      />
    </aside>
  );
}
