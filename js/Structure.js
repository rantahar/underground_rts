// js/Structure.js
/**
 * Represents a generic structure in the game world.
 * @class
 */
class Structure {
    /**
     * Creates an instance of Structure.
     * @param {World} world - The game world instance.
     * @param {number} c - The column position of the structure.
     * @param {number} r - The row position of the structure.
     * @param {string} type - The type of the structure (e.g., 'QUEEN').
     * @param {string} [team=Config.TEAM_PLAYER] - The team of the structure ('PLAYER' or 'ENEMY').
     */
    constructor(world, c, r, type, team = Config.TEAM_PLAYER) {
        /**
         * The game world instance.
         * @type {World}
         */
        this.world = world;
        /**
         * The column position of the structure.
         * @type {number}
         */
        this.c = c;
        /**
         * The row position of the structure.
         * @type {number}
         */
        this.r = r;
        /**
         * The type of the structure.
         * @type {string}
         */
        this.type = type;
        /**
         * The team of the structure.
         * @type {string}
         */
        this.team = team;

        // Fetch structure data early, required for role and hp initialization
        const structureData = (typeof STRUCTURE_TYPES !== 'undefined' && this.type && STRUCTURE_TYPES[this.type]) || {};

        /**
         * The role of the structure (e.g., 'DROP_OFF').
         * @type {string|undefined}
         */
        this.role = structureData.role;

        /**
         * The structure's current hit points.
         * @type {number}
         */
        this.hp = structureData.hp || 100; // Initialize HP based on data or default
        /**
         * Flag indicating if the structure is dead.
         * @type {boolean}
         */
        this.dead = false;
        /**
         * The amount of food stored in the structure.
         * @type {number}
         */
        this.foodStore = 0;
    }
    
        /**
         * Applies damage to the structure.
         * @param {number} damage - The amount of damage to apply.
         */
        takeDamage(damage) {
            if (this.dead) return;
            this.hp -= damage;
            if (this.hp <= 0) {
                this.hp = 0;
                this.dead = true;
                console.log(`${this.type} (${this.team}) at ${this.c}, ${this.r} was destroyed!`);
                // Signal the game/world about the structure's destruction
                if (typeof Game !== 'undefined' && Game.instance && Game.instance.handleStructureDestroyed) {
                    Game.instance.handleStructureDestroyed(this);
                }
            }
        }

    /**
     * Deposits a specified amount of food into the structure's food store.
     * @param {number} amount - The amount of food to deposit.
     */
    depositFood(amount) {
        // If this is a player-controlled drop-off structure (but not the primary Queen),
        // we delegate the deposit to the player Queen's food store for global tracking.
        if (this.team === Config.TEAM_PLAYER && this.role === 'DROP_OFF' && typeof Game !== 'undefined' && Game.instance) {
            const playerQueen = Game.instance.queen;
            // Ensure we found the Queen and we aren't the Queen itself (to prevent infinite recursion)
            if (playerQueen && playerQueen !== this) {
                playerQueen.depositFood(amount);
                // Do not store food locally in secondary drop-off, as the Queen tracks it globally.
                return;
            }
        }
        
        // If this is the Queen (player or enemy) or a non-drop-off structure, store food locally.
        this.foodStore += amount;
    }

    /**
     * Updates the structure's state. Required for compatibility with Game.js update loop.
     * @param {number} deltaTime - The time elapsed since the last update.
     */
    update(deltaTime) {
        // Base structures currently don't need complex updates, but Queen subclass does.
    }
    
    /**
     * Renders the structure on the canvas.
     * @param {CanvasRenderingContext2D} ctx - The rendering context.
     * @param {number} cameraX - The world's camera X offset.
     * @param {number} cameraY - The world's camera Y offset.
     * @param {number} zoomLevel - The current zoom level.
     */
    render(ctx, cameraX, cameraY, zoomLevel) {
        // Fog of War: If the structure's tile is unexplored, do not draw it.
        if (this.world.visibilityGrid[this.r] &&
            this.world.visibilityGrid[this.r][this.c] === Config.VISIBILITY_UNEXPLORED) {
            return;
        }

        const TILE_SIZE = Config.TILE_SIZE;
        const x = (this.c * TILE_SIZE - cameraX) * zoomLevel;
        const y = (this.r * TILE_SIZE - cameraY) * zoomLevel;
        const size = TILE_SIZE * zoomLevel;
        
        // StructureData should contain color and shape
        const structureData = (typeof STRUCTURE_TYPES !== 'undefined' && this.type && STRUCTURE_TYPES[this.type]);
        
        if (!structureData || !structureData.color) return; // Cannot render without data
        
        ctx.fillStyle = structureData.color;
        
        // Default to rendering as a square tile
        if (structureData.shape === 'SQUARE') {
            ctx.fillRect(x, y, size, size);
        } else {
            // Draw a circle/crosshair for visibility if shape is undefined
            ctx.fillRect(x + size * 0.25, y + size * 0.25, size * 0.5, size * 0.5);
        }
    }
}