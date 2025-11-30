// js/World.js
/**
 * Represents the game world, managing the grid, tiles, camera, and rendering.
 * @class
 */
class World {
    /**
     * Creates an instance of World.
     * @param {HTMLCanvasElement} canvas - The HTML canvas element for rendering.
     */
    constructor(canvas) { // jobManager is no longer passed here
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.jobManager = null; // Will be set later by Game
        this.grid = [];
        this.visibilityGrid = []; // New: Stores tile visibility (0=unexplored, 1=explored)
        this.foodTiles = []; // New: To store initial food tile locations
        this.cameraX = 0;
        this.cameraY = 0;
        this.zoomLevel = Config.DEFAULT_ZOOM;

        this.initGrid();
    }
    
    /**
     * Clears a 3x3 area at the specified coordinates, changing them to walkable cave tiles.
     * @param {number} col - The central column.
     * @param {number} row - The central row.
     */
    clearAreaForStructure(col, row) {
        // Clear a 3x3 area around the structure for accessibility
        for (let y = row - 1; y <= row + 1; y++) {
            for (let x = col - 1; x <= col + 1; x++) {
                if (x >= 0 && x < Config.MAP_WIDTH && y >= 0 && y < Config.MAP_HEIGHT) {
                    this.grid[y][x] = Config.TILE_TYPE_CAVE;
                }
            }
        }
    }

    /**
     * Initializes Fog of War visibility around the given coordinates, marking the area as explored.
     * Must only be called for the player's starting structures.
     * @param {number} col - The central column.
     * @param {number} row - The central row.
     */
    initializeFowVisibility(col, row) {
        const R = Config.FOG_RADIUS;
        // Clear Fog of War around the starting area (distance R)
        for (let fy = row - R; fy <= row + R; fy++) {
            for (let fx = col - R; fx <= col + R; fx++) {
                if (fx >= 0 && fx < Config.MAP_WIDTH && fy >= 0 && fy < Config.MAP_HEIGHT) {
                    this.visibilityGrid[fy][fx] = Config.VISIBILITY_EXPLORED;
                }
            }
        }
    }


    /**
     * Initializes the game grid with sky, dirt, bedrock, and food tiles.
     */
    initGrid() {
        for (let y = 0; y < Config.MAP_HEIGHT; y++) {
            this.grid[y] = [];
            this.visibilityGrid[y] = []; // Initialize visibility grid
            for (let x = 0; x < Config.MAP_WIDTH; x++) {
                this.visibilityGrid[y][x] = Config.VISIBILITY_UNEXPLORED; // Start unexplored

                const firstDirtRow = Config.SKY_ROWS + Config.CAVE_ROWS;

                if (y < Config.SKY_ROWS) {
                    this.grid[y][x] = Config.TILE_TYPE_SKY; // Blocking area
                } else if (y < firstDirtRow) {
                    this.grid[y][x] = Config.TILE_TYPE_CAVE; // Navigable surface/top layer
                } else if (y >= Config.MAP_HEIGHT - Config.BEDROCK_ROWS) {
                    this.grid[y][x] = Config.TILE_TYPE_BEDROCK;
                } else {
                    // Dirt layer with random caves
                    if (Math.random() < Config.CAVE_DENSITY) {
                        this.grid[y][x] = Config.TILE_TYPE_CAVE; // Cave (air pocket)
                    } else {
                        this.grid[y][x] = Config.TILE_TYPE_DIRT;
                    }
                }
            }
        }

        // Add food clusters (Type 3)
        // Increased density by a factor of 2 (0.025 -> 0.05)
        const foodTileCount = Math.floor(Config.MAP_WIDTH * Config.MAP_HEIGHT * 0.05);
        for (let i = 0; i < foodTileCount; i++) {
            const randX = Math.floor(Math.random() * Config.MAP_WIDTH);
            const randY = Math.floor(Math.random() * (Config.MAP_HEIGHT - Config.SKY_ROWS - Config.BEDROCK_ROWS)) + Config.SKY_ROWS;
            if (this.grid[randY][randX] === Config.TILE_TYPE_DIRT) {
                // Store food as an object for rich resources
                this.grid[randY][randX] = {
                    type: Config.TILE_TYPE_FOOD,
                    amount: Config.INITIAL_FOOD_AMOUNT
                };
                this.foodTiles.push({ c: randX, r: randY }); // Store food tile location
            }
        }

        // Ensure the Queen's starting area is clear (this logic is now handled by clearAreaForQueen in Game.js)
    }

    /**
     * Digs a tile at the specified coordinates, changing it to a cave tile.
     * If a food tile is dug, it returns 'FOOD'. If a dirt tile, it returns 'DIRT'.
     * @param {number} c - The column of the tile to dig.
     * @param {number} r - The row of the tile to dig.
     * @returns {string|null} 'FOOD', 'DIRT' if successful, or null if nothing was dug.
     */
    dig(c, r) {
        if (c >= 0 && c < Config.MAP_WIDTH && r >= 0 && r < Config.MAP_HEIGHT) {
            const tile = this.grid[r][c];
            
            if (tile === Config.TILE_TYPE_DIRT) {
                this.grid[r][c] = Config.TILE_TYPE_CAVE;
                return 'DIRT';
            } else if (typeof tile === 'object' && tile.type === Config.TILE_TYPE_FOOD) {
                // Rich Food Resource
                tile.amount -= Config.FOOD_DIG_AMOUNT;
                
                if (tile.amount <= 0) {
                    this.grid[r][c] = Config.TILE_TYPE_CAVE; // Remove food vein
                    // Filter out the tile location from foodTiles, necessary for job manager
                    this.foodTiles = this.foodTiles.filter(t => t.c !== c || t.r !== r);
                    
                    // Remove the food job associated with this depleted tile
                    if (this.jobManager) {
                        this.jobManager.removeJob(c, r, Config.JOB_TYPE_FOOD);
                    }
                }
                
                return 'FOOD';
            }
        }
        return null; // Return null if nothing was dug
    }

    /**
     * Moves the camera by a given delta.
     * @param {number} dx - The change in X-coordinate for the camera.
     * @param {number} dy - The change in Y-coordinate for the camera.
     */
    moveCamera(dx, dy) {
        this.cameraX += dx / this.zoomLevel;
        this.cameraY += dy / this.zoomLevel;
        this.clampCamera();
    }

    /**
     * Adjusts the zoom level of the camera, centering the zoom around the mouse coordinates.
     * @param {number} amount - The amount to change the zoom level by.
     * @param {number} mouseX - The X-coordinate of the mouse on the canvas.
     * @param {number} mouseY - The Y-coordinate of the mouse on the canvas.
     */
    zoom(amount, mouseX, mouseY) {
        const oldZoom = this.zoomLevel;
        this.zoomLevel = Math.max(Config.MIN_ZOOM, Math.min(Config.MAX_ZOOM, this.zoomLevel + amount));

        // Adjust camera to zoom into mouse position
        const worldX = (mouseX / oldZoom) + this.cameraX;
        const worldY = (mouseY / oldZoom) + this.cameraY;

        this.cameraX = worldX - (mouseX / this.zoomLevel);
        this.cameraY = worldY - (mouseY / this.zoomLevel);
        
        this.clampCamera();
    }

    /**
     * Clamps the camera position within the bounds of the game world.
     */
    clampCamera() {
        const worldPixelWidth = Config.MAP_WIDTH * Config.TILE_SIZE;
        const worldPixelHeight = Config.MAP_HEIGHT * Config.TILE_SIZE;

        const maxCameraX = worldPixelWidth - (this.canvas.width / this.zoomLevel);
        const maxCameraY = worldPixelHeight - (this.canvas.height / this.zoomLevel);
        
        this.cameraX = Math.max(0, Math.min(this.cameraX, Math.max(0, maxCameraX)));
        this.cameraY = Math.max(0, Math.min(this.cameraY, Math.max(0, maxCameraY)));
    }

    /**
     * Renders the game world grid on the canvas, applying camera translation and zoom.
     * Also renders job markers on active job tiles.
     */
    render() {
        this.ctx.save();
        this.ctx.scale(this.zoomLevel, this.zoomLevel);

        const scaledTileSize = Config.TILE_SIZE; // Tile size remains constant in world units
        
        const viewportWorldWidth = this.canvas.width / this.zoomLevel;
        const viewportWorldHeight = this.canvas.height / this.zoomLevel;

        const startTileX = Math.floor(this.cameraX / scaledTileSize);
        const endTileX = Math.min(Config.MAP_WIDTH, startTileX + Math.ceil(viewportWorldWidth / scaledTileSize) + 1);
        const startTileY = Math.floor(this.cameraY / scaledTileSize);
        const endTileY = Math.min(Config.MAP_HEIGHT, startTileY + Math.ceil(viewportWorldHeight / scaledTileSize) + 1);

        for (let y = startTileY; y < endTileY; y++) {
            for (let x = startTileX; x < endTileX; x++) {
                const visibility = this.visibilityGrid[y][x];

                if (visibility === Config.VISIBILITY_UNEXPLORED) {
                    const drawX = (x * scaledTileSize) - this.cameraX;
                    const drawY = (y * scaledTileSize) - this.cameraY;
                    this.ctx.fillStyle = Config.FOG_COLOR;
                    this.ctx.fillRect(drawX, drawY, scaledTileSize, scaledTileSize);
                    continue;
                }

                // Tile is EXPLORED (1), proceed with drawing the actual tile content
                const tile = this.grid[y][x];
                // Determine tileType, which can be an integer or an object
                const tileType = typeof tile === 'object' ? tile.type : tile;

                const drawX = (x * scaledTileSize) - this.cameraX;
                const drawY = (y * scaledTileSize) - this.cameraY;

                // Draw subtle grid line on EVERY visible tile first for the "graph paper" look
                this.ctx.strokeStyle = Config.COLORS.GRID_LINE;
                this.ctx.lineWidth = 1;
                this.ctx.strokeRect(drawX, drawY, scaledTileSize, scaledTileSize);

                switch (tileType) {
                    case Config.TILE_TYPE_SKY:
                        // Sky tiles (blocking) only show the background grid, no fill needed
                        break;
                    case Config.TILE_TYPE_CAVE:
                        this.ctx.fillStyle = Config.COLORS.CAVE;
                        this.ctx.fillRect(drawX, drawY, scaledTileSize, scaledTileSize);
                        // Cave tiles don't need a stroke unless it's a job marker
                        break;
                    case Config.TILE_TYPE_DIRT:
                        this.ctx.fillStyle = Config.COLORS.DIRT;
                        this.ctx.strokeStyle = Config.COLORS.DIRT_STROKE;
                        this.ctx.lineWidth = Config.STROKE_WIDTH;
                        this.ctx.fillRect(drawX, drawY, scaledTileSize, scaledTileSize);
                        this.ctx.strokeRect(drawX, drawY, scaledTileSize, scaledTileSize);
                        break;
                    case Config.TILE_TYPE_BEDROCK:
                        this.ctx.fillStyle = Config.COLORS.BEDROCK; // Should be solid black
                        this.ctx.fillRect(drawX, drawY, scaledTileSize, scaledTileSize);
                        // No glow or special effects for bedrock
                        break;
                    case Config.TILE_TYPE_FOOD:
                        // First, draw the Dirt base
                        this.ctx.fillStyle = Config.COLORS.DIRT;
                        this.ctx.strokeStyle = Config.COLORS.DIRT_STROKE;
                        this.ctx.lineWidth = Config.STROKE_WIDTH;
                        this.ctx.fillRect(drawX, drawY, scaledTileSize, scaledTileSize);
                        this.ctx.strokeRect(drawX, drawY, scaledTileSize, scaledTileSize);

                        // Then, draw the Rich Food Shape (centered diamond)
                        this.ctx.save();
                        this.ctx.translate(drawX + scaledTileSize / 2, drawY + scaledTileSize / 2);
                        this.ctx.rotate(Math.PI / 4); // Rotate 45 degrees for diamond effect

                        // Calculate size based on remaining amount (max 0.5, min 0.1)
                        const maxFoodSize = scaledTileSize * 0.5;
                        const minFoodSize = scaledTileSize * 0.1;
                        // Use a logarithmic scale or clamp to ensure positive division if needed,
                        // but linear is fine if we assume amount > 0 when drawing.
                        const normalizedAmount = Math.max(0, tile.amount) / Config.INITIAL_FOOD_AMOUNT;
                        const foodSize = minFoodSize + (maxFoodSize - minFoodSize) * normalizedAmount;

                        this.ctx.fillStyle = Config.COLORS.FOOD;
                        this.ctx.fillRect(-foodSize / 2, -foodSize / 2, foodSize, foodSize);
                        this.ctx.restore();
                        break;
                    default:
                        this.ctx.fillStyle = '#FF00FF'; // Magenta for unknown tile types
                        this.ctx.fillRect(drawX, drawY, scaledTileSize, scaledTileSize);
                        break; // Added break for completeness
                }

                // Render job marker if tile has an active job
                if (this.jobManager.isJobActive(x, y)) {
                    this.ctx.strokeStyle = Config.JOB_MARKER_COLOR;
                    this.ctx.lineWidth = Config.STROKE_WIDTH;
                    this.ctx.setLineDash([5, 5]); // Dashed line for job marker
                    this.ctx.strokeRect(
                        (x * scaledTileSize) - this.cameraX + Config.STROKE_WIDTH / 2,
                        (y * scaledTileSize) - this.cameraY + Config.STROKE_WIDTH / 2,
                        scaledTileSize - Config.STROKE_WIDTH,
                        scaledTileSize - Config.STROKE_WIDTH
                    );
                    this.ctx.setLineDash([]); // Reset line dash
                }
            }
        }
        this.ctx.restore();
    }
    
    /**
     * Draws visual markers for active jobs, specifically attack job reticles and patrol markers.
     * Must be called after entities are drawn to layer correctly.
     * @param {CanvasRenderingContext2D} ctx - The canvas rendering context.
     */
    drawJobMarkers(ctx) {
        if (!Game.instance || !Game.instance.jobManager) return;

        const game = Game.instance;
        // Include patrol jobs for rendering
        const jobs = [...game.jobManager.jobs, ...game.jobManager.attackJobs, ...game.jobManager.patrolJobs]; 
        const { cameraX, cameraY, zoomLevel } = this;
        const TILE_SIZE = Config.TILE_SIZE;

        ctx.save();
        ctx.scale(zoomLevel, zoomLevel);
        
        // Calculate rotation angle based on game time
        const rotationSpeed = 0.005;
        const rotationAngle = (game.time * rotationSpeed) % (2 * Math.PI);

        // Calculate pulsating alpha (0.5 to 1.0)
        const pulseSpeed = 0.05;
        const alpha = 0.75 + 0.25 * Math.sin(game.time * pulseSpeed);

        for (const job of jobs) {
            
            if (job.type === Config.JOB_TYPE_PATROL && job.team === Config.TEAM_PLAYER) {
                // --- PATROL MARKER (Blue Flag/Shield) ---
                const worldX = (job.c + 0.5) * TILE_SIZE;
                const worldY = (job.r + 0.5) * TILE_SIZE;
                
                const drawX = worldX - cameraX;
                const drawY = worldY - cameraY;
                
                ctx.save();
                ctx.translate(drawX, drawY);

                const S = Config.RETICLE_SIZE * 0.7; // Size of the marker
                // Scale line width inverse to zoom to keep a constant visual thickness
                ctx.lineWidth = Config.STROKE_WIDTH / zoomLevel; 
                ctx.globalAlpha = 1.0; 
                
                // Draw a simple Blue shield/flag shape
                ctx.fillStyle = Config.COLORS.PATROL_MARKER || Config.COLORS.BLUE;
                ctx.strokeStyle = '#000000';
                
                ctx.beginPath();
                // Draw a simple triangle flag
                ctx.moveTo(-S * 0.5, -S);
                ctx.lineTo(S * 0.5, -S * 0.5);
                ctx.lineTo(-S * 0.5, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Draw the pole (vertical line)
                ctx.beginPath();
                ctx.moveTo(-S * 0.5, -S);
                ctx.lineTo(-S * 0.5, S);
                ctx.stroke();
                
                ctx.restore();

            } else if (job.type === Config.JOB_TYPE_ATTACK && job.target && !job.target.dead) {
                // --- ATTACK MARKER (Red Reticle) ---
                const target = job.target;
                
                let worldX, worldY;
                
                // Determine target center position in world pixel coordinates
                if (target.x !== undefined && target.y !== undefined) {
                    // Target is likely an Ant (Unit)
                    worldX = target.x;
                    worldY = target.y;
                } else if (target.c !== undefined && target.r !== undefined) {
                    // Target is likely a Structure
                    worldX = (target.c + 0.5) * TILE_SIZE;
                    worldY = (target.r + 0.5) * TILE_SIZE;
                } else {
                    continue;
                }

                const drawX = worldX - cameraX;
                const drawY = worldY - cameraY;
                
                ctx.save();
                ctx.translate(drawX, drawY);
                ctx.rotate(rotationAngle);

                const R = Config.RETICLE_SIZE; // Half-width/height of the bounding box
                const L = R * 0.4; // Length of the corner segments
                const offset = Config.STROKE_WIDTH / 2; // Offset to account for line thickness

                // Set style
                ctx.strokeStyle = Config.COLORS.ATTACK_MARKER;
                // Scale line width inverse to zoom to keep a constant visual thickness
                ctx.lineWidth = Config.STROKE_WIDTH / zoomLevel;
                ctx.globalAlpha = alpha;
                ctx.lineCap = 'round';

                // Draw the four corner brackets (Reticle)
                
                // Top-Left
                ctx.beginPath();
                ctx.moveTo(-R + offset, -R + offset + L);
                ctx.lineTo(-R + offset, -R + offset);
                ctx.lineTo(-R + offset + L, -R + offset);
                ctx.stroke();

                // Top-Right
                ctx.beginPath();
                ctx.moveTo(R - offset, -R + offset + L);
                ctx.lineTo(R - offset, -R + offset);
                ctx.lineTo(R - offset - L, -R + offset);
                ctx.stroke();

                // Bottom-Left
                ctx.beginPath();
                ctx.moveTo(-R + offset, R - offset - L);
                ctx.lineTo(-R + offset, R - offset);
                ctx.lineTo(-R + offset + L, R - offset);
                ctx.stroke();

                // Bottom-Right
                ctx.beginPath();

                ctx.moveTo(R - offset, R - offset - L);
                ctx.lineTo(R - offset, R - offset);
                ctx.lineTo(R - offset - L, R - offset);
                ctx.stroke();

                ctx.restore();
            }
        }

        ctx.restore();
    }
    /**
     * Updates the visibility grid based on the location of player units and structures.
     * Uses Chebyshev distance (distance 2) to mark a 5x5 square around units as explored.
     */
    updateVisibility() {
        if (!Game.instance) return;

        const unitsAndStructures = [
            ...Game.instance.ants.filter(a => !a.dead && a.team === Config.TEAM_PLAYER),
            ...Game.instance.structures.filter(s => !s.dead && s.team === Config.TEAM_PLAYER)
        ];

        const R = Config.FOG_RADIUS;

        for (const entity of unitsAndStructures) {
            let col, row;
            
            // Determine grid coordinates (Ants use col/row, Structures use c/r)
            if (entity.col !== undefined && entity.row !== undefined) {
                col = entity.col;
                row = entity.row;
            } else if (entity.c !== undefined && entity.r !== undefined) {
                col = entity.c;
                row = entity.r;
            } else {
                continue;
            }

            // Mark tiles in a (2R+1)x(2R+1) square (Chebyshev distance R=Config.FOG_RADIUS) around the entity
            for (let y = row - R; y <= row + R; y++) {
                for (let x = col - R; x <= col + R; x++) {
                    if (x >= 0 && x < Config.MAP_WIDTH && y >= 0 && y < Config.MAP_HEIGHT) {
                        this.visibilityGrid[y][x] = Config.VISIBILITY_EXPLORED;
                    }
                }
            }
        }
    }

    /**
     * Counts the number of empty (sky) tiles in the game world.
     * @returns {number} The total count of empty tiles.
     */
    countEmptyTiles() {
        let count = 0;
        for (let y = 0; y < Config.MAP_HEIGHT; y++) {
            for (let x = 0; x < Config.MAP_WIDTH; x++) {
                // Count Cave tiles, which are the new empty/navigable tiles
                if (this.grid[y][x] === Config.TILE_TYPE_CAVE) {
                    count++;
                }
            }
        }
        return count;
    }

    /**
     * Retrieves the list of initial food tile locations.
     * @returns {Array<Object>} An array of objects, each with 'c' (column) and 'r' (row) properties.
     */
    getInitialFoodTiles() {
        return this.foodTiles;
    }

    /**
     * Checks if a tile at the specified coordinates has been explored.
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @returns {boolean} True if the tile is explored, false otherwise.
     */
    isTileExplored(c, r) {
        if (r >= 0 && r < Config.MAP_HEIGHT && c >= 0 && c < Config.MAP_WIDTH) {
            return this.visibilityGrid[r][c] === Config.VISIBILITY_EXPLORED;
        }
        return false;
    }

    /**
     * Retrieves the structure at the specified tile coordinates.
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @returns {Structure|null} The structure at the location, or null if none found.
     */
    getStructureAt(c, r) {
        // Access Game.instance globally, assuming Game is loaded before World
        if (!Game.instance) return null;
        // Check only structures that are not currently dead
        return Game.instance.structures.find(s => s.c === c && s.r === r && !s.dead) || null;
    }

    /**
     * Retrieves the ant at the specified tile coordinates.
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @returns {Ant|null} The ant at the location, or null if none found.
     */
    getAntAt(c, r) {
        if (!Game.instance) return null;
        // Check only ants that are not currently dead
        return Game.instance.ants.find(a => a.col === c && a.row === r && !a.dead) || null;
    }
}