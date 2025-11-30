// js/Game.js
/**
 * Main game class responsible for initializing and managing the game loop,
 * world, ants, and structures.
 * @class
 */
class Game {
    /**
     * Creates an instance of Game.
     */
    constructor() {
        /**
         * The HTML canvas element for rendering.
         * @type {HTMLCanvasElement}
         */
        this.canvas = document.getElementById('gameCanvas');
        /**
         * The 2D rendering context of the canvas.
         * @type {CanvasRenderingContext2D}
         */
        this.ctx = this.canvas.getContext('2d');

        this.resizeCanvas();
        window.addEventListener('resize', this.resizeCanvas.bind(this));

        /**
         * The game world instance.
         * @type {World}
         */
        this.world = new World(this.canvas);
        /**
         * The job manager instance for assigning tasks to ants.
         * @type {JobManager}
         */
        this.jobManager = new JobManager(this.world);
        this.world.jobManager = this.jobManager;

        /**
         * The input handler for user interactions.
         * @type {Input}
         */
        this.input = new Input(this.canvas, this.world, this.jobManager);
        this.input.game = this;

        /**
         * The sound manager instance for procedural audio.
         * @type {SoundManager}
         */
        this.soundManager = new SoundManager();

        // Handle browser policy: resume AudioContext on first user interaction
        const resumeContextHandler = () => {
            this.soundManager.resumeContext();
            this.canvas.removeEventListener('click', resumeContextHandler);
        };
        this.canvas.addEventListener('click', resumeContextHandler);

        // Determine Queen spawn locations randomly, ensuring separation
        // Use the left half of the map for player and right half for enemy, focusing on the dirt layer.
        const playerSpawn = this._findRandomSpawnLocation(0, Math.floor(Config.MAP_WIDTH / 2));
        const enemySpawn = this._findRandomSpawnLocation(Math.floor(Config.MAP_WIDTH / 2), Config.MAP_WIDTH);

        if (!playerSpawn || !enemySpawn) {
            console.error("Failed to find valid queen spawn locations. Aborting game setup.");
            return;
        }

        const queenCol = playerSpawn.col;
        const queenRow = playerSpawn.row;

        const enemyQueenCol = enemySpawn.col;
        const enemyQueenRow = enemySpawn.row;

        let startAntCol = queenCol;
        let startAntRow = queenRow + 1; // Spawn worker below the Queen

        /**
         * Array containing all active ants in the game.
         * @type {Ant[]}
         */
        this.ants = [];
        /**
         * Array containing all structures in the game.
         * @type {Structure[]}
         */
        this.structures = [];

        /**
         * The player queen structure.
         * @type {Queen}
         */
        this.queen = new Queen(this.world, queenCol, queenRow, Config.TEAM_PLAYER);
        this.structures.push(this.queen);

        // Clear the immediate area around the player queen
        this.world.clearAreaForStructure(queenCol, queenRow);
        // Initialize FoW visibility only for the player's starting area
        this.world.initializeFowVisibility(queenCol, queenRow);
 
        // Spawn Enemy Queen
        this.enemyQueen = new Queen(this.world, enemyQueenCol, enemyQueenRow, Config.TEAM_ENEMY);
        this.structures.push(this.enemyQueen);

        // Clear the immediate area around the enemy queen (map clearing, NO FOW init)
        this.world.clearAreaForStructure(enemyQueenCol, enemyQueenRow);
 
        // Center camera on the Player Queen at startup
        const worldCenterQueenX = queenCol * Config.TILE_SIZE + Config.TILE_SIZE / 2;
        const worldCenterQueenY = queenRow * Config.TILE_SIZE + Config.TILE_SIZE / 2;
        
        this.world.cameraX = worldCenterQueenX - (this.canvas.width / 2 / this.world.zoomLevel);
        this.world.cameraY = worldCenterQueenY - (this.canvas.height / 2 / this.world.zoomLevel);
        this.world.clampCamera(); // Ensure the camera stays within bounds
 
        this.spawnAnt(startAntCol, startAntRow, "WORKER", this.queen); // Spawn initial ant for player
 
        /**
         * Timestamp of the last animation frame.
         * @type {number}
         */
        this.lastFrameTime = 0;
        this.gameLoop = this.gameLoop.bind(this);
        Game.instance = this;

        // Initialize the build menu UI elements
        this.initBuildMenu();
    }
    
    /**
     * Finds a random valid, empty (SKY) tile within the defined dirt/cave layers in a horizontal range.
     * @param {number} minCol - Minimum column boundary (inclusive).
     * @param {number} maxCol - Maximum column boundary (exclusive).
     * @returns {{col: number, row: number}|null} A tile coordinate object or null if none found.
     * @private
     */
    _findRandomSpawnLocation(minCol, maxCol) {
        const maxTries = Config.SPAWN_LOCATION_MAX_TRIES;
        const topRow = Config.SKY_ROWS;
        const bottomRow = Config.MAP_HEIGHT - Config.BEDROCK_ROWS;

        for (let i = 0; i < maxTries; i++) {
            const col = Math.floor(Math.random() * (maxCol - minCol)) + minCol;
            // Pick a row within the dirt layer (excluding bedrock and sky layer)
            const row = Math.floor(Math.random() * (bottomRow - topRow)) + topRow;

            // Check boundaries and if tile is currently SKY
            if (col >= 0 && col < Config.MAP_WIDTH &&
                row >= topRow && row < bottomRow) {
                
                // We use the world grid directly to check the tile type
                const tile = this.world.grid[row][col];
                // Ant spawn must occur on the navigable CAVEs tile
                if (tile === Config.TILE_TYPE_CAVE) {
                    return { col, row };
                }
            }
        }
        return null; // Failed to find a valid spawn target
    }
 
    /**
     * Resizes the canvas to fill the window and clamps the camera.
     */
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        if (this.world) {
            this.world.clampCamera();
            this.world.render();
        }
    }

    /**
     * Starts the game loop.
     */
    start() {
        requestAnimationFrame(this.gameLoop);
    }

    /**
     * The main game loop, called on each animation frame.
     * @param {DOMHighResTimeStamp} currentTime - The current time provided by requestAnimationFrame.
     */
    gameLoop(currentTime) {
        const deltaTime = currentTime - this.lastFrameTime;
        this.lastFrameTime = currentTime;

        this.update(deltaTime);

        // Clear the canvas with the new background color
        this.ctx.fillStyle = Config.COLORS.SKY;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.world.render();

        // Render structures using their own render methods
        this.structures = this.structures.filter(s => !s.dead); // Clean up dead structures
        this.structures.forEach(structure => {
            // Only render structures on explored tiles
            if (this.world.isTileExplored(structure.c, structure.r) && structure.render) {
                structure.render(this.ctx, this.world.cameraX, this.world.cameraY, this.world.zoomLevel);
            }
        });

        this.ants = this.ants.filter(ant => !ant.dead); // Clean up dead ants
        this.ants.forEach(ant => {
            // Only render ants on explored tiles
            if (this.world.isTileExplored(ant.col, ant.row)) {
                ant.render(this.ctx, this.world.cameraX, this.world.cameraY, this.world.zoomLevel);
            }
        });

        // Draw job markers *after* entities, as requested, to appear on top
        // This is primarily for ATTACK markers drawn on entities/structures.
        if (this.world.drawJobMarkers) {
            this.world.drawJobMarkers(this.ctx);
        }

        this.renderUI();

        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Updates the game state, including all ants and structures.
     * @param {number} deltaTime - The time elapsed since the last update.
     */
    update(deltaTime) {
        // Update FoW based on unit positions (Visibility update logic)
        this.world.updateVisibility();

        this.ants.forEach(ant => ant.update());
        this.structures.forEach(structure => structure.update());
    }

    /**
     * Spawns a new ant at the specified coordinates.
     * @param {number} col - The column to spawn the ant.
     * @param {number} row - The row to spawn the ant.
     * @param {string} type - The type of unit to spawn (e.g., "WORKER", "SOLDIER").
     * @param {Queen} queen - The Queen structure that is spawning this ant.
     */
    spawnAnt(col, row, type = "WORKER", queen = this.queen) {
        // The queen parameter defaults to the player queen for easy calls from UI/player logic.
        const newAnt = new Ant(this.world, this.jobManager, this.ants.length + 1, col, row, type, queen);
        this.ants.push(newAnt);
    }
    
    /**
     * Retrieves an Ant by its unique ID.
     * @param {number} id - The unique ID of the ant.
     * @returns {Ant|null} The ant instance, or null if not found.
     */
    getAntById(id) {
        return this.ants.find(ant => ant.id === id) || null;
    }

    /**
     * Handles the destruction of a structure, checking for game-ending conditions.
     * @param {Structure} structure - The structure that was destroyed.
     */
    handleStructureDestroyed(structure) {
        if (structure.type === 'QUEEN') {
            console.log(`The Queen of team ${structure.team} was destroyed!`);
            
            if (structure.team === Config.TEAM_PLAYER) {
                this.queen = null;
                console.log("GAME OVER: Player Queen destroyed!");
                // Future: Implement game over screen/state
            } else if (structure.team === Config.TEAM_ENEMY) {
                this.enemyQueen = null;
                console.log("VICTORY: Enemy Queen destroyed!");
                // Future: Implement victory screen/state
            }
        }
        // General structures are cleaned up by the structures filter in the gameLoop (line 124)
    }
    /**
     * Statically retrieves the Queen instance.
     * @returns {Queen|null} The Player Queen instance if found, otherwise null.
     */
    static getQueen() {
        if (!Game.instance || !Game.instance.queen) {
            console.error("Player Queen or Game instance not found!");
            return null;
        }
        return Game.instance.queen;
    }

    /**
     * Statically retrieves all structures in the game.
     * @returns {Structure[]} Array of all active structures.
     */
    static getStructures() {
        if (!Game.instance) return [];
        return Game.instance.structures;
    }

    /**
     * Renders the user interface elements (e.g., food count, ant population).
     */
    renderUI() {
        this.ctx.fillStyle = 'white';
        this.ctx.font = '16px Arial';
        const food = this.queen ? this.queen.foodStore : 0;
        const maxPopulation = Math.floor(this.world.countEmptyTiles() / Config.TILES_PER_ANT);
        this.ctx.fillText(`Food: ${food} | Ants: ${this.ants.length} / Cap: ${maxPopulation}`, 10, 20);
    }

    /**
     * Creates the dynamic UI elements for unit building based on UnitData.
     */
    initBuildMenu() {
        const buildMenu = document.getElementById('build-menu');
        if (!buildMenu) return;

        buildMenu.innerHTML = ''; // Clear existing buttons

        // 1. UNIT PRODUCTION SECTION
        const unitTitle = document.createElement('h4');
        unitTitle.textContent = 'Units';
        unitTitle.style.margin = '5px 10px 0';
        unitTitle.style.color = 'white';
        unitTitle.style.display = 'inline-block';
        buildMenu.appendChild(unitTitle);

        if (typeof UNIT_TYPES === 'undefined') {
            console.error("UNIT_TYPES not defined. Ensure UnitData.js is loaded.");
        } else {
            for (const unitType in UNIT_TYPES) {
                const data = UNIT_TYPES[unitType];
                const button = document.createElement('button');
                button.textContent = `${unitType} (${data.cost} Food)`;
                // NOTE: Using a reference to this.queen to call addToQueue
                button.onclick = () => {
                    this.queen.addToQueue(unitType);
                };
                buildMenu.appendChild(button);
            }
        }

        // 2. BUILDING SECTION
        const structureTitle = document.createElement('h4');
        structureTitle.textContent = 'Buildings';
        structureTitle.style.margin = '5px 10px 0 30px';
        structureTitle.style.color = 'white';
        structureTitle.style.display = 'inline-block';
        buildMenu.appendChild(structureTitle);

        if (typeof STRUCTURE_TYPES === 'undefined') {
            console.error("STRUCTURE_TYPES not defined. Ensure StructureData.js is loaded.");
        } else {
            for (const structType in STRUCTURE_TYPES) {
                const data = STRUCTURE_TYPES[structType];
                
                // Skip Queen as it's not buildable via this UI
                if (structType === 'QUEEN') continue;

                const button = document.createElement('button');
                button.textContent = `${structType} (${data.cost} Food)`;
                
                // Placement Logic: Clicking sets Input.mode to 'BUILD_X'
                button.onclick = () => {
                    // Check if player has enough food
                    if (this.queen.foodStore < data.cost) {
                        console.log(`Not enough food to build ${structType}. Required: ${data.cost}`);
                        return;
                    }

                    // Set input mode to building placement
                    if (this.input) {
                        this.input.setMode(`BUILD_${structType}`, data);
                    }
                };
                buildMenu.appendChild(button);
            }
        }
    }
}

/**
 * Static instance of the Game class for global access.
 * @type {Game}
 */
Game.instance = null;