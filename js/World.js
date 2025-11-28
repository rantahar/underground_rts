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
        this.foodTiles = []; // New: To store initial food tile locations
        this.cameraX = 0;
        this.cameraY = 0;
        this.zoomLevel = Config.DEFAULT_ZOOM;

        this.initGrid();
    }

    /**
     * Initializes the game grid with sky, dirt, bedrock, and food tiles.
     * It also clears an area around the queen's starting position.
     */
    initGrid() {
        for (let y = 0; y < Config.MAP_HEIGHT; y++) {
            this.grid[y] = [];
            for (let x = 0; x < Config.MAP_WIDTH; x++) {
                if (y < Config.SKY_ROWS) {
                    this.grid[y][x] = Config.TILE_TYPE_SKY;
                } else if (y >= Config.MAP_HEIGHT - Config.BEDROCK_ROWS) {
                    this.grid[y][x] = Config.TILE_TYPE_BEDROCK;
                } else {
                    // Dirt layer with random caves
                    if (Math.random() < Config.CAVE_DENSITY) {
                        this.grid[y][x] = Config.TILE_TYPE_SKY; // Cave (air pocket)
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
                this.grid[randY][randX] = Config.TILE_TYPE_FOOD;
                this.foodTiles.push({ c: randX, r: randY }); // Store food tile location
            }
        }

        // Ensure the Queen's starting area is clear (assuming Queen is placed at Config.MAP_WIDTH/2, Config.SKY_ROWS)
        const queenStartCol = Math.floor(Config.MAP_WIDTH / 2);
        const queenStartRow = Config.SKY_ROWS;
        // Clear a 3x3 area around the queen for accessibility
        for (let y = queenStartRow - 1; y <= queenStartRow + 1; y++) {
            for (let x = queenStartCol - 1; x <= queenStartCol + 1; x++) {
                if (x >= 0 && x < Config.MAP_WIDTH && y >= 0 && y < Config.MAP_HEIGHT) {
                    this.grid[y][x] = Config.TILE_TYPE_SKY;
                }
            }
        }
    }

    /**
     * Digs a tile at the specified coordinates, changing it to a sky tile.
     * If a food tile is dug, it returns 'FOOD'. If a dirt tile, it returns 'DIRT'.
     * @param {number} c - The column of the tile to dig.
     * @param {number} r - The row of the tile to dig.
     * @returns {string|null} 'FOOD', 'DIRT' if successful, or null if nothing was dug.
     */
    dig(c, r) {
        if (c >= 0 && c < Config.MAP_WIDTH && r >= 0 && r < Config.MAP_HEIGHT) {
            const tileType = this.grid[r][c];
            if (tileType === Config.TILE_TYPE_DIRT || tileType === Config.TILE_TYPE_FOOD) {
                this.grid[r][c] = Config.TILE_TYPE_SKY;
                if (tileType === Config.TILE_TYPE_FOOD) {
                    return 'FOOD';
                } else if (tileType === Config.TILE_TYPE_DIRT) {
                    return 'DIRT';
                }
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
                const tileType = this.grid[y][x];
                const drawX = (x * scaledTileSize) - this.cameraX;
                const drawY = (y * scaledTileSize) - this.cameraY;

                // Draw subtle grid line on EVERY tile first for the "graph paper" look
                this.ctx.strokeStyle = Config.COLORS.GRID_LINE;
                this.ctx.lineWidth = 1;
                this.ctx.strokeRect(drawX, drawY, scaledTileSize, scaledTileSize);

                switch (tileType) {
                    case Config.TILE_TYPE_SKY:
                        // Sky tiles only show the background grid, no fill needed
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

                        // Then, draw the Food Shape (centered diamond)
                        this.ctx.save();
                        this.ctx.translate(drawX + scaledTileSize / 2, drawY + scaledTileSize / 2);
                        this.ctx.rotate(Math.PI / 4); // Rotate 45 degrees for diamond effect

                        const foodSize = scaledTileSize * 0.5; // Approx 50% of tile size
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
     * Counts the number of empty (sky) tiles in the game world.
     * @returns {number} The total count of empty tiles.
     */
    countEmptyTiles() {
        let count = 0;
        for (let y = 0; y < Config.MAP_HEIGHT; y++) {
            for (let x = 0; x < Config.MAP_WIDTH; x++) {
                if (this.grid[y][x] === Config.TILE_TYPE_SKY) {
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
}