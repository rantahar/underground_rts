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
     * @param {string} [team='PLAYER'] - The team of the structure ('PLAYER' or 'ENEMY').
     */
    constructor(world, c, r, type, team = 'PLAYER') {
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
        /**
         * The structure's current hit points.
         * @type {number}
         */
        this.hp = 100;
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
            }
        }

    /**
     * Deposits a specified amount of food into the structure's food store.
     * @param {number} amount - The amount of food to deposit.
     */
    depositFood(amount) {
        this.foodStore += amount;
    }
}