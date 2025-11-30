// js/Input.js
/**
 * Handles all user input for the game, including mouse clicks, drags, and wheel events,
 * translating them into game actions like camera movement and job creation.
 * @class
 */
class Input {
    /**
     * Creates an instance of Input.
     * @param {HTMLCanvasElement} canvas - The HTML canvas element to attach event listeners to.
     * @param {World} world - The game world instance for camera control.
     * @param {JobManager} jobManager - The job manager instance for creating new jobs.
     */
    constructor(canvas, world, jobManager) {
        this.canvas = canvas;
        this.world = world;
        this.jobManager = jobManager; // New: JobManager instance
        this.game = null; // Will be set by Game.js
        
        /**
         * Current input mode (e.g., 'NORMAL', 'BUILD_STORAGE').
         * @type {string}
         */
        this.mode = 'NORMAL';
        /**
         * Data associated with the current building mode, e.g., cost and type.
         * @type {object|null}
         */
        this.buildData = null;

        this.isDragging = false;
        this.isRightClicking = false;
        this.isAddingJobs = false; // New flag for left-click/drag to add jobs
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.lastMouseX = 0;
        this.lastMouseY = 0;

        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('contextmenu', this.handleContextMenu.bind(this));
        this.canvas.addEventListener('wheel', this.handleMouseWheel.bind(this));

        // Listen for mouseup and mouseleave on the window to ensure drag state is reset
        // even if the mouse is released outside the canvas.
        window.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('mouseleave', this.handleMouseLeave.bind(this));
    }

    handleMouseDown(event) {
        event.preventDefault(); // Prevent default browser behavior
        
        const isLeftClick = event.button === 0;
        const isRightClick = event.button === 2;

        if (this.mode.startsWith('BUILD_') && isLeftClick) {
            this.handleBuildPlacement(event);
            return; // Placement handled, stop input propagation
        }

        if (isLeftClick) { // Left click: Job placement or normal interaction
            this.isAddingJobs = true;
            this.addJobAtMouse(event);
        } else if (isRightClick) { // Right click: Panning/Job removal/Cancel Build Mode
            // If in a BUILD mode, right click cancels it.
            if (this.mode.startsWith('BUILD_')) {
                this.setMode('NORMAL', null);
                return;
            }
            
            this.isRightClicking = true;
            this.dragStartX = event.clientX;
            this.dragStartY = event.clientY;
            this.lastMouseX = event.clientX;
            this.lastMouseY = event.clientY;
        }
    }

    handleMouseMove(event) {
        if (this.isAddingJobs) { // If left mouse button is down, continue adding jobs
            this.addJobAtMouse(event);
        } else if (this.isRightClicking) {
            const currentMouseX = event.clientX;
            const currentMouseY = event.clientY;
            const distMoved = Math.sqrt(
                Math.pow(currentMouseX - this.dragStartX, 2) +
                Math.pow(currentMouseY - this.dragStartY, 2)
            );

            if (distMoved > Config.PANNING_THRESHOLD) {
                this.isDragging = true;
            }

            if (this.isDragging) {
                const dx = currentMouseX - this.lastMouseX;
                const dy = currentMouseY - this.lastMouseY;
                this.world.moveCamera(-dx, -dy); // Invert movement for panning
            }
            this.lastMouseX = currentMouseX;
            this.lastMouseY = currentMouseY;
        }
    }

    handleMouseUp(event) {
        if (event.button === 0) { // Left click
            this.isAddingJobs = false;
        } else if (event.button === 2) { // Right click
            if (this.isRightClicking && !this.isDragging) {
                // If not dragging, process as a click
                this.handleRightClickAction(event);
            }
            this.isRightClicking = false;
            this.isDragging = false;
        }
    }

    /**
     * Handles mouse leaving the canvas, which should release any active drag operations.
     */
    handleMouseLeave() {
        if (this.isRightClicking) {
            this.isRightClicking = false;
            this.isDragging = false;
        }
        if (this.isAddingJobs) {
            this.isAddingJobs = false;
        }
    }

    handleContextMenu(event) {
        event.preventDefault(); // Prevent right-click context menu
    }

    handleMouseWheel(event) {
        event.preventDefault(); // Prevent page scrolling

        const zoomAmount = event.deltaY > 0 ? -Config.ZOOM_SPEED : Config.ZOOM_SPEED;
        
        const { mouseX, mouseY } = this.getMouseCanvasCoords(event);
        this.world.zoom(zoomAmount, mouseX, mouseY);
    }

    getMouseCanvasCoords(event) {
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;
        return { mouseX, mouseY };
    }

    getTileCoords(event) {
        const { mouseX, mouseY } = this.getMouseCanvasCoords(event);
        const worldX = (mouseX / this.world.zoomLevel) + this.world.cameraX;
        const worldY = (mouseY / this.world.zoomLevel) + this.world.cameraY;
        const tileX = Math.floor(worldX / Config.TILE_SIZE);
        const tileY = Math.floor(worldY / Config.TILE_SIZE);
        return { col: tileX, row: tileY };
    }

    addJobAtMouse(event) {
        const { col, row } = this.getTileCoords(event);
        
        // Safely access the tile. If coordinates are out of bounds, tile will be undefined.
        const tile = this.world.grid[row] ? this.world.grid[row][col] : undefined;

        // Check if tile is visible (FOW rule: You can't dig what you can't see)
        const isVisible = this.world.visibilityGrid[row] && this.world.visibilityGrid[row][col] === Config.VISIBILITY_EXPLORED;
        
        if (!isVisible) {
            console.log(`[JOB FAILED] Cannot place job on unexplored tile (${col}, ${row}).`);
            return;
        }

        // Determine the actual tile type ID. Checks for object type but excludes null/undefined.
        const actualType = (typeof tile === 'object' && tile !== null) ? tile.type : tile;

        if (actualType === Config.TILE_TYPE_DIRT) {
            // Click Dirt -> Dig Job
            this.jobManager.addJob(col, row, Config.TEAM_PLAYER, Config.JOB_TYPE_DIG);
        } else if (actualType === Config.TILE_TYPE_FOOD) {
            // Click Food -> Food Job
            console.log(`[Input] Attempting to create FOOD job at (${col}, ${row}).`);
            this.jobManager.addJob(col, row, Config.TEAM_PLAYER, Config.JOB_TYPE_FOOD);
        } else if (actualType === Config.TILE_TYPE_SKY) {
            // Click Air -> Explore Job
            this.jobManager.addExploreJob(col, row, Config.TEAM_PLAYER);
        }
    }
    
    /**
     * Handles right-click action: create ATTACK job if enemy structure is targeted, or PATROL job if empty ground.
     * @param {MouseEvent} event - The mouse event.
     */
    handleRightClickAction(event) {
        const { col, row } = this.getTileCoords(event);
        const playerTeam = Config.TEAM_PLAYER;

        // --- 1. Attempt to remove an existing job at this location ---
        
        // A. Check for and remove standard jobs (DIG/FOOD/EXPLORE) owned by the player team
        // NOTE: JobManager.removeJob doesn't check team, but we assume only player jobs exist here since enemies use temporary internal jobs/AI logic
        if (this.jobManager.removeJob(col, row, Config.JOB_TYPE_DIG) ||
            this.jobManager.removeJob(col, row, Config.JOB_TYPE_FOOD) ||
            this.jobManager.removeJob(col, row, Config.JOB_TYPE_EXPLORE)) {
            
            // Job successfully removed, stop here.
            return;
        }
        
        // B. Check for and remove Patrol Job
        if (this.jobManager.removePatrolJob(col, row, playerTeam)) {
            return;
        }

        // C. Check if an attack job exists for a structure/unit here, owned by the player team.
        const targetEntity = this.world.getStructureAt(col, row) || this.world.getAntAt(col, row);
        
        if (targetEntity && targetEntity.team !== playerTeam) {
            if (this.jobManager.removeAttackJobByTargetAndTeam(targetEntity, playerTeam)) {
                // Attack job successfully removed, stop here.
                return;
            }
        }
        
        // --- 2. If no job was removed, attempt to create a new military job ---

        // Check if an enemy structure/unit exists at these coordinates (Structure check is faster/simpler)
        const militaryTarget = this.world.getStructureAt(col, row) || this.world.getAntAt(col, row);

        if (militaryTarget && militaryTarget.team !== playerTeam) {
            // Player clicks enemy target -> create ATTACK job
            this.jobManager.addAttackJob(militaryTarget, playerTeam);
        } else {
            // Else (hovering Ground/Air): Try to create a PATROL job (only works on SKY tiles)
            this.jobManager.addPatrolJob(col, row, playerTeam);
        }
    }

    /**
     * Sets the current input mode, used primarily for structure placement.
     * @param {string} newMode - The new mode (e.g., 'NORMAL', 'BUILD_STORAGE').
     * @param {object|null} data - Associated building data.
     */
    setMode(newMode, data = null) {
        this.mode = newMode;
        this.buildData = data;
        if (newMode === 'NORMAL') {
            console.log("Input mode reset to NORMAL.");
        } else {
            console.log(`Input mode set to ${newMode}. Ready to place ${data.type}.`);
        }
    }

    /**
     * Handles the placement of a new structure when in a 'BUILD_' mode.
     * @param {MouseEvent} event - The mouse event.
     */
    handleBuildPlacement(event) {
        const { col, row } = this.getTileCoords(event);
        const { type, cost } = this.buildData;

        // Ensure Queen exists and player team is available
        if (!this.game || !this.game.queen || this.game.queen.team !== Config.TEAM_PLAYER) {
            console.log(`[BUILD FAILED] Player Queen unavailable.`);
            return;
        }

        // 1. Check if the tile is a valid placement location (must be an empty air tile)
        if (row < 0 || row >= this.world.grid.length || col < 0 || col >= this.world.grid[0].length) {
            console.log(`[BUILD FAILED] Placement outside map boundaries.`);
            return;
        }
        
        const tile = this.world.grid[row][col];
        const isAir = tile === Config.TILE_TYPE_SKY;
        const isOccupied = this.world.getStructureAt(col, row);
        
        // Structures must be placed on walkable (Air) tiles, and not on top of another structure.
        if (isAir && !isOccupied) {
            // 2. Check cost
            if (this.game.queen.foodStore >= cost) {
                this.game.queen.foodStore -= cost;
                
                // Create new Structure
                const newStructure = new Structure(this.world, col, row, type, Config.TEAM_PLAYER);
                this.game.structures.push(newStructure);
                
                console.log(`Successfully built ${type} at (${col}, ${row}) for ${cost} food.`);
                this.setMode('NORMAL', null); // Reset mode after successful placement
            } else {
                console.log(`[BUILD FAILED] Not enough food. Required: ${cost}`);
            }
        } else {
            let reason = isOccupied ? "Occupied" : isAir ? "Air tile" : "Ground tile";
            // Check if it's ground (Dirt/Bedrock)
            if (tile === Config.TILE_TYPE_DIRT || typeof tile === 'object') {
                reason = "Ground tile (dig out first)";
            } else if (tile === Config.TILE_TYPE_BEDROCK) {
                reason = "Bedrock";
            }
            console.log(`[BUILD FAILED] Cannot place ${type} here. Reason: ${reason}`);
            // Do not reset mode on invalid placement, allow user to try again
        }
    }
}