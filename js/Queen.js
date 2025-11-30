// js/Queen.js
//

/**
 * Represents the Queen ant, a special structure responsible for spawning new ants
 * and storing food.
 * @class
 * @extends Structure
 */
class Queen extends Structure {
    /**
     * Creates an instance of Queen.
     * @param {World} world - The game world instance.
     * @param {number} c - The column position of the queen.
     * @param {number} r - The row position of the queen.
     */
    constructor(world, c, r, team = Config.TEAM_PLAYER) {
        const queenType = STRUCTURE_TYPES && STRUCTURE_TYPES.QUEEN ? STRUCTURE_TYPES.QUEEN.type : 'QUEEN';
        super(world, c, r, queenType, team);
        console.log(`Creating Queen: Team=${team}, Pos=(${c}, ${r})`);
        this.color = team === Config.TEAM_PLAYER ? Config.COLORS.QUEEN : Config.COLORS.ENEMY_QUEEN; // Set queen's specific color
        this.role = 'DROP_OFF'; // Explicitly set role for Ant's _findClosestDropOff() logic
        
        /**
         * Flag indicating if this Queen is controlled by AI.
         * @type {boolean}
         */
        this.isAI = team === Config.TEAM_ENEMY;

        /**
         * Timer for AI passive food gain.
         * @type {number}
         */
        this.aiFoodCooldown = 0; // Frames until next AI food gain
        
        /**
         * Cooldown timer for spawning new units.
         * @type {number}
         */
        this.spawnCooldown = 0; // Frames until next unit can be spawned

        /**
         * Queue of unit types waiting to be built.
         * @type {Array<string>}
         */
        this.buildQueue = [];

        this.logCooldown = 0; // Frames until next log message
    }

    /**
     * Adds a unit type to the production queue.
     * @param {string} type - The unit type string (e.g., "WORKER").
     */
    addToQueue(type) {
        if (UNIT_TYPES[type]) {
            this.buildQueue.push(type);
        } else {
            console.error(`Attempted to queue unknown unit type: ${type}`);
        }
    }

    /**
     * Updates the Queen's state, including managing unit production.
     */
    update() {
        if (this.spawnCooldown > 0) {
            this.spawnCooldown--;
        }

        const maxPopulation = Math.floor(this.world.countEmptyTiles() / Config.TILES_PER_ANT);
        const currentPopulation = Game.instance.ants.filter(ant => ant.queen === this).length; // Only count ants belonging to this queen
        
        if (this.logCooldown > 0) {
            this.logCooldown--;
        } else {
            console.log(`[${this.team}] Food: ${this.foodStore} | Ants: ${currentPopulation} / Max: ${maxPopulation} | Queue: ${this.buildQueue.length}`);
            this.logCooldown = Config.QUEEN_LOG_COOLDOWN; // Log every 60 frames (approx 1 second at 60 FPS)
        }
 
        // --- AI LOGIC ---
        if (this.isAI) {
            this._runAILogic(currentPopulation, maxPopulation);
        }
        // --- END AI LOGIC ---


        // 1. Check if we can spawn a unit from the queue
        if (currentPopulation < maxPopulation && this.spawnCooldown === 0 && this.buildQueue.length > 0) {
           
           const unitTypeToSpawn = this.buildQueue[0];
           const typeData = UNIT_TYPES[unitTypeToSpawn];
           
           if (!typeData) {
               console.error(`Invalid unit type found in queue: ${unitTypeToSpawn}. Removing.`);
               this.buildQueue.shift(); // Remove invalid item
               return;
           }

           const costToSpawn = typeData.cost;

           if (this.foodStore >= costToSpawn) {
               // Perform spawn
               this.foodStore -= costToSpawn;
               this.buildQueue.shift(); // Dequeue
               Game.instance.spawnAnt(this.c, this.r, unitTypeToSpawn, this); // Pass Queen instance to Ant
               Game.instance.soundManager.playSpawn(); // Play spawn sound
               this.spawnCooldown = 15; // Set a small cooldown (e.g., 15 frames)
           }
        }
    }

    /**
     * Executes the enemy AI logic for food generation and unit queuing.
     * @param {number} currentPopulation - Current number of ants controlled by this Queen.
     * @param {number} maxPopulation - Maximum population capacity.
     * @private
     */
    _runAILogic(currentPopulation, maxPopulation) {
        // Passive food income
        if (this.aiFoodCooldown <= 0) {
            this.foodStore += Config.AI_FOOD_AMOUNT;
            this.aiFoodCooldown = Config.AI_FOOD_COOLDOWN;
        } else {
            this.aiFoodCooldown--;
        }

        // AI Spawning Logic
        if (currentPopulation < maxPopulation && this.buildQueue.length === 0) {
            let unitTypeToQueue = 'WORKER';

            // 50% chance for SOLDIER
            if (Math.random() < 0.5) {
                unitTypeToQueue = 'SOLDIER';
            }
            
            // Queue the selected unit type regardless of current food store
            this.addToQueue(unitTypeToQueue);
        }
    }

    /**
     * Renders the Queen on the canvas.
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context of the canvas.
     * @param {number} cameraX - The X-coordinate of the camera.
     * @param {number} cameraY - The Y-coordinate of the camera.
     * @param {number} zoomLevel - The current zoom level.
     */
    render(ctx, cameraX, cameraY, zoomLevel) {
        const x = (this.c * Config.TILE_SIZE + Config.TILE_SIZE / 2 - cameraX) * zoomLevel;
        const y = (this.r * Config.TILE_SIZE + Config.TILE_SIZE / 2 - cameraY) * zoomLevel;
        const size = Config.TILE_SIZE * 0.8 * zoomLevel; // Slightly smaller than tile

        ctx.save();
        ctx.translate(x, y);

        // No glow or additive blending for the queen
        
        // Draw a hexagon for the Queen
        // Draw a hexagon for the Queen
        ctx.fillStyle = this.color;
        
        // Draw outline based on team
        if (this.team === Config.TEAM_ENEMY) {
            ctx.strokeStyle = Config.COLORS.ENEMY_QUEEN_STROKE;
        } else {
            ctx.strokeStyle = 'white';
        }
        ctx.lineWidth = 3; // Thick white outline

        ctx.beginPath();
        // A pentagon would have 5, (Math.PI / 2) is a good starting offset for upright
        // A hexagon has 6 sides
        const sides = 6;
        for (let i = 0; i < sides; i++) {
            const angle = (Math.PI / (sides / 2)) * i + Math.PI / 6; // + Math.PI / 6 to make it point up
            ctx.lineTo(size * Math.cos(angle), size * Math.sin(angle));
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Optionally draw food count
        if (this.foodStore > 0) {
            ctx.font = `${10 * zoomLevel}px Arial`;
            ctx.fillStyle = 'white';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.foodStore, 0, 0);
        }

        ctx.restore();
    }
}

// Inherit the takeDamage method from Structure
Queen.prototype.takeDamage = Structure.prototype.takeDamage;