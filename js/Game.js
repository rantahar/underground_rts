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

        let startAntCol = Math.floor(Config.MAP_WIDTH / 2);
        let startAntRow = Math.floor(Config.SKY_ROWS / 2);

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

        const queenCol = Math.floor(Config.MAP_WIDTH / 2);
        const queenRow = Config.SKY_ROWS;
        /**
         * The queen structure.
         * @type {Queen}
         */
        this.queen = new Queen(this.world, queenCol, queenRow, 'PLAYER');
        this.structures.push(this.queen);
 
        // Spawn Enemy Queen far away
        const enemyQueenCol = Config.MAP_WIDTH - queenCol;
        const enemyQueenRow = Config.MAP_HEIGHT - queenRow - 1; // Put her in the ground
        this.enemyQueen = new Queen(this.world, enemyQueenCol, enemyQueenRow, 'ENEMY');
        this.structures.push(this.enemyQueen);

        this.spawnAnt(startAntCol, startAntRow);
 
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
            if (structure.render) { // Ensure the structure has a render method
                structure.render(this.ctx, this.world.cameraX, this.world.cameraY, this.world.zoomLevel);
            }
        });

        this.ants.forEach(ant => {
            ant.render(this.ctx, this.world.cameraX, this.world.cameraY, this.world.zoomLevel);
        });

        this.renderUI();

        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Updates the game state, including all ants and structures.
     * @param {number} deltaTime - The time elapsed since the last update.
     */
    update(deltaTime) {
        this.ants.forEach(ant => ant.update());
        this.structures.forEach(structure => structure.update());
    }

    /**
     * Spawns a new ant at the specified coordinates.
     * @param {number} col - The column to spawn the ant.
     * @param {number} row - The row to spawn the ant.
     * @param {string} type - The type of unit to spawn (e.g., "WORKER", "SOLDIER").
     */
    spawnAnt(col, row, type = "WORKER") {
        const newAnt = new Ant(this.world, this.jobManager, this.ants.length + 1, col, row, type);
        this.ants.push(newAnt);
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

        // Ensure UnitData.js has been loaded and exposed UNIT_TYPES globally
        if (typeof UNIT_TYPES === 'undefined') {
            console.error("UNIT_TYPES not defined. Ensure UnitData.js is loaded.");
            return;
        }

        buildMenu.innerHTML = ''; // Clear existing buttons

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
}

/**
 * Static instance of the Game class for global access.
 * @type {Game}
 */
Game.instance = null;