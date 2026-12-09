export const campaignCategories = [
    { 
        id: 'locations', 
        label: 'Міста та Поселення', 
        icon: '🏰', 
        fields: ['government', 'population', 'climate'],
        references: { 'government': 'factions' } 
    },
    { 
        id: 'characters', 
        label: 'Персонажі та NPC', 
        icon: '👤', 
        fields: ['location', 'faction', 'race', 'class'],
        references: { 'location': 'locations', 'faction': 'factions' }
    },
    { 
        id: 'factions', 
        label: 'Фракції та Гільдії', 
        icon: '🚩', 
        fields: ['leader', 'influence', 'goals'],
        references: { 'leader': 'characters' }
    },
    { id: 'artifacts', label: 'Артефакти', icon: '💎', fields: ['origin', 'rarity'], references: { 'origin': 'locations' } },
    { id: 'pantheon', label: 'Боги', icon: '✨', fields: ['domain', 'symbols'] },
    { id: 'nature', label: 'Флора та Фауна', icon: '🌿', fields: ['habitat', 'danger_level'] }
];