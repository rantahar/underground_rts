const STRUCTURE_TYPES = {
    // Queen structure data (copied from js/Queen.js and js/Structure.js defaults)
    "QUEEN": {
        type: 'QUEEN',
        hp: 100, // Base HP, previously default in Structure.js
        // Color is handled dynamically in Queen.js based on team, so not stored here.
    },
    // Storage structure data
    "STORAGE": {
        type: 'STORAGE',
        hp: 50, // Standard storage HP
        cost: 50,
        color: '#FFD700', // Gold color
        shape: 'SQUARE',
        role: 'DROP_OFF' // Can receive resources
    }
};